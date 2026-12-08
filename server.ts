import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { z } from 'zod';
import { db, initDatabase, initSchema } from './server/db.ts';
import { seedDatabaseIfEmpty } from './server/seed.ts';
import {
  attachCustomer,
  AuthedRequest,
  clearAuthCookie,
  extractBearerOrCookie,
  hashPassword,
  rateLimit,
  requireCustomer,
  setAuthCookie,
  signToken,
  verifyCsrfIfCookieAuth,
  verifyPassword,
  verifyToken,
} from './server/auth.ts';
import {
  calculateDiscountAmount,
  getCollectionProducts,
  hydrateProducts,
  safeJsonParse,
} from './server/catalog.ts';
import {
  buildEasypaisaCheckoutPayload,
  buildJazzCashCheckoutPayload,
  getEasypaisaSecretForMode,
  getEffectiveGatewayMode,
  getGatewayEnvStatus,
  getJazzCashSecretForMode,
  getProofsDir,
  resolveBankDetails,
  signProofAccess,
  verifyEasypaisaHash,
  verifyJazzCashHash,
  verifyProofAccess,
} from './server/paymentGateways.ts';
import { adminRouter } from './server/adminRoutes.ts';

process.on('uncaughtException', (err) => {
  console.error('[FATAL] Uncaught exception:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('[FATAL] Unhandled promise rejection:', reason);
  process.exit(1);
});

const app = express();
app.set('trust proxy', 1);
app.use(compression({ threshold: 1024 }));
app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());

const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
getProofsDir();
app.use(
  '/uploads',
  (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const filename = path.basename(req.path || '');
    if (filename.startsWith('hero-') && !req.query.v) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
    next();
  },
  express.static(uploadsDir, {
    etag: true,
    lastModified: true,
  })
);

app.use('/api', verifyCsrfIfCookieAuth);

// --- Helper to build nested menus ---
function getMenuTree(handle: string) {
  const menu = db.prepare('SELECT * FROM menus WHERE handle = ?').get(handle) as any;
  if (!menu) return [];
  const items = db
    .prepare('SELECT * FROM menu_items WHERE menu_id = ? AND (is_visible IS NULL OR is_visible = 1) ORDER BY position ASC')
    .all(menu.id) as any[];
  const top = items.filter((i) => !i.parent_id);
  return top.map((parent) => ({
    ...parent,
    children: items.filter((c) => c.parent_id === parent.id),
  }));
}

function getRawSiteSettingsRow() {
  return db.prepare('SELECT * FROM site_settings WHERE id = 1').get() as any;
}

function getSiteSettings() {
  const raw = getRawSiteSettingsRow();
  const { bank_details: _hiddenBankDetails, ...safeRaw } = raw || {};
  return {
    ...safeRaw,
    announcement_messages: safeJsonParse(raw?.announcement_messages, []),
    announcement_config: safeJsonParse(raw?.announcement_config, {
      enabled: true,
      bg_color: '#F7F7F8',
      text_color: '#1F2937',
    }),
    social_links: safeJsonParse(raw?.social_links, {}),
    payment_methods: safeJsonParse(raw?.payment_methods, {
      cod: true,
      bank_transfer: true,
      jazzcash: true,
      easypaisa: true,
      card: false,
    }),
    gateway_mode: getEffectiveGatewayMode(raw),
    gateway_status: getGatewayEnvStatus(),
    return_days: Math.max(1, Number(raw?.return_days || 7)),
  };
}

function getBaseUrl(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

function normalizePkMobile(raw: string): string {
  let digits = String(raw || '').replace(/[^\d+]/g, '');
  if (digits.startsWith('+92')) digits = '0' + digits.slice(3);
  else if (digits.startsWith('92') && digits.length === 12) digits = '0' + digits.slice(2);
  return digits;
}

function normalizeOrderNumberParam(raw: string): string {
  const clean = decodeURIComponent(String(raw || '')).trim();
  if (!clean) return '';
  return clean.startsWith('#') ? clean : `#${clean}`;
}

function sanitizeOrderForClient(order: any) {
  if (!order) return null;
  const { payment_token: _pt, gateway_raw_response: _grr, ...rest } = order;
  return {
    ...rest,
    shipping_address: typeof order.shipping_address === 'string' ? safeJsonParse(order.shipping_address, {}) : order.shipping_address,
    payment_proof_signed_url: order.payment_proof_url ? signProofAccess(order.payment_proof_url, 3600) : null,
  };
}

function getOrderCookieTokenMap(req: express.Request): Record<string, string> {
  const rawCookie = req.cookies?.obkd_order_access;
  if (typeof rawCookie !== 'string' || !rawCookie) return {};
  const verified = verifyToken(rawCookie) as any;
  if (verified && verified.kind === 'customer' && typeof verified.orders === 'object' && verified.orders) {
    return verified.orders;
  }
  return {};
}

function setOrderAccessCookie(res: express.Response, req: express.Request, orderNumber: string, paymentToken: string) {
  const existing = getOrderCookieTokenMap(req);
  const keys = Object.keys(existing).slice(-9);
  const nextMap: Record<string, string> = {};
  for (const k of keys) nextMap[k] = existing[k];
  nextMap[orderNumber] = paymentToken;

  const signed = signToken(
    { sub: 0, email: orderNumber, kind: 'customer', orders: nextMap } as any,
    60 * 60 * 24 * 7
  );
  setAuthCookie(res, 'obkd_order_access', signed);
}

function authorizeOrderPaymentAccess(
  req: AuthedRequest,
  order: any
): 'authorized' | 'forbidden' | 'needs_verification' {
  if (!order) return 'needs_verification';

  if (req.customer) {
    if (order.customer_id && req.customer.id !== order.customer_id) {
      return 'forbidden';
    }
    if (order.customer_id && req.customer.id === order.customer_id) {
      return 'authorized';
    }
    if (!order.customer_id && req.customer.email.toLowerCase() === String(order.email || '').toLowerCase()) {
      return 'authorized';
    }
  }

  const headerToken = String(req.headers['x-payment-token'] || '').trim();
  const queryToken = String(req.query.token || '').trim();
  const cookieTokens = getOrderCookieTokenMap(req);
  const cookieToken = String(cookieTokens[order.order_number] || '').trim();
  const storedToken = String(order.payment_token || '').trim();

  if (storedToken) {
    for (const candidate of [headerToken, queryToken, cookieToken]) {
      if (candidate && candidate.length === storedToken.length) {
        if (crypto.timingSafeEqual(Buffer.from(candidate, 'utf8'), Buffer.from(storedToken, 'utf8'))) {
          return 'authorized';
        }
      }
    }
  }

  return 'needs_verification';
}

let lastDeadlineCheckMs = 0;
export function processPaymentDeadlines(force = false) {
  const nowMs = Date.now();
  if (!force && nowMs - lastDeadlineCheckMs < 30_000) return;
  lastDeadlineCheckMs = nowMs;
  if (!db) return;

  const nowIso = new Date(nowMs).toISOString();
  const twelveHoursAheadIso = new Date(nowMs + 12 * 60 * 60 * 1000).toISOString();
  const siteBase = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');

  try {
    // 1. Send payment reminder when <= 12h left and not yet reminded
    const remindCandidates = db
      .prepare(
        `SELECT id, order_number, email, total, payment_deadline
         FROM orders
         WHERE payment_method != 'cod'
           AND payment_status IN ('pending', 'failed')
           AND order_status = 'placed'
           AND payment_deadline IS NOT NULL
           AND payment_deadline > ?
           AND payment_deadline <= ?
           AND reminder_sent_at IS NULL`
      )
      .all(nowIso, twelveHoursAheadIso) as any[];

    for (const ord of remindCandidates) {
      const payUrl = `${siteBase}/payment/${encodeURIComponent(ord.order_number)}`;
      db.prepare('UPDATE orders SET reminder_sent_at = ? WHERE id = ?').run(nowIso, ord.id);
      db.prepare('INSERT INTO email_logs (recipient, subject, template, body_preview) VALUES (?, ?, ?, ?)').run(
        ord.email,
        `Payment Reminder for Order ${ord.order_number} — Outfits By KD`,
        'payment_reminder',
        `Your order ${ord.order_number} (Rs. ${Number(ord.total).toLocaleString()}) is awaiting payment. Complete payment before ${new Date(ord.payment_deadline).toLocaleString()} at ${payUrl}`
      );
    }

    // 2. Auto-cancel expired unpaid orders past 24h deadline
    const expiredOrders = db
      .prepare(
        `SELECT id, order_number, email, total
         FROM orders
         WHERE payment_method != 'cod'
           AND payment_status IN ('pending', 'failed')
           AND order_status = 'placed'
           AND payment_deadline IS NOT NULL
           AND payment_deadline <= ?`
      )
      .all(nowIso) as any[];

    if (expiredOrders.length > 0) {
      db.transaction(() => {
        for (const ord of expiredOrders) {
          db.prepare(
            `UPDATE orders
             SET order_status = 'cancelled',
                 payment_status = 'failed',
                 payment_rejected_reason = COALESCE(payment_rejected_reason, '24-hour payment deadline expired'),
                 updated_at = datetime('now')
             WHERE id = ?`
          ).run(ord.id);

          const items = db.prepare('SELECT product_id, variant_id, quantity FROM order_items WHERE order_id = ?').all(ord.id) as any[];
          for (const it of items) {
            const vr = db.prepare('SELECT stock_quantity, track_inventory FROM product_variants WHERE id = ?').get(it.variant_id) as any;
            if (vr && vr.track_inventory) {
              const nextQty = Number(vr.stock_quantity || 0) + Number(it.quantity || 0);
              db.prepare("UPDATE product_variants SET stock_quantity = ?, updated_at = datetime('now') WHERE id = ?").run(
                nextQty,
                it.variant_id
              );
              db.prepare(
                'INSERT INTO stock_history (variant_id, product_id, delta, previous_qty, new_qty, reason) VALUES (?, ?, ?, ?, ?, ?)'
              ).run(it.variant_id, it.product_id, it.quantity, vr.stock_quantity, nextQty, 'payment_expired');
            }
          }

          db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(
            ord.id,
            'cancelled',
            'Order auto-cancelled: 24-hour payment deadline expired.'
          );
          db.prepare('INSERT INTO email_logs (recipient, subject, template, body_preview) VALUES (?, ?, ?, ?)').run(
            ord.email,
            `Order ${ord.order_number} Cancelled (Payment Expired) — Outfits By KD`,
            'order_cancelled_unpaid',
            `Order ${ord.order_number} was automatically cancelled because payment was not completed within 24 hours.`
          );
        }
      })();
    }
  } catch (err) {
    console.error('[PaymentDeadlines] Processing error:', err);
  }
}

// --- Bootstrap Storefront State ---
app.get('/api/bootstrap', attachCustomer, (req: AuthedRequest, res) => {
  const settings = getSiteSettings();
  const headerMenu = getMenuTree('header');
  const footerShop = getMenuTree('footer_shop');
  const footerHelp = getMenuTree('footer_help');
  const homepageSections = db
    .prepare('SELECT * FROM homepage_sections WHERE is_visible = 1 ORDER BY position ASC')
    .all()
    .map((s: any) => ({ ...s, content: safeJsonParse(s.content, {}) }));

  const collections = db
    .prepare('SELECT * FROM collections ORDER BY sort_order ASC')
    .all()
    .map((c: any) => ({ ...c, rules: safeJsonParse(c.rules, []) }));

  const shippingZones = db.prepare('SELECT * FROM shipping_zones WHERE is_active = 1 ORDER BY city ASC').all();

  let customer: any = null;
  let wishlistIds: number[] = [];
  if (req.customer) {
    customer = db
      .prepare('SELECT id, email, name, phone, accepts_marketing, tags, total_spent, orders_count, store_credit, created_at FROM customers WHERE id = ?')
      .get(req.customer.id);
    if (customer) {
      customer.tags = safeJsonParse(customer.tags, []);
      wishlistIds = db
        .prepare('SELECT product_id FROM wishlists WHERE customer_id = ?')
        .all(customer.id)
        .map((w: any) => w.product_id);
    }
  }

  res.json({
    settings,
    menus: { header: headerMenu, footerShop, footerHelp },
    homepageSections,
    collections,
    shippingZones,
    customer,
    wishlistIds,
  });
});

// --- Home Page Aggregated Data ---
app.get('/api/home', (_req, res) => {
  const allProducts = hydrateProducts();
  const featuredProducts = allProducts.filter((p) => p.is_featured === 1).slice(0, 12);
  const newArrivals = [...allProducts]
    .sort((a, b) => (b.is_new - a.is_new) || b.created_at.localeCompare(a.created_at))
    .slice(0, 12);
  const bestSellers = [...allProducts]
    .sort((a, b) => (b.sales_count || 0) - (a.sales_count || 0))
    .slice(0, 12);

  const reviews = db
    .prepare(
      `SELECT r.*, p.title as product_title, p.slug as product_slug
       FROM reviews r
       JOIN products p ON p.id = r.product_id
       WHERE r.status = 'approved'
       ORDER BY r.created_at DESC LIMIT 8`
    )
    .all()
    .map((r: any) => ({ ...r, photos: safeJsonParse(r.photos, []) }));

  const blogPosts = db.prepare('SELECT * FROM blog_posts ORDER BY published_at DESC LIMIT 3').all();

  res.json({
    featuredProducts,
    newArrivals,
    bestSellers,
    reviews,
    blogPosts,
  });
});

// --- Public Collection Showcase Feed (synced with Admin Showcase Manager, max 15) ---
app.get('/api/showcase', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT s.*, p.status as product_status, p.deleted_at as product_deleted_at
       FROM showcase_items s
       LEFT JOIN products p ON p.id = s.product_id
       WHERE s.is_active = 1
         AND (s.product_id IS NULL OR (p.status = 'active' AND p.deleted_at IS NULL))
       ORDER BY s.sort_order ASC, s.id ASC
       LIMIT 15`
    )
    .all() as any[];

  const dresses = rows.map((r) => ({
    id: r.key || `show-${r.id}`,
    name: r.title,
    frontImage: r.front_image,
    backImage: r.back_image || r.front_image,
    price: Number(r.price || 0),
    salePrice: r.sale_price !== null && r.sale_price !== undefined && Number(r.sale_price) < Number(r.price)
      ? Number(r.sale_price)
      : null,
    fabric: r.fabric || 'Atelier Fabric',
    sizes: safeJsonParse<string[]>(r.sizes, ['S', 'M', 'L']),
    description: r.description || '',
    isCenter: Boolean(r.is_center),
    productId: r.product_id || null,
  }));

  const centerIdx = dresses.findIndex((d) => d.isCenter);
  res.json({
    dresses,
    defaultCenterIndex: centerIdx >= 0 ? centerIdx : Math.min(3, Math.max(0, dresses.length - 1)),
  });
});

// --- Collection Page (Server-side Filtering, Sorting, Facets & Pagination) ---
app.get('/api/collections/:slug', (req, res) => {
  const data = getCollectionProducts(req.params.slug);
  if (!data) return res.status(404).json({ error: 'Collection not found.' });

  const baseProducts = data.products;

  // Compute live facet counts across base collection products
  const sizeCounts: Record<string, number> = {};
  const colorCounts: Record<string, number> = {};
  const vendorCounts: Record<string, number> = {};
  const tagCounts: Record<string, number> = {};
  let minPossiblePrice = Infinity;
  let maxPossiblePrice = 0;

  baseProducts.forEach((p) => {
    vendorCounts[p.vendor] = (vendorCounts[p.vendor] || 0) + 1;
    p.tags.forEach((t) => {
      tagCounts[t] = (tagCounts[t] || 0) + 1;
    });
    const sizesSeen = new Set<string>();
    const colorsSeen = new Set<string>();
    p.variants.forEach((v) => {
      if (v.price < minPossiblePrice) minPossiblePrice = v.price;
      if (v.price > maxPossiblePrice) maxPossiblePrice = v.price;
      if (v.option1 && !sizesSeen.has(v.option1)) {
        sizesSeen.add(v.option1);
        sizeCounts[v.option1] = (sizeCounts[v.option1] || 0) + 1;
      }
      if (v.option2 && !colorsSeen.has(v.option2)) {
        colorsSeen.add(v.option2);
        colorCounts[v.option2] = (colorCounts[v.option2] || 0) + 1;
      }
    });
  });

  // Apply URL query filters
  const size = String(req.query.size || '').trim();
  const color = String(req.query.color || '').trim();
  const brand = String(req.query.brand || '').trim();
  const tag = String(req.query.tag || '').trim();
  const inStock = req.query.in_stock === 'true';
  const priceMin = req.query.price_min ? Number(req.query.price_min) : 0;
  const priceMax = req.query.price_max ? Number(req.query.price_max) : Infinity;
  const minRating = req.query.rating ? Number(req.query.rating) : 0;
  const sort = String(req.query.sort || 'featured');
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(48, Math.max(1, Number(req.query.limit || 12)));

  let filtered = baseProducts.filter((p) => {
    const prices = p.variants.map((v) => v.price);
    const pMin = prices.length ? Math.min(...prices) : 0;
    if (pMin < priceMin || pMin > priceMax) return false;
    if (brand && p.vendor !== brand) return false;
    if (tag && !p.tags.includes(tag)) return false;
    if (minRating && (p.avg_rating || 0) < minRating) return false;
    if (inStock && !p.variants.some((v) => v.stock_quantity > 0 || v.allow_backorder)) return false;
    if (size && !p.variants.some((v) => v.option1 === size && (v.stock_quantity > 0 || !inStock))) return false;
    if (color && !p.variants.some((v) => v.option2 === color && (v.stock_quantity > 0 || !inStock))) return false;
    return true;
  });

  // Sorting
  filtered.sort((a, b) => {
    const aPrice = a.variants[0]?.price ?? 0;
    const bPrice = b.variants[0]?.price ?? 0;
    switch (sort) {
      case 'price_asc':
        return aPrice - bPrice;
      case 'price_desc':
        return bPrice - aPrice;
      case 'newest':
        return b.created_at.localeCompare(a.created_at);
      case 'best_selling':
        return (b.sales_count || 0) - (a.sales_count || 0);
      case 'az':
        return a.title.localeCompare(b.title);
      default:
        return b.is_featured - a.is_featured;
    }
  });

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const paginated = filtered.slice((page - 1) * limit, page * limit);

  res.json({
    collection: data.collection,
    products: paginated,
    totalCount,
    page,
    totalPages,
    facets: {
      sizes: sizeCounts,
      colors: colorCounts,
      vendors: vendorCounts,
      tags: tagCounts,
      priceRange: {
        min: minPossiblePrice === Infinity ? 0 : minPossiblePrice,
        max: maxPossiblePrice || 20000,
      },
    },
  });
});

// --- Product Detail Page ---
app.get('/api/products/:slug', (req, res) => {
  // Check redirects first
  const redir = db.prepare('SELECT to_path FROM redirects WHERE from_path = ?').get(`/products/${req.params.slug}`) as
    | { to_path: string }
    | undefined;
  if (redir) {
    const targetSlug = redir.to_path.replace('/products/', '');
    const targetRow = db.prepare("SELECT id FROM products WHERE slug = ? AND status = 'active'").get(targetSlug) as { id: number } | undefined;
    if (targetRow) return res.json({ redirectTo: redir.to_path });
  }

  const row = db.prepare("SELECT id FROM products WHERE slug = ? AND status = 'active'").get(req.params.slug) as
    | { id: number }
    | undefined;
  if (!row) return res.status(404).json({ error: 'Product not found.' });

  const product = hydrateProducts([row.id])[0];
  const reviews = db
    .prepare("SELECT * FROM reviews WHERE product_id = ? AND status = 'approved' ORDER BY created_at DESC")
    .all(row.id)
    .map((r: any) => ({ ...r, photos: safeJsonParse(r.photos, []) }));

  const breakdown = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: reviews.filter((r: any) => r.rating === star).length,
  }));

  const related = hydrateProducts()
    .filter((p) => p.id !== row.id)
    .slice(0, 4);

  res.json({
    product,
    reviews,
    breakdown,
    related,
  });
});

// --- Predictive Search & Full Search Results ---
app.get('/api/search', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const allProducts = hydrateProducts();
  const allCollections = db.prepare('SELECT * FROM collections ORDER BY sort_order ASC').all() as any[];
  const allPosts = db.prepare('SELECT id, title, slug, excerpt, cover_image FROM blog_posts').all() as any[];

  if (!q) {
    return res.json({
      products: allProducts.slice(0, 8),
      collections: allCollections.slice(0, 4),
      articles: allPosts,
    });
  }

  const matchedProducts = allProducts.filter(
    (p) =>
      p.title.toLowerCase().includes(q) ||
      p.vendor.toLowerCase().includes(q) ||
      p.product_type.toLowerCase().includes(q) ||
      p.tags.some((t) => t.toLowerCase().includes(q)) ||
      p.variants.some((v) => v.sku.toLowerCase().includes(q))
  );

  const matchedCollections = allCollections.filter(
    (c) => c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
  );

  const matchedArticles = allPosts.filter(
    (a) => a.title.toLowerCase().includes(q) || a.excerpt.toLowerCase().includes(q)
  );

  res.json({
    products: matchedProducts,
    collections: matchedCollections,
    articles: matchedArticles,
  });
});

// --- Cart Verification & Sync ---
app.post('/api/cart/verify', (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const verified: any[] = [];
  for (const item of items) {
    const v = db
      .prepare(
        `SELECT v.*, p.title, p.slug, p.status,
         (SELECT url FROM product_images WHERE product_id = p.id ORDER BY position ASC LIMIT 1) as image
         FROM product_variants v
         JOIN products p ON p.id = v.product_id
         WHERE v.id = ? AND p.status = 'active'`
      )
      .get(Number(item.variant_id)) as any;
    if (!v) continue;
    const maxQty = v.track_inventory && !v.allow_backorder ? v.stock_quantity : 99;
    const clampedQty = Math.min(Math.max(1, Number(item.quantity || 1)), Math.max(0, maxQty));
    if (clampedQty <= 0) continue;
    verified.push({
      product_id: v.product_id,
      variant_id: v.id,
      slug: v.slug,
      title: v.title,
      variant_title: [v.option1, v.option2, v.option3].filter(Boolean).join(' / '),
      sku: v.sku,
      price: v.price,
      compare_at_price: v.compare_at_price,
      quantity: clampedQty,
      weight: v.weight || 0.5,
      image: v.image || 'svg:mandarin-shirt',
      stock_quantity: v.stock_quantity,
    });
  }
  res.json({ items: verified });
});

app.post('/api/cart/sync', attachCustomer, (req: AuthedRequest, res) => {
  const { session_id, items, email, phone, discount_code, note } = req.body || {};
  const serialized = JSON.stringify(items || []);
  if (req.customer) {
    const existing = db.prepare('SELECT id FROM carts WHERE customer_id = ?').get(req.customer.id) as { id: number } | undefined;
    if (existing) {
      db.prepare("UPDATE carts SET items=?, discount_code=?, note=?, updated_at=datetime('now') WHERE id=?").run(
        serialized,
        discount_code || null,
        note || '',
        existing.id
      );
    } else {
      db.prepare('INSERT INTO carts (customer_id, session_id, items, discount_code, note) VALUES (?, ?, ?, ?, ?)').run(
        req.customer.id,
        session_id || null,
        serialized,
        discount_code || null,
        note || ''
      );
    }
  }
  if ((email || phone) && Array.isArray(items) && items.length > 0) {
    const subtotal = items.reduce((s: number, it: any) => s + Number(it.price || 0) * Number(it.quantity || 1), 0);
    const existingAb = db
      .prepare('SELECT id FROM abandoned_carts WHERE cart_id = ? AND recovered = 0')
      .get(String(session_id || email)) as { id: number } | undefined;
    if (existingAb) {
      db.prepare("UPDATE abandoned_carts SET email=?, phone=?, items=?, subtotal=?, updated_at=datetime('now') WHERE id=?").run(
        email || null,
        phone || null,
        serialized,
        subtotal,
        existingAb.id
      );
    } else {
      db.prepare('INSERT INTO abandoned_carts (cart_id, email, phone, items, subtotal) VALUES (?, ?, ?, ?, ?)').run(
        String(session_id || email),
        email || null,
        phone || null,
        serialized,
        subtotal
      );
    }
  }
  res.json({ ok: true });
});

// --- Discount & Gift Card Validation ---
app.post('/api/discounts/validate', (req, res) => {
  const { code, items, city } = req.body as { code: string; items: Array<{ variant_id: number; quantity: number }>; city?: string };
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode) return res.status(400).json({ error: 'Enter a discount or gift card code.' });

  // Calculate authoritative subtotal from DB
  let subtotal = 0;
  let totalWeight = 0;
  const resolvedItems: Array<{ price: number; quantity: number }> = [];
  for (const item of items || []) {
    const v = db.prepare('SELECT price, weight FROM product_variants WHERE id = ?').get(Number(item.variant_id)) as any;
    if (v) {
      const qty = Math.max(1, Number(item.quantity || 1));
      subtotal += v.price * qty;
      totalWeight += (v.weight || 0.5) * qty;
      resolvedItems.push({ price: v.price, quantity: qty });
    }
  }

  const settings = getSiteSettings();
  const zone = (city
    ? db.prepare('SELECT * FROM shipping_zones WHERE city = ? AND is_active = 1').get(city)
    : null) as any;
  const shippingTotal =
    subtotal >= (zone?.free_shipping_above ?? settings.free_shipping_threshold)
      ? 0
      : (zone?.base_rate ?? 250) + Math.floor(totalWeight) * (zone?.rate_per_kg ?? 50);

  // Check gift card first
  const gc = db.prepare('SELECT * FROM gift_cards WHERE code = ? AND is_active = 1').get(cleanCode) as any;
  if (gc && gc.balance > 0) {
    const discountAmount = Math.min(gc.balance, subtotal);
    return res.json({
      valid: true,
      kind: 'gift_card',
      code: gc.code,
      discountAmount,
      freeShipping: false,
      message: `Gift card applied (Rs. ${discountAmount.toLocaleString()} off)`,
    });
  }

  const disc = db.prepare('SELECT * FROM discounts WHERE code = ?').get(cleanCode) as any;
  if (!disc) return res.status(404).json({ valid: false, message: 'Code not found.' });

  const result = calculateDiscountAmount(disc, subtotal, resolvedItems, shippingTotal);
  if (!result.valid) return res.status(400).json(result);

  res.json({
    valid: true,
    kind: 'discount',
    code: disc.code,
    type: disc.type,
    discountAmount: result.discountAmount,
    freeShipping: result.freeShipping,
    message: result.freeShipping ? 'Free shipping unlocked' : `Code ${disc.code} applied (Rs. ${result.discountAmount.toLocaleString()} off)`,
  });
});

// --- Checkout (Zod Validated, Strict Mobile & Payment Method Checks, Idempotency, 24h Deadline) ---
const checkoutSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  phone: z
    .string()
    .trim()
    .refine((val) => /^03\d{9}$/.test(normalizePkMobile(val)), 'Enter a valid Pakistani mobile number in 03XXXXXXXXX format (e.g. 03001234567)'),
  name: z.string().trim().min(2, 'Full name is required'),
  address_line: z.string().trim().min(5, 'Complete street address is required'),
  city: z.string().trim().min(2, 'City is required'),
  province: z.string().trim().min(2, 'Province is required'),
  postal_code: z.string().optional().default(''),
  payment_method: z.enum(
    ['cod', 'jazzcash', 'easypaisa', 'bank_transfer', 'card'],
    'Please select a payment method before placing your order.'
  ),
  payment_reference: z.string().optional().default(''),
  discount_code: z.string().optional().default(''),
  notes: z.string().optional().default(''),
  use_store_credit: z.boolean().optional().default(false),
  idempotency_key: z.string().trim().max(120).optional().default(''),
  session_id: z.string().optional().default(''),
  website_hp: z.string().optional().default(''), // honeypot field
  items: z
    .array(
      z.object({
        variant_id: z.number().int().positive(),
        quantity: z.number().int().positive().max(50),
      })
    )
    .min(1, 'Cart cannot be empty'),
});

app.post('/api/checkout', rateLimit('checkout', 12, 60_000), attachCustomer, (req: AuthedRequest, res) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid checkout fields.' });
  }
  const input = parsed.data;
  if (input.website_hp && input.website_hp.trim().length > 0) {
    return res.status(400).json({ error: 'Invalid submission.' });
  }

  const normalizedPhone = normalizePkMobile(input.phone);
  const rawSettings = getRawSiteSettingsRow();
  const settings = getSiteSettings();
  const gatewayMode = getEffectiveGatewayMode(rawSettings);
  const envStatus = getGatewayEnvStatus();
  const pmFlags = settings.payment_methods || {};

  // Duplicate order protection via idempotency key
  if (input.idempotency_key) {
    const existingDup = db.prepare('SELECT * FROM orders WHERE idempotency_key = ?').get(input.idempotency_key) as any;
    if (existingDup) {
      const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(existingDup.id);
      if (existingDup.payment_token) {
        setOrderAccessCookie(res, req, existingDup.order_number, existingDup.payment_token);
      }
      return res.json({
        order: {
          ...sanitizeOrderForClient(existingDup),
          items,
          payment_token: existingDup.payment_token || undefined,
        },
        duplicatePrevented: true,
      });
    }
  }

  if (!pmFlags[input.payment_method]) {
    return res.status(400).json({ error: 'Selected payment method is currently disabled.' });
  }
  if (['jazzcash', 'easypaisa', 'card'].includes(input.payment_method)) {
    if (gatewayMode === 'coming_soon') {
      return res.status(400).json({
        error: `${input.payment_method.toUpperCase()} online checkout is coming soon. Please choose Bank Transfer (Bank Alfalah) or Cash on Delivery.`,
      });
    }
    if (gatewayMode === 'live') {
      if (input.payment_method === 'jazzcash' && !envStatus.jazzcashConfigured) {
        return res.status(400).json({ error: 'JazzCash live merchant credentials are not configured yet.' });
      }
      if (input.payment_method === 'easypaisa' && !envStatus.easypaisaConfigured) {
        return res.status(400).json({ error: 'Easypaisa live merchant credentials are not configured yet.' });
      }
    }
  }

  try {
    const orderResult = db.transaction(() => {
      let subtotal = 0;
      let totalWeight = 0;
      const lineItems: Array<{
        product_id: number;
        variant_id: number;
        title: string;
        variant_title: string;
        sku: string;
        price: number;
        quantity: number;
        image: string;
        prevStock: number;
      }> = [];

      for (const reqItem of input.items) {
        const v = db
          .prepare(
            `SELECT v.*, p.title, p.status,
             (SELECT url FROM product_images WHERE product_id = p.id ORDER BY position ASC LIMIT 1) as image
             FROM product_variants v
             JOIN products p ON p.id = v.product_id
             WHERE v.id = ?`
          )
          .get(reqItem.variant_id) as any;

        if (!v || v.status !== 'active') {
          throw new Error('One of the items in your bag is no longer available.');
        }
        if (v.track_inventory && !v.allow_backorder && v.stock_quantity < reqItem.quantity) {
          throw new Error(`Insufficient stock for ${v.title} (${v.option1 || v.sku}). Only ${v.stock_quantity} left.`);
        }

        subtotal += v.price * reqItem.quantity;
        totalWeight += (v.weight || 0.5) * reqItem.quantity;
        lineItems.push({
          product_id: v.product_id,
          variant_id: v.id,
          title: v.title,
          variant_title: [v.option1, v.option2, v.option3].filter(Boolean).join(' / '),
          sku: v.sku,
          price: v.price,
          quantity: reqItem.quantity,
          image: v.image || 'svg:mandarin-shirt',
          prevStock: v.stock_quantity,
        });

        // Deduct stock atomically
        if (v.track_inventory) {
          const nextQty = Math.max(0, v.stock_quantity - reqItem.quantity);
          db.prepare("UPDATE product_variants SET stock_quantity = ?, updated_at = datetime('now') WHERE id = ?").run(
            nextQty,
            v.id
          );
          db.prepare(
            'INSERT INTO stock_history (variant_id, product_id, delta, previous_qty, new_qty, reason) VALUES (?, ?, ?, ?, ?, ?)'
          ).run(v.id, v.product_id, -reqItem.quantity, v.stock_quantity, nextQty, 'order_checkout');
        }
      }

      // Compute city shipping
      const zone = (db.prepare('SELECT * FROM shipping_zones WHERE city = ? AND is_active = 1').get(input.city) ||
        db.prepare("SELECT * FROM shipping_zones WHERE city = 'Other' AND is_active = 1").get()) as any;
      const freeThreshold = zone?.free_shipping_above ?? settings.free_shipping_threshold ?? 5000;
      let shippingTotal =
        subtotal >= freeThreshold ? 0 : (zone?.base_rate ?? 250) + Math.floor(totalWeight) * (zone?.rate_per_kg ?? 50);

      // Discount / Gift card
      let discountTotal = 0;
      const cleanCode = input.discount_code.trim().toUpperCase();
      if (cleanCode) {
        const gc = db.prepare('SELECT * FROM gift_cards WHERE code = ? AND is_active = 1').get(cleanCode) as any;
        if (gc && gc.balance > 0) {
          discountTotal = Math.min(gc.balance, subtotal);
          db.prepare("UPDATE gift_cards SET balance = balance - ?, updated_at = datetime('now') WHERE id = ?").run(
            discountTotal,
            gc.id
          );
        } else {
          const disc = db.prepare('SELECT * FROM discounts WHERE code = ?').get(cleanCode) as any;
          if (disc) {
            const calc = calculateDiscountAmount(disc, subtotal, lineItems, shippingTotal);
            if (calc.valid) {
              if (calc.freeShipping) {
                shippingTotal = 0;
              } else {
                discountTotal = calc.discountAmount;
              }
              db.prepare("UPDATE discounts SET used_count = used_count + 1, updated_at = datetime('now') WHERE id = ?").run(disc.id);
            }
          }
        }
      }

      const taxable = Math.max(0, subtotal - discountTotal);
      const taxTotal = Math.round((taxable * (settings.tax_percent || 0)) / 100);
      const preCreditTotal = taxable + shippingTotal + taxTotal;

      let creditUsed = 0;
      if (input.use_store_credit && req.customer) {
        const custRow = db.prepare('SELECT store_credit FROM customers WHERE id = ?').get(req.customer.id) as { store_credit: number } | undefined;
        const availableCredit = Math.max(0, Number(custRow?.store_credit || 0));
        creditUsed = Math.min(availableCredit, preCreditTotal);
        if (creditUsed > 0) {
          db.prepare("UPDATE customers SET store_credit = store_credit - ?, updated_at = datetime('now') WHERE id = ?").run(
            creditUsed,
            req.customer.id
          );
        }
      }

      const total = Math.max(0, preCreditTotal - creditUsed);

      // Auto order number starting at #1001
      const lastOrder = db.prepare('SELECT MAX(id) as maxId FROM orders').get() as { maxId: number | null };
      const nextNum = 1001 + (lastOrder?.maxId || 0);
      const orderNumber = `#${nextNum}`;

      const isCod = input.payment_method === 'cod' && total > 0;
      const paymentStatus = total === 0 ? 'paid' : isCod ? 'cod' : 'pending';
      const orderStatus = total === 0 || isCod ? 'confirmed' : 'placed';
      const paymentDeadline =
        paymentStatus === 'pending' ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() : null;
      const paymentToken = crypto.randomBytes(24).toString('hex');

      const shippingAddr = {
        name: input.name,
        phone: normalizedPhone,
        address_line: input.address_line,
        city: input.city,
        province: input.province,
        postal_code: input.postal_code,
      };

      const orderId = Number(
        db
          .prepare(
            `INSERT INTO orders (
              order_number, customer_id, email, phone, shipping_address,
              subtotal, discount_total, shipping_total, tax_total, credit_used, total,
              payment_method, payment_status, fulfillment_status, order_status, notes, discount_code,
              payment_deadline, payment_token, idempotency_key
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unfulfilled', ?, ?, ?, ?, ?, ?)`
          )
          .run(
            orderNumber,
            req.customer?.id ?? null,
            input.email.toLowerCase(),
            normalizedPhone,
            JSON.stringify(shippingAddr),
            subtotal,
            discountTotal,
            shippingTotal,
            taxTotal,
            creditUsed,
            total,
            input.payment_method,
            paymentStatus,
            orderStatus,
            input.notes || '',
            cleanCode || null,
            paymentDeadline,
            paymentToken,
            input.idempotency_key || null
          ).lastInsertRowid
      );

      const insItem = db.prepare(
        'INSERT INTO order_items (order_id, product_id, variant_id, title, variant_title, sku, price, quantity, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      lineItems.forEach((li) =>
        insItem.run(orderId, li.product_id, li.variant_id, li.title, li.variant_title, li.sku, li.price, li.quantity, li.image)
      );

      db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(
        orderId,
        orderStatus,
        isCod
          ? 'Order confirmed (Cash on Delivery).'
          : total === 0
          ? 'Order confirmed (Paid via Store Credit).'
          : `Order placed via ${input.payment_method.toUpperCase()} — Pending Payment (24h window).`
      );

      if (req.customer) {
        db.prepare(
          "UPDATE customers SET total_spent = total_spent + ?, orders_count = orders_count + 1, updated_at = datetime('now') WHERE id = ?"
        ).run(total, req.customer.id);
        db.prepare('DELETE FROM carts WHERE customer_id = ?').run(req.customer.id);
      }

      if (input.session_id || input.email) {
        db.prepare("UPDATE abandoned_carts SET recovered = 1, updated_at = datetime('now') WHERE cart_id = ? OR email = ?").run(
          input.session_id,
          input.email.toLowerCase()
        );
      }

      return {
        id: orderId,
        order_number: orderNumber,
        subtotal,
        discount_total: discountTotal,
        shipping_total: shippingTotal,
        tax_total: taxTotal,
        credit_used: creditUsed,
        total,
        payment_method: input.payment_method,
        payment_status: paymentStatus,
        order_status: orderStatus,
        payment_deadline: paymentDeadline,
        payment_token: paymentToken,
        shipping_address: shippingAddr,
        items: lineItems,
      };
    })();

    setOrderAccessCookie(res, req, orderResult.order_number, orderResult.payment_token);

    const baseUrl = getBaseUrl(req);
    const payUrl = `${baseUrl}/payment/${encodeURIComponent(orderResult.order_number)}`;
    if (orderResult.payment_status === 'pending') {
      db.prepare('INSERT INTO email_logs (recipient, subject, template, body_preview) VALUES (?, ?, ?, ?)').run(
        input.email.toLowerCase(),
        `Complete Payment for Order ${orderResult.order_number} — Outfits By KD`,
        'order_payment_pending',
        `Thank you ${input.name}! Order ${orderResult.order_number} (Rs. ${orderResult.total.toLocaleString()}) is reserved for 24 hours. Pay Now: ${payUrl}`
      );
    } else {
      db.prepare('INSERT INTO email_logs (recipient, subject, template, body_preview) VALUES (?, ?, ?, ?)').run(
        input.email.toLowerCase(),
        `Order ${orderResult.order_number} Confirmed — Outfits By KD`,
        'order_confirmation',
        `Thank you ${input.name}! Order ${orderResult.order_number} is Confirmed (${orderResult.payment_status === 'cod' ? 'Cash on Delivery' : 'Paid'}). Payable Total: Rs. ${orderResult.total.toLocaleString()} to ${input.city}.`
      );
    }
    db.prepare('INSERT INTO email_logs (recipient, subject, template, body_preview) VALUES (?, ?, ?, ?)').run(
      settings.contact_email,
      `New Order ${orderResult.order_number} (Rs. ${orderResult.total.toLocaleString()})`,
      'admin_new_order',
      `${input.name} (${input.city}) ordered ${orderResult.items.length} line item(s) via ${input.payment_method} [${orderResult.payment_status}].`
    );

    res.json({ order: orderResult });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Unable to process checkout.' });
  }
});

// --- Customer Order Payment Page Endpoints (Strictly Owner-Authorized) ---
app.get('/api/orders/:orderNumber/payment', attachCustomer, (req: AuthedRequest, res) => {
  processPaymentDeadlines();
  const orderNumber = normalizeOrderNumberParam(req.params.orderNumber);
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber) as any;
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const access = authorizeOrderPaymentAccess(req, order);
  if (access === 'forbidden') {
    return res.status(403).json({ error: 'You are not authorized to view payment details for this order.' });
  }
  if (access === 'needs_verification') {
    return res.status(401).json({
      error: 'Please verify your email and mobile number to access payment details for this order.',
      needsVerification: true,
      order_number: order.order_number,
    });
  }

  const rawSettings = getRawSiteSettingsRow();
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  const events = db.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY created_at ASC, id ASC').all(order.id);

  res.json({
    order: {
      ...sanitizeOrderForClient(order),
      items,
      events,
    },
    bank_details: resolveBankDetails(rawSettings),
    gateway_mode: getEffectiveGatewayMode(rawSettings),
    gateway_status: getGatewayEnvStatus(),
    whatsapp_number: rawSettings?.whatsapp_number || '923709317114',
  });
});

app.post('/api/orders/:orderNumber/verify-access', rateLimit('order_verify', 12, 60_000), attachCustomer, (req: AuthedRequest, res) => {
  const orderNumber = normalizeOrderNumberParam(req.params.orderNumber);
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber) as any;
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  if (req.customer && order.customer_id && req.customer.id !== order.customer_id) {
    return res.status(403).json({ error: 'You are not authorized to access this order.' });
  }

  const email = String(req.body?.email || '').trim().toLowerCase();
  const phone = normalizePkMobile(String(req.body?.phone || ''));
  const orderPhone = normalizePkMobile(order.phone || '');

  if (!email || email !== String(order.email || '').toLowerCase() || !phone || phone !== orderPhone) {
    return res.status(403).json({ error: 'Email and mobile number do not match this order.' });
  }

  let token = order.payment_token;
  if (!token) {
    token = crypto.randomBytes(24).toString('hex');
    db.prepare('UPDATE orders SET payment_token = ? WHERE id = ?').run(token, order.id);
  }
  setOrderAccessCookie(res, req, order.order_number, token);
  res.json({ ok: true, payment_token: token });
});

app.post('/api/orders/:orderNumber/payment-proof', rateLimit('payment_proof', 12, 60_000), attachCustomer, (req: AuthedRequest, res) => {
  processPaymentDeadlines();
  const orderNumber = normalizeOrderNumberParam(req.params.orderNumber);
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber) as any;
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const access = authorizeOrderPaymentAccess(req, order);
  if (access === 'forbidden') {
    return res.status(403).json({ error: 'You are not authorized to submit payment for this order.' });
  }
  if (access === 'needs_verification') {
    return res.status(401).json({ error: 'Order ownership verification required.', needsVerification: true });
  }

  if (order.order_status === 'cancelled') {
    return res.status(400).json({ error: 'This order has been cancelled and can no longer accept payment.' });
  }
  if (order.payment_status === 'paid' || order.payment_status === 'cod') {
    return res.status(400).json({ error: 'Payment has already been completed for this order.' });
  }
  if (order.payment_status === 'awaiting_verification') {
    return res.status(400).json({ error: 'Payment proof has already been submitted and is awaiting verification.' });
  }
  if (order.payment_deadline && new Date(order.payment_deadline).getTime() <= Date.now()) {
    processPaymentDeadlines(true);
    return res.status(400).json({ error: 'The 24-hour payment deadline for this order has expired.' });
  }

  const parsed = z
    .object({
      transaction_id: z.string().trim().min(4, 'Enter a valid Transaction ID (minimum 4 characters)').max(100),
      screenshot: z.string().min(30, 'Payment receipt screenshot is required'),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Transaction ID and screenshot are required.' });
  }

  const match = parsed.data.screenshot.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return res.status(400).json({ error: 'Screenshot must be a valid JPEG, PNG, or WebP image.' });
  }

  const ext = match[1] === 'png' ? '.png' : match[1] === 'webp' ? '.webp' : '.jpg';
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    return res.status(400).json({ error: 'Screenshot image must be smaller than 5 MB.' });
  }

  const proofsDir = getProofsDir();
  const filename = `proof_${order.id}_${Date.now()}_${crypto.randomBytes(8).toString('hex')}${ext}`;
  const targetPath = path.resolve(proofsDir, filename);
  if (!targetPath.startsWith(proofsDir + path.sep)) {
    return res.status(400).json({ error: 'Invalid proof file path.' });
  }
  fs.writeFileSync(targetPath, buffer);

  db.transaction(() => {
    db.prepare(
      `UPDATE orders
       SET payment_method = 'bank_transfer',
           payment_status = 'awaiting_verification',
           payment_reference = ?,
           payment_proof_url = ?,
           payment_submitted_at = datetime('now'),
           payment_rejected_reason = NULL,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(parsed.data.transaction_id, filename, order.id);

    db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(
      order.id,
      'awaiting_verification',
      `Bank Transfer proof submitted (TID: ${parsed.data.transaction_id})`
    );
  })();

  const rawSettings = getRawSiteSettingsRow();
  db.prepare('INSERT INTO email_logs (recipient, subject, template, body_preview) VALUES (?, ?, ?, ?)').run(
    order.email,
    `Payment Proof Received for Order ${order.order_number} — Outfits By KD`,
    'payment_proof_submitted',
    `We received your Bank Transfer proof (TID: ${parsed.data.transaction_id}) for Order ${order.order_number}. Our team will verify and confirm shortly.`
  );
  db.prepare('INSERT INTO email_logs (recipient, subject, template, body_preview) VALUES (?, ?, ?, ?)').run(
    rawSettings?.contact_email || 'mansoorbalti112@gmail.com',
    `Verify Payment: Order ${order.order_number} (Rs. ${Number(order.total).toLocaleString()})`,
    'admin_payment_proof_alert',
    `Customer submitted TID ${parsed.data.transaction_id} for Order ${order.order_number}. Review in Admin -> Pending Payments.`
  );

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as any;
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  const events = db.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY created_at ASC, id ASC').all(order.id);
  res.json({
    ok: true,
    order: {
      ...sanitizeOrderForClient(updated),
      items,
      events,
    },
  });
});

// --- Protected Payment Proof Image Endpoint (HMAC-Signed URL OR Staff Auth) ---
app.get('/api/payment-proofs/:filename', (req, res) => {
  const filename = path.basename(String(req.params.filename || '').trim());
  if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return res.status(400).json({ error: 'Invalid proof filename.' });
  }

  const exp = String(req.query.exp || '');
  const sig = String(req.query.sig || '');
  const staffPayload = extractBearerOrCookie(req, 'zayr_admin_session');
  const isStaff = Boolean(staffPayload && staffPayload.kind === 'staff');
  const hasSignedUrl = verifyProofAccess(filename, exp, sig);

  if (!isStaff && !hasSignedUrl) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  const proofsDir = getProofsDir();
  const targetPath = path.resolve(proofsDir, filename);
  if (!targetPath.startsWith(proofsDir + path.sep) || !fs.existsSync(targetPath)) {
    return res.status(404).json({ error: 'Payment proof not found.' });
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=300');
  return res.sendFile(targetPath);
});

// --- JazzCash & Easypaisa Hosted Checkout Initiation & Signed Callbacks ---
app.post('/api/gateway/initiate', rateLimit('gateway_init', 15, 60_000), attachCustomer, (req: AuthedRequest, res) => {
  processPaymentDeadlines();
  const parsed = z
    .object({
      order_number: z.string().min(1),
      gateway: z.enum(['jazzcash', 'easypaisa', 'card']),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid payment gateway request.' });

  const orderNumber = normalizeOrderNumberParam(parsed.data.order_number);
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber) as any;
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const access = authorizeOrderPaymentAccess(req, order);
  if (access === 'forbidden') return res.status(403).json({ error: 'Access denied.' });
  if (access === 'needs_verification') {
    return res.status(401).json({ error: 'Order verification required.', needsVerification: true });
  }

  if (order.order_status === 'cancelled') {
    return res.status(400).json({ error: 'Cancelled order cannot be paid.' });
  }
  if (order.payment_status === 'paid' || order.payment_status === 'cod') {
    return res.status(400).json({ error: 'Order is already paid.' });
  }
  if (order.payment_status === 'awaiting_verification') {
    return res.status(400).json({ error: 'Bank Transfer proof is already awaiting verification.' });
  }

  const rawSettings = getRawSiteSettingsRow();
  const gatewayMode = getEffectiveGatewayMode(rawSettings);
  const envStatus = getGatewayEnvStatus();
  if (gatewayMode === 'coming_soon') {
    return res.status(400).json({ error: 'Online gateway is coming soon. Please use Bank Transfer (Bank Alfalah).' });
  }
  if (gatewayMode === 'live') {
    if (parsed.data.gateway === 'jazzcash' && !envStatus.jazzcashConfigured) {
      return res.status(400).json({ error: 'JazzCash merchant credentials are not configured in environment.' });
    }
    if (parsed.data.gateway === 'easypaisa' && !envStatus.easypaisaConfigured) {
      return res.status(400).json({ error: 'Easypaisa merchant credentials are not configured in environment.' });
    }
    if (parsed.data.gateway === 'card') {
      return res.status(400).json({ error: 'Card gateway is not configured in live mode yet.' });
    }
  }

  const txnRefNo = `KD${Date.now()}${order.id}`;
  const baseUrl = getBaseUrl(req);
  const built =
    parsed.data.gateway === 'easypaisa'
      ? buildEasypaisaCheckoutPayload({
          orderNumber: order.order_number,
          amountPkr: order.total,
          customerEmail: order.email,
          customerPhone: order.phone,
          baseUrl,
          mode: gatewayMode,
          txnRefNo,
        })
      : buildJazzCashCheckoutPayload({
          orderNumber: order.order_number,
          amountPkr: order.total,
          customerEmail: order.email,
          customerPhone: order.phone,
          baseUrl,
          mode: gatewayMode,
          txnRefNo,
        });

  db.prepare(
    "UPDATE orders SET payment_method = ?, gateway_transaction_id = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(parsed.data.gateway, txnRefNo, order.id);

  if (gatewayMode === 'sandbox') {
    return res.json({
      mode: 'sandbox',
      gateway: parsed.data.gateway,
      order_number: order.order_number,
      amount: order.total,
      gateway_transaction_id: txnRefNo,
      signature_preview: String(built.fields.pp_SecureHash || built.fields.merchantHashedReq || '').slice(0, 20),
    });
  }

  return res.json({
    mode: 'redirect',
    gateway: parsed.data.gateway,
    actionUrl: built.actionUrl,
    fields: built.fields,
  });
});

app.post('/api/gateway/sandbox/complete', rateLimit('gateway_sandbox', 20, 60_000), attachCustomer, (req: AuthedRequest, res) => {
  const rawSettings = getRawSiteSettingsRow();
  if (getEffectiveGatewayMode(rawSettings) !== 'sandbox') {
    return res.status(403).json({ error: 'Sandbox gateway completion is only allowed in sandbox mode.' });
  }

  const parsed = z
    .object({
      order_number: z.string().min(1),
      gateway: z.enum(['jazzcash', 'easypaisa', 'card']),
      outcome: z.enum(['success', 'failure']),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid sandbox completion request.' });

  const orderNumber = normalizeOrderNumberParam(parsed.data.order_number);
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber) as any;
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const access = authorizeOrderPaymentAccess(req, order);
  if (access === 'forbidden') return res.status(403).json({ error: 'Access denied.' });
  if (access === 'needs_verification') {
    return res.status(401).json({ error: 'Order verification required.', needsVerification: true });
  }
  if (order.order_status === 'cancelled') {
    return res.status(400).json({ error: 'Cancelled orders cannot accept payment.' });
  }
  if (order.payment_status === 'paid') {
    return res.status(400).json({ error: 'Order is already marked Paid.' });
  }

  const txnId = order.gateway_transaction_id || `SBX${Date.now()}${order.id}`;
  const isSuccess = parsed.data.outcome === 'success';

  // Exercise real HMAC hash generation & verification in sandbox mode
  if (parsed.data.gateway === 'easypaisa') {
    const key = getEasypaisaSecretForMode('sandbox');
    const callbackParams: Record<string, string> = {
      orderRefNum: order.order_number.replace(/^#/, ''),
      transactionId: txnId,
      status: isSuccess ? '0000' : '0002',
      amount: Number(order.total).toFixed(2),
    };
    const signed = crypto
      .createHmac('sha256', key)
      .update(
        Object.keys(callbackParams)
          .sort()
          .map((k) => `${k}=${callbackParams[k]}`)
          .join('&')
      )
      .digest('hex')
      .toUpperCase();
    callbackParams.merchantHashedReq = signed;
    if (!verifyEasypaisaHash(callbackParams, key)) {
      return res.status(500).json({ error: 'Sandbox Easypaisa signature verification error.' });
    }
  } else {
    const salt = getJazzCashSecretForMode('sandbox');
    const callbackParams: Record<string, string> = {
      pp_TxnRefNo: txnId,
      pp_BillReference: order.order_number.replace(/^#/, ''),
      pp_Amount: String(Math.round(order.total * 100)),
      pp_ResponseCode: isSuccess ? '000' : '124',
      pp_ResponseMessage: isSuccess ? 'Sandbox Approved' : 'Sandbox Payment Declined',
    };
    const sortedVals = Object.keys(callbackParams)
      .filter((k) => k.startsWith('pp_'))
      .sort()
      .map((k) => callbackParams[k])
      .join('&');
    callbackParams.pp_SecureHash = crypto
      .createHmac('sha256', salt)
      .update(`${salt}&${sortedVals}`)
      .digest('hex')
      .toUpperCase();
    if (!verifyJazzCashHash(callbackParams, salt)) {
      return res.status(500).json({ error: 'Sandbox JazzCash signature verification error.' });
    }
  }

  if (isSuccess) {
    db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET payment_method = ?,
             payment_status = 'paid',
             order_status = CASE WHEN order_status = 'placed' THEN 'confirmed' ELSE order_status END,
             payment_reference = ?,
             gateway_transaction_id = ?,
             payment_verified_at = datetime('now'),
             payment_rejected_reason = NULL,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(parsed.data.gateway, txnId, txnId, order.id);

      db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(
        order.id,
        'confirmed',
        `${parsed.data.gateway.toUpperCase()} sandbox payment verified (${txnId}).`
      );
    })();

    db.prepare('INSERT INTO email_logs (recipient, subject, template, body_preview) VALUES (?, ?, ?, ?)').run(
      order.email,
      `Payment Confirmed for Order ${order.order_number} — Outfits By KD`,
      'payment_verified',
      `Your ${parsed.data.gateway.toUpperCase()} payment (${txnId}) for Order ${order.order_number} was successful and your order is confirmed.`
    );
  } else {
    db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET payment_method = ?,
             payment_status = 'failed',
             gateway_transaction_id = ?,
             payment_rejected_reason = 'Gateway declined test transaction. Please retry or use Bank Transfer.',
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(parsed.data.gateway, txnId, order.id);

      db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(
        order.id,
        'payment_failed',
        `${parsed.data.gateway.toUpperCase()} sandbox transaction failed (${txnId}).`
      );
    })();
  }

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as any;
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  const events = db.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY created_at ASC, id ASC').all(order.id);
  return res.json({
    ok: isSuccess,
    order: { ...sanitizeOrderForClient(updated), items, events },
  });
});

app.post('/api/gateway/jazzcash/return', (req, res) => {
  const payload = req.body || {};
  const rawSettings = getRawSiteSettingsRow();
  const mode = getEffectiveGatewayMode(rawSettings);
  const salt = getJazzCashSecretForMode(mode);

  if (!verifyJazzCashHash(payload, salt)) {
    return res.status(401).json({ error: 'Invalid JazzCash response signature.' });
  }

  const orderNumRaw = String(payload.pp_BillReference || payload.order_number || '').trim();
  const orderNumber = normalizeOrderNumberParam(orderNumRaw);
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber) as any;
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const isSuccess = String(payload.pp_ResponseCode || '') === '000';
  const txnId = String(payload.pp_TxnRefNo || order.gateway_transaction_id || '');
  const safeRedirectUrl = `/payment/${encodeURIComponent(order.order_number)}?gateway=jazzcash&result=${isSuccess ? 'success' : 'failed'}`;

  if (order.payment_status === 'paid') {
    return res.redirect(302, safeRedirectUrl);
  }

  if (isSuccess) {
    db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET payment_method = 'jazzcash',
             payment_status = 'paid',
             order_status = CASE WHEN order_status = 'placed' THEN 'confirmed' ELSE order_status END,
             payment_reference = ?,
             gateway_transaction_id = ?,
             gateway_raw_response = ?,
             payment_verified_at = datetime('now'),
             payment_rejected_reason = NULL,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(txnId, txnId, JSON.stringify({ code: payload.pp_ResponseCode, txnId }), order.id);
      db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(
        order.id,
        'confirmed',
        `JazzCash payment verified (${txnId}).`
      );
    })();
    db.prepare('INSERT INTO email_logs (recipient, subject, template, body_preview) VALUES (?, ?, ?, ?)').run(
      order.email,
      `Payment Confirmed for Order ${order.order_number} — Outfits By KD`,
      'payment_verified',
      `Your JazzCash payment (${txnId}) for Order ${order.order_number} is confirmed.`
    );
  } else {
    const msg = String(payload.pp_ResponseMessage || 'JazzCash payment was not completed.');
    db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET payment_method = 'jazzcash',
             payment_status = 'failed',
             gateway_transaction_id = ?,
             gateway_raw_response = ?,
             payment_rejected_reason = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(txnId, JSON.stringify({ code: payload.pp_ResponseCode, msg }), msg, order.id);
      db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(
        order.id,
        'payment_failed',
        `JazzCash payment failed: ${msg}`
      );
    })();
  }

  return res.redirect(302, safeRedirectUrl);
});

const handleEasypaisaReturn = (req: express.Request, res: express.Response) => {
  const payload = Object.keys(req.body || {}).length > 0 ? req.body : req.query || {};
  const rawSettings = getRawSiteSettingsRow();
  const mode = getEffectiveGatewayMode(rawSettings);
  const hashKey = getEasypaisaSecretForMode(mode);

  if (!verifyEasypaisaHash(payload as Record<string, unknown>, hashKey)) {
    return res.status(401).json({ error: 'Invalid Easypaisa response signature.' });
  }

  const orderNumRaw = String((payload as any).orderRefNum || (payload as any).order_number || '').trim();
  const orderNumber = normalizeOrderNumberParam(orderNumRaw);
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber) as any;
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const statusCode = String((payload as any).status || (payload as any).responseCode || '');
  const isSuccess = statusCode === '0000' || statusCode === '000';
  const txnId = String((payload as any).transactionId || order.gateway_transaction_id || '');
  const safeRedirectUrl = `/payment/${encodeURIComponent(order.order_number)}?gateway=easypaisa&result=${isSuccess ? 'success' : 'failed'}`;

  if (order.payment_status === 'paid') {
    return res.redirect(302, safeRedirectUrl);
  }

  if (isSuccess) {
    db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET payment_method = 'easypaisa',
             payment_status = 'paid',
             order_status = CASE WHEN order_status = 'placed' THEN 'confirmed' ELSE order_status END,
             payment_reference = ?,
             gateway_transaction_id = ?,
             gateway_raw_response = ?,
             payment_verified_at = datetime('now'),
             payment_rejected_reason = NULL,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(txnId, txnId, JSON.stringify({ status: statusCode, txnId }), order.id);
      db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(
        order.id,
        'confirmed',
        `Easypaisa payment verified (${txnId}).`
      );
    })();
    db.prepare('INSERT INTO email_logs (recipient, subject, template, body_preview) VALUES (?, ?, ?, ?)').run(
      order.email,
      `Payment Confirmed for Order ${order.order_number} — Outfits By KD`,
      'payment_verified',
      `Your Easypaisa payment (${txnId}) for Order ${order.order_number} is confirmed.`
    );
  } else {
    const msg = String((payload as any).desc || (payload as any).message || 'Easypaisa payment was not completed.');
    db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET payment_method = 'easypaisa',
             payment_status = 'failed',
             gateway_transaction_id = ?,
             gateway_raw_response = ?,
             payment_rejected_reason = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(txnId, JSON.stringify({ status: statusCode, msg }), msg, order.id);
      db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(
        order.id,
        'payment_failed',
        `Easypaisa payment failed: ${msg}`
      );
    })();
  }

  return res.redirect(302, safeRedirectUrl);
};

app.post('/api/gateway/easypaisa/return', handleEasypaisaReturn);
app.get('/api/gateway/easypaisa/return', handleEasypaisaReturn);

// --- Payment Webhook (Strict Mandatory HMAC-SHA256 Verification) ---
app.post('/api/payment/webhook', (req, res) => {
  const sig = String(req.headers['x-payment-signature'] || '').trim();
  const secret = process.env.PAYMENT_WEBHOOK_SECRET?.trim() || '';
  if (!secret) {
    return res.status(503).json({ error: 'Payment webhook secret is not configured.' });
  }
  const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(req.body || {})).digest('hex');
  if (!sig || sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return res.status(401).json({ error: 'Invalid or missing webhook signature.' });
  }

  const parsed = z
    .object({
      order_number: z.string().min(1),
      payment_status: z.enum(['paid', 'failed']),
      transaction_id: z.string().optional().default(''),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid webhook payload.' });

  const orderNumber = normalizeOrderNumberParam(parsed.data.order_number);
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber) as any;
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  if (order.payment_status === 'paid') {
    return res.json({ ok: true, alreadyPaid: true });
  }

  if (parsed.data.payment_status === 'paid') {
    db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET payment_status = 'paid',
             order_status = CASE WHEN order_status = 'placed' THEN 'confirmed' ELSE order_status END,
             payment_reference = COALESCE(NULLIF(?, ''), payment_reference),
             gateway_transaction_id = COALESCE(NULLIF(?, ''), gateway_transaction_id),
             payment_verified_at = datetime('now'),
             payment_rejected_reason = NULL,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(parsed.data.transaction_id, parsed.data.transaction_id, order.id);
      db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(
        order.id,
        'confirmed',
        `Payment confirmed via webhook${parsed.data.transaction_id ? ` (${parsed.data.transaction_id})` : ''}.`
      );
    })();
  } else {
    db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET payment_status = 'failed',
             payment_rejected_reason = 'Gateway reported payment failure',
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(order.id);
      db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)').run(
        order.id,
        'payment_failed',
        'Gateway reported payment failure via webhook.'
      );
    })();
  }

  res.json({ ok: true });
});

// --- Order Tracking & Returns ---
app.post('/api/orders/track', (req, res) => {
  processPaymentDeadlines();
  const rawNum = String(req.body?.order_number || '').trim();
  const orderNumber = rawNum.startsWith('#') ? rawNum : `#${rawNum}`;
  const contact = String(req.body?.contact || '').trim().toLowerCase();

  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber) as any;
  if (!order) return res.status(404).json({ error: 'No order found with that order number.' });

  const emailMatch = order.email.toLowerCase() === contact;
  const phoneMatch = normalizePkMobile(order.phone) === normalizePkMobile(contact) && contact.replace(/\D/g, '').length >= 7;
  if (!emailMatch && !phoneMatch) {
    return res.status(403).json({ error: 'Email or phone number does not match this order.' });
  }

  let token = order.payment_token;
  if (!token) {
    token = crypto.randomBytes(24).toString('hex');
    db.prepare('UPDATE orders SET payment_token = ? WHERE id = ?').run(token, order.id);
  }
  setOrderAccessCookie(res, req, order.order_number, token);

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  const events = db.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY created_at ASC, id ASC').all(order.id);
  const returns = db.prepare('SELECT * FROM returns WHERE order_id = ?').all(order.id);

  res.json({
    order: {
      ...sanitizeOrderForClient(order),
      payment_token: token,
      items,
      events,
      returns,
    },
  });
});

app.post('/api/returns', rateLimit('returns', 10, 60_000), (req, res) => {
  const { order_number, email, items, reason, photo } = req.body;
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(order_number) as any;
  if (!order || order.email.toLowerCase() !== String(email || '').toLowerCase()) {
    return res.status(404).json({ error: 'Matching order not found.' });
  }
  const settings = getSiteSettings();
  const returnDays = Math.max(1, Number(settings.return_days || 7));
  const refTimestamp = Date.parse(order.updated_at || order.created_at);
  if (order.fulfillment_status === 'delivered' && Number.isFinite(refTimestamp)) {
    const daysElapsed = (Date.now() - refTimestamp) / (1000 * 60 * 60 * 24);
    if (daysElapsed > returnDays) {
      return res.status(400).json({
        error: `Exchange or return is allowed within ${returnDays} days of delivery only. No exchange or return after ${returnDays} days.`,
      });
    }
  }
  const refundEstimate = Array.isArray(items)
    ? items.reduce((sum: number, i: any) => sum + Number(i.price || 0) * Number(i.quantity || 1), 0)
    : order.total;

  const id = Number(
    db
      .prepare('INSERT INTO returns (order_id, order_number, customer_email, items, reason, photo, status, refund_amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(order.id, order.order_number, order.email, JSON.stringify(items || []), reason || 'Size / Fit issue', photo || null, 'requested', refundEstimate)
      .lastInsertRowid
  );
  res.json({ id, status: 'requested' });
});

// --- Reviews, Back in Stock, Newsletter, Contact ---
app.post('/api/reviews', rateLimit('reviews', 10, 60_000), attachCustomer, (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      product_id: z.number().int().positive(),
      author_name: z.string().min(2).max(80),
      rating: z.number().int().min(1).max(5),
      title: z.string().max(120).optional().default(''),
      body: z.string().min(5).max(1500),
      photos: z.array(z.string()).max(3).optional().default([]),
    })
    .safeParse(req.body);

  if (!parsed.success) return res.status(400).json({ error: 'Please complete all review fields.' });

  const verified = req.customer
    ? Boolean(
        db
          .prepare(
            `SELECT oi.id FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.customer_id = ? AND oi.product_id = ? LIMIT 1`
          )
          .get(req.customer.id, parsed.data.product_id)
      )
    : false;

  db.prepare(
    `INSERT INTO reviews (product_id, customer_id, author_name, rating, title, body, photos, status, verified_purchase)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  ).run(
    parsed.data.product_id,
    req.customer?.id ?? null,
    parsed.data.author_name,
    parsed.data.rating,
    parsed.data.title,
    parsed.data.body,
    JSON.stringify(parsed.data.photos),
    verified ? 1 : 0
  );

  res.json({ ok: true, message: 'Thank you. Your review has been submitted for studio moderation.' });
});

app.post('/api/back-in-stock', rateLimit('bis', 15, 60_000), (req, res) => {
  const { variant_id, product_id, contact } = req.body;
  if (!variant_id || !contact) return res.status(400).json({ error: 'Email or WhatsApp number is required.' });
  db.prepare('INSERT INTO back_in_stock_requests (variant_id, product_id, contact) VALUES (?, ?, ?)').run(
    Number(variant_id),
    Number(product_id),
    String(contact).trim()
  );
  res.json({ ok: true, message: 'You will be notified as soon as this size is restocked.' });
});

app.post('/api/newsletter', rateLimit('newsletter', 15, 60_000), (req, res) => {
  const parsed = z.object({ email: z.string().email() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Please enter a valid email address.' });
  const email = parsed.data.email.toLowerCase();
  const exists = db.prepare('SELECT id FROM newsletter_subscribers WHERE email = ?').get(email);
  if (exists) return res.json({ ok: true, alreadySubscribed: true, message: 'You are already on our studio dispatch list.' });
  db.prepare('INSERT INTO newsletter_subscribers (email) VALUES (?)').run(email);
  res.json({ ok: true, message: 'Welcome to Outfits By KD. Use WELCOME10 for 10% off.' });
});

app.post('/api/contact', rateLimit('contact', 10, 60_000), (req, res) => {
  const parsed = z
    .object({
      name: z.string().min(2),
      email: z.string().optional().default(''),
      phone: z.string().min(3),
      message: z.string().min(3),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Please complete all required fields.' });
  db.prepare('INSERT INTO contact_messages (name, email, phone, message) VALUES (?, ?, ?, ?)').run(
    parsed.data.name,
    parsed.data.email || '',
    parsed.data.phone,
    parsed.data.message
  );
  res.json({ ok: true });
});

// --- Blog & Pages ---
app.get('/api/blog', (_req, res) => {
  res.json({ posts: db.prepare('SELECT * FROM blog_posts ORDER BY published_at DESC').all() });
});

app.get('/api/blog/:slug', (req, res) => {
  const post = db.prepare('SELECT * FROM blog_posts WHERE slug = ?').get(req.params.slug);
  if (!post) return res.status(404).json({ error: 'Article not found.' });
  const related = db.prepare('SELECT * FROM blog_posts WHERE slug != ? ORDER BY published_at DESC LIMIT 3').all(req.params.slug);
  res.json({ post, related });
});

app.get('/api/pages/:slug', (req, res) => {
  const page = db.prepare('SELECT * FROM pages WHERE slug = ?').get(req.params.slug);
  if (!page) return res.status(404).json({ error: 'Page not found.' });
  res.json({ page });
});

// --- Customer Authentication & Account Dashboard ---
app.post('/api/auth/signup', rateLimit('auth_signup', 10, 60_000), (req, res) => {
  const parsed = z
    .object({
      name: z.string().min(2),
      email: z.string().email(),
      phone: z.string().optional().default(''),
      password: z.string().min(8),
      accepts_marketing: z.boolean().optional().default(true),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid signup fields.' });

  const email = parsed.data.email.toLowerCase();
  const exists = db.prepare('SELECT id FROM customers WHERE email = ?').get(email);
  if (exists) return res.status(409).json({ error: 'An account with this email already exists.' });

  const id = Number(
    db
      .prepare('INSERT INTO customers (email, password_hash, name, phone, accepts_marketing) VALUES (?, ?, ?, ?, ?)')
      .run(email, hashPassword(parsed.data.password), parsed.data.name, parsed.data.phone, parsed.data.accepts_marketing ? 1 : 0)
      .lastInsertRowid
  );

  db.prepare('INSERT INTO email_logs (recipient, subject, template, body_preview) VALUES (?, ?, ?, ?)').run(
    email,
    'Welcome to Outfits By KD',
    'welcome_email',
    `Welcome ${parsed.data.name}. Your customer account is ready.`
  );

  const token = signToken({ sub: id, email, kind: 'customer' });
  setAuthCookie(res, 'zayr_customer_session', token);
  const customer = db
    .prepare('SELECT id, email, name, phone, accepts_marketing, tags, total_spent, orders_count, store_credit, created_at FROM customers WHERE id = ?')
    .get(id) as any;
  customer.tags = [];
  res.json({ token, customer });
});

app.post('/api/auth/login', rateLimit('auth_login', 15, 60_000), (req, res) => {
  const parsed = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Valid email and password required.' });

  const row = db.prepare('SELECT * FROM customers WHERE email = ?').get(parsed.data.email.toLowerCase()) as any;
  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }

  const token = signToken({ sub: row.id, email: row.email, kind: 'customer' });
  setAuthCookie(res, 'zayr_customer_session', token);
  const { password_hash: _ph, reset_token: _rt, ...safeCustomer } = row;
  safeCustomer.tags = safeJsonParse(safeCustomer.tags, []);
  res.json({ token, customer: safeCustomer });
});

app.post('/api/auth/logout', (_req, res) => {
  clearAuthCookie(res, 'zayr_customer_session');
  res.json({ ok: true });
});

app.post('/api/auth/forgot-password', rateLimit('forgot_pw', 8, 60_000), (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const row = db.prepare('SELECT id, name FROM customers WHERE email = ?').get(email) as any;
  if (row) {
    const resetToken = crypto.randomBytes(16).toString('hex');
    const exp = new Date(Date.now() + 3600_000).toISOString();
    db.prepare('UPDATE customers SET reset_token = ?, reset_expires_at = ? WHERE id = ?').run(resetToken, exp, row.id);
    db.prepare('INSERT INTO email_logs (recipient, subject, template, body_preview) VALUES (?, ?, ?, ?)').run(
      email,
      'Reset Your Outfits By KD Password',
      'password_reset',
      `Password reset token issued for ${row.name}.`
    );
  }
  res.json({ ok: true, message: 'If an account matches that email, password reset instructions have been sent.' });
});

app.get('/api/account/dashboard', requireCustomer, (req: AuthedRequest, res) => {
  processPaymentDeadlines();
  const cid = req.customer!.id;
  const cust = db.prepare('SELECT store_credit FROM customers WHERE id = ?').get(cid) as { store_credit?: number } | undefined;
  const orders = db
    .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC')
    .all(cid)
    .map((o: any) => ({
      ...sanitizeOrderForClient(o),
      items: db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id),
      events: db.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY created_at ASC').all(o.id),
    }));
  const addresses = db.prepare('SELECT * FROM addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC').all(cid);
  const wishlistRows = db.prepare('SELECT product_id FROM wishlists WHERE customer_id = ?').all(cid) as Array<{ product_id: number }>;
  const wishlistProducts = hydrateProducts(wishlistRows.map((w) => w.product_id));
  const returns = db
    .prepare('SELECT * FROM returns WHERE customer_email = ? ORDER BY created_at DESC')
    .all(req.customer!.email)
    .map((r: any) => ({ ...r, items: safeJsonParse(r.items, []) }));
  res.json({ orders, addresses, wishlistProducts, returns, store_credit: cust?.store_credit ?? 0 });
});

app.put('/api/account/profile', requireCustomer, (req: AuthedRequest, res) => {
  const { name, phone, accepts_marketing } = req.body;
  db.prepare("UPDATE customers SET name = ?, phone = ?, accepts_marketing = ?, updated_at = datetime('now') WHERE id = ?").run(
    name,
    phone || '',
    accepts_marketing ? 1 : 0,
    req.customer!.id
  );
  res.json({ ok: true });
});

app.post('/api/account/addresses', requireCustomer, (req: AuthedRequest, res) => {
  const a = req.body;
  db.transaction(() => {
    if (a.is_default) {
      db.prepare('UPDATE addresses SET is_default = 0 WHERE customer_id = ?').run(req.customer!.id);
    }
    db.prepare(
      'INSERT INTO addresses (customer_id, name, phone, address_line, city, province, postal_code, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(req.customer!.id, a.name, a.phone, a.address_line, a.city, a.province, a.postal_code || '', a.is_default ? 1 : 0);
  })();
  res.json({ ok: true });
});

app.delete('/api/account/addresses/:id', requireCustomer, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM addresses WHERE id = ? AND customer_id = ?').run(Number(req.params.id), req.customer!.id);
  res.json({ ok: true });
});

app.post('/api/account/wishlist/toggle', requireCustomer, (req: AuthedRequest, res) => {
  const pid = Number(req.body?.product_id);
  const exists = db.prepare('SELECT id FROM wishlists WHERE customer_id = ? AND product_id = ?').get(req.customer!.id, pid);
  if (exists) {
    db.prepare('DELETE FROM wishlists WHERE customer_id = ? AND product_id = ?').run(req.customer!.id, pid);
    return res.json({ saved: false });
  }
  db.prepare('INSERT OR IGNORE INTO wishlists (customer_id, product_id) VALUES (?, ?)').run(req.customer!.id, pid);
  res.json({ saved: true });
});

app.post('/api/account/wishlist/sync', requireCustomer, (req: AuthedRequest, res) => {
  const ids = Array.isArray(req.body?.productIds) ? req.body.productIds : [];
  const ins = db.prepare('INSERT OR IGNORE INTO wishlists (customer_id, product_id) VALUES (?, ?)');
  ids.forEach((pid: number) => ins.run(req.customer!.id, Number(pid)));
  const all = db
    .prepare('SELECT product_id FROM wishlists WHERE customer_id = ?')
    .all(req.customer!.id)
    .map((w: any) => w.product_id);
  res.json({ wishlistIds: all });
});

// --- Admin Panel Routes ---
app.use('/api/admin', adminRouter);

// --- SEO: Dynamic Sitemap, Robots & Google/Meta Product Feeds ---
app.get('/robots.txt', (req, res) => {
  const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get('/sitemap.xml', (req, res) => {
  const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
  const products = db.prepare("SELECT slug, updated_at FROM products WHERE status = 'active'").all() as any[];
  const collections = db.prepare('SELECT slug, updated_at FROM collections').all() as any[];
  const posts = db.prepare('SELECT slug, updated_at FROM blog_posts').all() as any[];
  const pages = db.prepare('SELECT slug, updated_at FROM pages').all() as any[];

  const urls = [
    `<url><loc>${baseUrl}/</loc><priority>1.0</priority></url>`,
    ...collections.map((c) => `<url><loc>${baseUrl}/collections/${c.slug}</loc><priority>0.8</priority></url>`),
    ...products.map((p) => `<url><loc>${baseUrl}/products/${p.slug}</loc><priority>0.9</priority></url>`),
    ...posts.map((p) => `<url><loc>${baseUrl}/blog/${p.slug}</loc><priority>0.6</priority></url>`),
    ...pages.map((p) => `<url><loc>${baseUrl}/pages/${p.slug}</loc><priority>0.5</priority></url>`),
  ];

  res
    .type('application/xml')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`);
});

app.get('/api/feed.xml', (req, res) => {
  const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
  const products = hydrateProducts();
  const itemsXml = products
    .map((p) => {
      const v = p.variants[0];
      const inStock = p.variants.some((vr) => vr.stock_quantity > 0) ? 'in stock' : 'out of stock';
      return `    <item>
      <g:id>${v?.sku || p.id}</g:id>
      <g:title><![CDATA[${p.title}]]></g:title>
      <g:description><![CDATA[${p.description}]]></g:description>
      <g:link>${baseUrl}/products/${p.slug}</g:link>
      <g:image_link>${baseUrl}${p.images[0]?.url || ''}</g:image_link>
      <g:availability>${inStock}</g:availability>
      <g:price>${v?.price || 0} PKR</g:price>
      <g:brand><![CDATA[${p.vendor}]]></g:brand>
    </item>`;
    })
    .join('\n');
  res
    .type('application/xml')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">\n  <channel>\n    <title>Outfits By KD Product Feed</title>\n    <link>${baseUrl}</link>\n${itemsXml}\n  </channel>\n</rss>`);
});

app.get('/api/feed.csv', (req, res) => {
  const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
  const products = hydrateProducts();
  const header = 'id,title,description,availability,condition,price,link,image_link,brand\n';
  const rows = products
    .map((p) => {
      const v = p.variants[0];
      const avail = p.variants.some((vr) => vr.stock_quantity > 0) ? 'in stock' : 'out of stock';
      return [
        v?.sku || p.id,
        p.title,
        p.description,
        avail,
        'new',
        `${v?.price || 0} PKR`,
        `${baseUrl}/products/${p.slug}`,
        `${baseUrl}${p.images[0]?.url || ''}`,
        p.vendor,
      ]
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(',');
    })
    .join('\n');
  res.type('text/csv').send(header + rows);
});

async function startServer() {
  try {
    console.log('[Startup] Initializing database...');
    await initDatabase();
    initSchema();
    seedDatabaseIfEmpty();
    console.log('[Startup] Database ready.');

    const parseCliFlag = (flag: string): string | undefined => {
      const idx = process.argv.indexOf(flag);
      if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
      const prefixed = process.argv.find((arg) => arg.startsWith(`${flag}=`));
      return prefixed ? prefixed.slice(flag.length + 1) : undefined;
    };
    const cliPortRaw = parseCliFlag('--port');
    const cliPort = cliPortRaw ? Number(cliPortRaw) : 0;
    const envPort = Number(process.env.PORT);
    const isProd = process.env.NODE_ENV === 'production';
    const PORT =
      Number.isFinite(cliPort) && cliPort > 0
        ? cliPort
        : isProd
          ? (Number.isFinite(envPort) && envPort > 0 ? envPort : 3000)
          : (Number.isFinite(envPort) && envPort > 0 && envPort !== 8080 ? envPort : 3000);
    const HOST = parseCliFlag('--host') || '0.0.0.0';
    const publicDir = path.resolve(process.cwd(), 'public');
    if (fs.existsSync(publicDir)) {
      app.get(['/favicon.ico', '/favicon.svg'], (req, res, next) => {
        const target = path.join(publicDir, req.path.replace(/^\/+/, ''));
        if (fs.existsSync(target)) {
          res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
          return res.sendFile(target);
        }
        return next();
      });
    }

    app.get('/healthz', (_req, res) => {
      res.status(200).json({ ok: true });
    });

    if (process.env.NODE_ENV !== 'production') {
      const hmrDisabled = process.env.DISABLE_HMR === 'true';
      if (hmrDisabled) {
        app.get('/@vite/client', (_req, res) => {
          res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
        });
      }

      const vitePromise = (async () => {
        const { createServer: createViteServer } = await import('vite');
        return createViteServer({
          server: {
            middlewareMode: true,
            ...(hmrDisabled ? { hmr: false, ws: false } : {}),
          },
          appType: 'spa',
        });
      })();

      vitePromise.catch((err) => {
        console.error('[FATAL] Vite initialization error:', err);
        process.exit(1);
      });

      app.use(async (req, res, next) => {
        try {
          const vite = await vitePromise;
          vite.middlewares(req, res, next);
        } catch (err) {
          next(err);
        }
      });
    } else {
      const distPath = path.resolve(process.cwd(), 'dist');
      if (!fs.existsSync(path.join(distPath, 'index.html'))) {
        console.warn('[Startup] Warning: dist/index.html not found. Run "npm run build" before starting in production.');
      }
      app.use(
        express.static(distPath, {
          etag: true,
          lastModified: true,
          setHeaders: (res, filePath) => {
            const rel = path.relative(distPath, filePath).replace(/\\/g, '/');
            if (rel === 'index.html') {
              res.setHeader('Cache-Control', 'no-cache, must-revalidate');
            } else if (rel.startsWith('assets/')) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else if (rel.startsWith('src/assets/')) {
              res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
            } else {
              res.setHeader('Cache-Control', 'public, max-age=86400');
            }
          },
        })
      );
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          return res.status(404).json({ error: 'Not found.' });
        }
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }

    const httpServer = app.listen(PORT, HOST, () => {
      console.log(`Outfits By KD storefront & admin server running on http://${HOST}:${PORT}`);
      processPaymentDeadlines(true);
      setInterval(() => processPaymentDeadlines(true), 5 * 60_000);
    });
    httpServer.on('error', (err) => {
      console.error('[FATAL] HTTP server error:', err);
      process.exit(1);
    });
  } catch (err) {
    console.error('[FATAL] Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
