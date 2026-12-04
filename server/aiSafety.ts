import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { db } from './db.ts';
import type { AuthedRequest } from './auth.ts';

export type AiMode = 'data' | 'design';

export type AllowedTargetTable =
  | 'products'
  | 'collections'
  | 'homepage_sections'
  | 'site_settings'
  | 'pages';

export const ALLOWED_DATA_TABLES: ReadonlySet<AllowedTargetTable> = new Set([
  'products',
  'collections',
  'homepage_sections',
  'site_settings',
  'pages',
]);

// Sensitive or system fields that the AI Chat may NEVER read, modify, or overwrite
export const PROTECTED_FIELDS: ReadonlySet<string> = new Set([
  'id',
  'password',
  'password_hash',
  'reset_token',
  'reset_expires_at',
  'payment_token',
  'idempotency_key',
  'gateway_raw_response',
  'staff_id',
  'permissions',
  'role',
  'is_active',
  'created_at',
]);

// Forbidden operations from Section 9 (Persistence rule: website must never reset)
const FORBIDDEN_PATTERNS: RegExp[] = [
  /\bDROP\s+(TABLE|INDEX|DATABASE|VIEW)\b/i,
  /\bTRUNCATE\b/i,
  /\bALTER\s+TABLE\b/i,
  /\bPRAGMA\b/i,
  /\bATTACH\s+DATABASE\b/i,
  /\bDELETE\s+FROM\b(?![\s\S]*\bWHERE\b)/i,
  /\bUPDATE\s+[a-z0-9_]+\s+SET\b(?![\s\S]*\bWHERE\b)/i,
  /\bseedDatabaseIfEmpty\b/i,
  /\bschema_migrations\b/i,
  /\bstaff_users\b/i,
  /\borders\b/i,
  /\bcustomers\b/i,
];

export interface AiChangeHistoryRow {
  id: number;
  staff_id: number | null;
  staff_email: string;
  staff_name: string;
  mode: AiMode;
  command_text: string;
  action_name: string;
  target_table: string;
  target_id: string;
  action_json: string;
  old_value: string;
  new_value: string;
  summary: string;
  status: 'pending' | 'applied' | 'rolled_back' | 'auto_rolled_back' | 'failed';
  target_hash_before: string;
  error_message: string;
  rolled_back_at: string | null;
  rolled_back_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface IntegrityBaseline {
  productsCount: number;
  variantsCount: number;
  collectionsCount: number;
  ordersCount: number;
  customersCount: number;
  pagesCount: number;
  siteSettingsExists: boolean;
  existingUploadFiles: string[];
}

export interface SafetyApplyParams<TOld = Record<string, unknown>, TNew = Record<string, unknown>> {
  staff: NonNullable<AuthedRequest['staff']>;
  mode: AiMode;
  commandText: string;
  actionName: string;
  targetTable: AllowedTargetTable;
  targetId: string | number;
  actionPayload: Record<string, unknown>;
  summary: string;
  expectedTargetHash?: string;
  captureSnapshot: () => TOld | null;
  applyMutation: (oldSnapshot: TOld | null) => TNew;
  verifyAfterApply?: () => void;
}

export interface SafetyApplyResult<TOld = Record<string, unknown>, TNew = Record<string, unknown>> {
  ok: true;
  historyId: number;
  oldSnapshot: TOld | null;
  newValue: TNew;
}

/**
 * Blocks any reset, reseed, truncate, schema destruction, or un-scoped mutation.
 */
export function assertNoResetOrDestructiveOperation(rawInput: string): void {
  const text = String(rawInput || '');
  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(text)) {
      throw new Error('Blocked by safety guard: destructive, reset, or full-table operations are forbidden.');
    }
  }
}

/**
 * Ensures partial updates only touch allowed fields on a single explicit target.
 */
export function assertPartialUpdateSafe(
  targetTable: string,
  targetId: string | number | null | undefined,
  changes: Record<string, unknown>,
  allowedColumns: ReadonlySet<string>
): void {
  if (!ALLOWED_DATA_TABLES.has(targetTable as AllowedTargetTable)) {
    throw new Error(`Target table "${targetTable}" is not allow-listed for AI edits.`);
  }
  if (targetId === undefined || targetId === null || String(targetId).trim() === '') {
    throw new Error('Explicit single-record target ID is required (bulk/unscoped updates are blocked).');
  }
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
    throw new Error('Partial changes object is required.');
  }
  const keys = Object.keys(changes);
  if (keys.length === 0) {
    throw new Error('At least one changed field is required.');
  }
  for (const key of keys) {
    if (PROTECTED_FIELDS.has(key)) {
      throw new Error(`Field "${key}" is protected and cannot be modified by AI Chat.`);
    }
    if (!allowedColumns.has(key)) {
      throw new Error(`Field "${key}" is not allow-listed for updates on "${targetTable}".`);
    }
  }
}

/**
 * Detects attempts to inspect, reset, or modify passwords or server secrets via chat.
 */
export function isPasswordOrSecretRequest(text: string): boolean {
  const lower = String(text || '').toLowerCase();
  const passwordKeywords = [
    /\bpassword\b/i,
    /\bpasscode\b/i,
    /\bpaasword\b/i,
    /\bpwd\b/i,
    /پاسورڈ/,
    /\badmin\s*login\s*(key|secret|password)\b/i,
    /\b(api[_\s-]*key|session[_\s-]*secret|webhook[_\s-]*secret|integrity[_\s-]*salt|hash[_\s-]*key|gemini_api_key)\b/i,
  ];
  return passwordKeywords.some((rx) => rx.test(lower));
}

export function computeTargetHash(snapshot: unknown): string {
  const canonical = JSON.stringify(snapshot ?? null);
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function listExistingUploadFiles(): string[] {
  const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
  if (!fs.existsSync(uploadsDir)) return [];
  try {
    return fs.readdirSync(uploadsDir).filter((name) => !name.startsWith('.'));
  } catch {
    return [];
  }
}

export function captureIntegrityBaseline(): IntegrityBaseline {
  const count = (sql: string) => Number((db.prepare(sql).get() as { c: number } | undefined)?.c || 0);
  const siteRow = db.prepare('SELECT id FROM site_settings WHERE id = 1').get() as { id: number } | undefined;
  return {
    productsCount: count('SELECT COUNT(*) as c FROM products'),
    variantsCount: count('SELECT COUNT(*) as c FROM product_variants'),
    collectionsCount: count('SELECT COUNT(*) as c FROM collections'),
    ordersCount: count('SELECT COUNT(*) as c FROM orders'),
    customersCount: count('SELECT COUNT(*) as c FROM customers'),
    pagesCount: count('SELECT COUNT(*) as c FROM pages'),
    siteSettingsExists: Boolean(siteRow),
    existingUploadFiles: listExistingUploadFiles(),
  };
}

/**
 * Verifies after an AI action that unrelated tables, settings, and uploaded files remain intact.
 */
export function verifyIntegrityAfterAction(
  baseline: IntegrityBaseline,
  targetTable: AllowedTargetTable,
  actionName: string
): void {
  const after = captureIntegrityBaseline();

  if (!after.siteSettingsExists) {
    throw new Error('Integrity check failed: site_settings row disappeared.');
  }
  if (after.ordersCount !== baseline.ordersCount) {
    throw new Error('Integrity check failed: orders count changed unexpectedly.');
  }
  if (after.customersCount !== baseline.customersCount) {
    throw new Error('Integrity check failed: customers count changed unexpectedly.');
  }
  if (targetTable !== 'products' && after.productsCount !== baseline.productsCount) {
    throw new Error('Integrity check failed: unrelated products count changed.');
  }
  if (targetTable !== 'collections' && after.collectionsCount !== baseline.collectionsCount) {
    throw new Error('Integrity check failed: unrelated collections count changed.');
  }
  if (targetTable === 'collections' && actionName === 'delete_collection') {
    if (after.collectionsCount < baseline.collectionsCount - 1) {
      throw new Error('Integrity check failed: more than one collection was deleted.');
    }
  } else if (targetTable === 'collections' && actionName !== 'create_collection') {
    if (after.collectionsCount !== baseline.collectionsCount) {
      throw new Error('Integrity check failed: collection count changed unexpectedly.');
    }
  }
  if (after.pagesCount !== baseline.pagesCount) {
    throw new Error('Integrity check failed: pages count changed unexpectedly.');
  }

  // Uploaded images/banners in data/uploads must never vanish
  const afterUploadSet = new Set(after.existingUploadFiles);
  for (const fname of baseline.existingUploadFiles) {
    if (!afterUploadSet.has(fname)) {
      throw new Error(`Integrity check failed: uploaded file "${fname}" was removed.`);
    }
  }
}

/**
 * Captures a minimal structured snapshot of an allow-listed target row for preview/concurrency/undo.
 */
export function captureTargetSnapshot(targetTable: AllowedTargetTable, targetId: string | number): Record<string, unknown> | null {
  if (targetTable === 'products') {
    const prod = db.prepare('SELECT id, title, slug, description, status FROM products WHERE id = ?').get(Number(targetId)) as
      | Record<string, unknown>
      | undefined;
    if (!prod) return null;
    const variants = db
      .prepare('SELECT id, sku, price, compare_at_price, stock_quantity FROM product_variants WHERE product_id = ? ORDER BY id ASC')
      .all(Number(targetId));
    const images = db
      .prepare('SELECT id, url, alt_text, position, focal_x, focal_y FROM product_images WHERE product_id = ? ORDER BY position ASC, id ASC')
      .all(Number(targetId));
    return { ...prod, variants, images };
  }

  if (targetTable === 'collections') {
    const col = db.prepare('SELECT * FROM collections WHERE id = ?').get(Number(targetId)) as Record<string, unknown> | undefined;
    if (!col) return null;
    const productIds = db
      .prepare('SELECT product_id, position FROM collection_products WHERE collection_id = ? ORDER BY position ASC')
      .all(Number(targetId));
    return { ...col, product_links: productIds };
  }

  if (targetTable === 'homepage_sections') {
    const sec = db.prepare('SELECT * FROM homepage_sections WHERE id = ?').get(Number(targetId)) as
      | Record<string, unknown>
      | undefined;
    return sec ? { ...sec } : null;
  }

  if (targetTable === 'site_settings') {
    const row = db
      .prepare(
        `SELECT id, store_name, logo_text, primary_color, secondary_color, bg_color,
                announcement_messages, announcement_config, contact_email, contact_phone,
                whatsapp_number, address, popup_enabled, popup_title, popup_subtitle, popup_discount_code
         FROM site_settings WHERE id = 1`
      )
      .get() as Record<string, unknown> | undefined;
    return row ? { ...row } : null;
  }

  if (targetTable === 'pages') {
    const byId = Number.isInteger(Number(targetId)) && Number(targetId) > 0;
    const page = byId
      ? db.prepare('SELECT id, title, slug, content FROM pages WHERE id = ?').get(Number(targetId))
      : db.prepare('SELECT id, title, slug, content FROM pages WHERE slug = ?').get(String(targetId));
    return page ? { ...(page as Record<string, unknown>) } : null;
  }

  return null;
}

/**
 * Executes a validated AI data change inside an atomic transaction with:
 * 1) concurrency check against expectedTargetHash
 * 2) exact old_value snapshot
 * 3) post-apply integrity check (and automatic rollback on failure)
 * 4) permanent ai_change_history record
 */
export function executeWithSafetyRollback<TOld = Record<string, unknown>, TNew = Record<string, unknown>>(
  params: SafetyApplyParams<TOld, TNew>
): SafetyApplyResult<TOld, TNew> {
  assertNoResetOrDestructiveOperation(params.commandText);
  if (!ALLOWED_DATA_TABLES.has(params.targetTable)) {
    throw new Error(`Target table "${params.targetTable}" is not allow-listed.`);
  }

  const baseline = captureIntegrityBaseline();
  const initialSnapshot = params.captureSnapshot();

  if (params.expectedTargetHash) {
    const currentHash = computeTargetHash(initialSnapshot);
    if (currentHash !== params.expectedTargetHash) {
      throw new Error(
        'Target data changed after preview was generated. Nothing was modified — please run your command again for a fresh preview.'
      );
    }
  }

  let newValue!: TNew;
  let historyId = 0;

  try {
    db.transaction(() => {
      newValue = params.applyMutation(initialSnapshot);
      verifyIntegrityAfterAction(baseline, params.targetTable, params.actionName);
      if (params.verifyAfterApply) {
        params.verifyAfterApply();
      }
      const res = db
        .prepare(
          `INSERT INTO ai_change_history
             (staff_id, staff_email, staff_name, mode, command_text, action_name, target_table, target_id,
              action_json, old_value, new_value, summary, status, target_hash_before)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'applied', ?)`
        )
        .run(
          params.staff.id ?? null,
          params.staff.email,
          params.staff.name || '',
          params.mode,
          params.commandText,
          params.actionName,
          params.targetTable,
          String(params.targetId),
          JSON.stringify(params.actionPayload),
          JSON.stringify(initialSnapshot ?? {}),
          JSON.stringify(newValue ?? {}),
          params.summary,
          params.expectedTargetHash || computeTargetHash(initialSnapshot)
        );
      historyId = Number(res.lastInsertRowid);
    })();
  } catch (err: any) {
    // Transaction already rolled back DB changes atomically. Record failed/auto_rolled_back audit entry.
    const msg = err?.message || 'Unknown safety error';
    try {
      db.prepare(
        `INSERT INTO ai_change_history
           (staff_id, staff_email, staff_name, mode, command_text, action_name, target_table, target_id,
            action_json, old_value, new_value, summary, status, target_hash_before, error_message)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, 'auto_rolled_back', ?, ?)`
      ).run(
        params.staff.id ?? null,
        params.staff.email,
        params.staff.name || '',
        params.mode,
        params.commandText,
        params.actionName,
        params.targetTable,
        String(params.targetId),
        JSON.stringify(params.actionPayload),
        JSON.stringify(initialSnapshot ?? {}),
        params.summary,
        params.expectedTargetHash || computeTargetHash(initialSnapshot),
        msg
      );
    } catch {
      // ignore secondary log error
    }
    throw new Error(`Change was automatically rolled back for safety: ${msg}`);
  }

  return {
    ok: true,
    historyId,
    oldSnapshot: initialSnapshot,
    newValue,
  };
}

/**
 * Restores ONLY the fields/rows touched by a single ai_change_history entry.
 * Never resets unrelated site data or other entries.
 */
export function rollbackHistoryEntry(
  historyId: number,
  staff: NonNullable<AuthedRequest['staff']>
): { ok: true; historyId: number; summary: string } {
  const row = db.prepare('SELECT * FROM ai_change_history WHERE id = ?').get(historyId) as AiChangeHistoryRow | undefined;
  if (!row) {
    throw new Error('History entry not found.');
  }
  if (row.status !== 'applied') {
    throw new Error(`Entry #${historyId} cannot be rolled back (current status: ${row.status}).`);
  }
  if (row.mode !== 'data') {
    throw new Error('Design-mode rollback uses Design Mode snapshot restoration.');
  }

  let oldVal: any = {};
  let newVal: any = {};
  try {
    oldVal = JSON.parse(row.old_value || '{}');
    newVal = JSON.parse(row.new_value || '{}');
  } catch {
    throw new Error('Corrupted snapshot data; cannot safely roll back.');
  }

  const baseline = captureIntegrityBaseline();

  db.transaction(() => {
    const tid = Number(row.target_id);

    if (row.action_name === 'update_product') {
      const existing = db.prepare('SELECT id FROM products WHERE id = ?').get(tid);
      if (!existing) throw new Error(`Product #${tid} no longer exists.`);

      const scalarFields = ['title', 'description', 'status'] as const;
      const setClauses: string[] = [];
      const values: unknown[] = [];
      for (const f of scalarFields) {
        if (Object.prototype.hasOwnProperty.call(newVal, f) && Object.prototype.hasOwnProperty.call(oldVal, f)) {
          setClauses.push(`${f} = ?`);
          values.push(oldVal[f]);
        }
      }
      if (setClauses.length > 0) {
        setClauses.push("updated_at = datetime('now')");
        db.prepare(`UPDATE products SET ${setClauses.join(', ')} WHERE id = ?`).run(...values, tid);
      }

      if (Array.isArray(newVal.variants) && Array.isArray(oldVal.variants)) {
        for (const oldV of oldVal.variants) {
          db.prepare(
            "UPDATE product_variants SET price = ?, compare_at_price = ?, stock_quantity = ?, updated_at = datetime('now') WHERE id = ? AND product_id = ?"
          ).run(oldV.price, oldV.compare_at_price ?? null, oldV.stock_quantity, oldV.id, tid);
        }
      }

      if (Array.isArray(newVal.images) && Array.isArray(oldVal.images)) {
        db.prepare('DELETE FROM product_images WHERE product_id = ?').run(tid);
        const ins = db.prepare(
          'INSERT INTO product_images (product_id, url, alt_text, position, focal_x, focal_y) VALUES (?, ?, ?, ?, ?, ?)'
        );
        oldVal.images.forEach((img: any, idx: number) => {
          ins.run(tid, img.url, img.alt_text || '', img.position ?? idx, img.focal_x ?? 50, img.focal_y ?? 0);
        });
      }
    } else if (row.action_name === 'create_collection') {
      const createdId = Number(newVal?.id || row.target_id);
      if (createdId > 0) {
        db.prepare('DELETE FROM collection_products WHERE collection_id = ?').run(createdId);
        db.prepare('DELETE FROM collections WHERE id = ?').run(createdId);
      }
    } else if (row.action_name === 'delete_collection') {
      if (!oldVal || !oldVal.title || !oldVal.slug) {
        throw new Error('Deleted collection snapshot is incomplete.');
      }
      db.prepare(
        `INSERT OR IGNORE INTO collections (id, title, slug, description, image, type, rules, seo_title, seo_description, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        oldVal.id,
        oldVal.title,
        oldVal.slug,
        oldVal.description || '',
        oldVal.image || '',
        oldVal.type || 'manual',
        typeof oldVal.rules === 'string' ? oldVal.rules : JSON.stringify(oldVal.rules || []),
        oldVal.seo_title || oldVal.title,
        oldVal.seo_description || '',
        Number(oldVal.sort_order || 0)
      );
      if (Array.isArray(oldVal.product_links)) {
        const ins = db.prepare('INSERT OR IGNORE INTO collection_products (collection_id, product_id, position) VALUES (?, ?, ?)');
        for (const link of oldVal.product_links) {
          ins.run(oldVal.id, link.product_id, link.position ?? 0);
        }
      }
    } else if (row.action_name === 'update_collection') {
      const colFields = ['title', 'slug', 'description', 'seo_title', 'seo_description', 'sort_order'] as const;
      const setClauses: string[] = [];
      const values: unknown[] = [];
      for (const f of colFields) {
        if (Object.prototype.hasOwnProperty.call(newVal, f) && Object.prototype.hasOwnProperty.call(oldVal, f)) {
          setClauses.push(`${f} = ?`);
          values.push(oldVal[f]);
        }
      }
      if (setClauses.length > 0) {
        setClauses.push("updated_at = datetime('now')");
        db.prepare(`UPDATE collections SET ${setClauses.join(', ')} WHERE id = ?`).run(...values, tid);
      }
    } else if (row.action_name === 'reorder_collection') {
      if (Array.isArray(oldVal.order)) {
        const upd = db.prepare("UPDATE collections SET sort_order = ?, updated_at = datetime('now') WHERE id = ?");
        for (const item of oldVal.order) {
          upd.run(item.sort_order, item.id);
        }
      }
    } else if (row.action_name === 'update_banner') {
      db.prepare("UPDATE homepage_sections SET title = ?, subtitle = ?, content = ?, updated_at = datetime('now') WHERE id = ?").run(
        oldVal.title,
        oldVal.subtitle || '',
        typeof oldVal.content === 'string' ? oldVal.content : JSON.stringify(oldVal.content || {}),
        tid
      );
    } else if (row.action_name === 'update_announcement_bar') {
      const setClauses: string[] = [];
      const values: unknown[] = [];
      if (Object.prototype.hasOwnProperty.call(newVal, 'announcement_messages') && Object.prototype.hasOwnProperty.call(oldVal, 'announcement_messages')) {
        setClauses.push('announcement_messages = ?');
        values.push(
          typeof oldVal.announcement_messages === 'string'
            ? oldVal.announcement_messages
            : JSON.stringify(oldVal.announcement_messages || [])
        );
      }
      if (Object.prototype.hasOwnProperty.call(newVal, 'announcement_config') && Object.prototype.hasOwnProperty.call(oldVal, 'announcement_config')) {
        setClauses.push('announcement_config = ?');
        values.push(
          typeof oldVal.announcement_config === 'string'
            ? oldVal.announcement_config
            : JSON.stringify(oldVal.announcement_config || {})
        );
      }
      if (setClauses.length > 0) {
        setClauses.push("updated_at = datetime('now')");
        db.prepare(`UPDATE site_settings SET ${setClauses.join(', ')} WHERE id = 1`).run(...values);
      }
    } else if (row.action_name === 'update_policy_text') {
      const setClauses: string[] = [];
      const values: unknown[] = [];
      for (const f of ['title', 'content'] as const) {
        if (Object.prototype.hasOwnProperty.call(newVal, f) && Object.prototype.hasOwnProperty.call(oldVal, f)) {
          setClauses.push(`${f} = ?`);
          values.push(oldVal[f]);
        }
      }
      if (setClauses.length > 0) {
        setClauses.push("updated_at = datetime('now')");
        db.prepare(`UPDATE pages SET ${setClauses.join(', ')} WHERE id = ?`).run(...values, Number(oldVal.id || tid));
      }
    } else if (row.action_name === 'update_footer_popup' || row.action_name === 'update_contact_info' || row.action_name === 'update_theme_setting') {
      const allowedSettingsCols = [
        'popup_enabled',
        'popup_title',
        'popup_subtitle',
        'popup_discount_code',
        'contact_email',
        'contact_phone',
        'whatsapp_number',
        'address',
        'primary_color',
        'secondary_color',
        'bg_color',
        'store_name',
        'logo_text',
      ];
      const setClauses: string[] = [];
      const values: unknown[] = [];
      for (const col of allowedSettingsCols) {
        if (Object.prototype.hasOwnProperty.call(newVal, col) && Object.prototype.hasOwnProperty.call(oldVal, col)) {
          setClauses.push(`${col} = ?`);
          values.push(oldVal[col]);
        }
      }
      if (setClauses.length > 0) {
        setClauses.push("updated_at = datetime('now')");
        db.prepare(`UPDATE site_settings SET ${setClauses.join(', ')} WHERE id = 1`).run(...values);
      }
    } else {
      throw new Error(`Unsupported rollback action "${row.action_name}".`);
    }

    db.prepare(
      "UPDATE ai_change_history SET status = 'rolled_back', rolled_back_at = datetime('now'), rolled_back_by = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(staff.email, historyId);

    // Ensure rollback didn't disturb uploads or unrelated tables
    const after = captureIntegrityBaseline();
    const afterUploadSet = new Set(after.existingUploadFiles);
    for (const fname of baseline.existingUploadFiles) {
      if (!afterUploadSet.has(fname)) {
        throw new Error(`Rollback verification failed: upload "${fname}" missing.`);
      }
    }
  })();

  return { ok: true, historyId, summary: row.summary };
}

export function undoLastAiChange(staff: NonNullable<AuthedRequest['staff']>): { ok: true; historyId: number; summary: string } {
  const latest = db
    .prepare("SELECT id FROM ai_change_history WHERE status = 'applied' ORDER BY id DESC LIMIT 1")
    .get() as { id: number } | undefined;
  if (!latest) {
    throw new Error('There is no applied AI change available to undo.');
  }
  return rollbackHistoryEntry(latest.id, staff);
}

export function listAiChangeHistory(limit = 50): AiChangeHistoryRow[] {
  const safeLimit = Math.max(1, Math.min(200, Math.round(limit)));
  return db
    .prepare('SELECT * FROM ai_change_history ORDER BY id DESC LIMIT ?')
    .all(safeLimit) as AiChangeHistoryRow[];
}
