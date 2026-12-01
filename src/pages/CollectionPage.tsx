import React, { useEffect, useState } from 'react';
import { Filter, SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../utils/api';
import { formatMoney } from '../utils/format';
import { Button, Drawer, ProductCard, ProductImage, Skeleton } from '../components/ui/DesignSystem';
import type { Collection, Product } from '../types/store';

export function CollectionPage({ slug, isSearch = false }: { slug: string; isSearch?: boolean }) {
  const { navigate, routePath, currency } = useStore();
  const [loading, setLoading] = useState(true);
  const [collection, setCollection] = useState<Collection | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [facets, setFacets] = useState<{
    sizes: Record<string, number>;
    colors: Record<string, number>;
    vendors: Record<string, number>;
    tags: Record<string, number>;
    priceRange: { min: number; max: number };
  }>({ sizes: {}, colors: {}, vendors: {}, tags: {}, priceRange: { min: 0, max: 20000 } });

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const searchParams = new URLSearchParams(routePath.includes('?') ? routePath.split('?')[1] : '');
  const q = searchParams.get('q') || '';
  const size = searchParams.get('size') || '';
  const color = searchParams.get('color') || '';
  const brand = searchParams.get('brand') || '';
  const tag = searchParams.get('tag') || '';
  const inStock = searchParams.get('in_stock') === 'true';
  const priceMax = searchParams.get('price_max') || '';
  const rating = searchParams.get('rating') || '';
  const sort = searchParams.get('sort') || 'featured';
  const page = Number(searchParams.get('page') || 1);

  const updateParam = (key: string, val: string) => {
    const next = new URLSearchParams(routePath.includes('?') ? routePath.split('?')[1] : '');
    if (!val) next.delete(key);
    else next.set(key, val);
    if (key !== 'page') next.delete('page');
    const base = isSearch ? '/search' : `/collections/${slug}`;
    const qs = next.toString();
    navigate(qs ? `${base}?${qs}` : base);
  };

  const clearFilters = () => {
    navigate(isSearch && q ? `/search?q=${encodeURIComponent(q)}` : `/collections/${slug}`);
  };

  useEffect(() => {
    setLoading(true);
    if (isSearch) {
      apiFetch<{ products: Product[] }>(`/api/search?q=${encodeURIComponent(q)}`)
        .then((res) => {
          let list = res.products || [];
          if (size) list = list.filter((p) => p.variants.some((v) => v.option1 === size));
          if (color) list = list.filter((p) => p.variants.some((v) => v.option2 === color));
          if (inStock) list = list.filter((p) => p.variants.some((v) => v.stock_quantity > 0));
          if (priceMax) list = list.filter((p) => (p.variants[0]?.price || 0) <= Number(priceMax));
          if (sort === 'price_asc') list.sort((a, b) => (a.variants[0]?.price || 0) - (b.variants[0]?.price || 0));
          if (sort === 'price_desc') list.sort((a, b) => (b.variants[0]?.price || 0) - (a.variants[0]?.price || 0));
          setCollection({
            id: 0,
            title: q ? `Search Results for "${q}"` : 'Search Catalog',
            slug: 'search',
            description: 'Filter and explore matching atelier garments and footwear.',
            image: '',
            type: 'automatic',
            rules: [],
            sort_order: 0,
          });
          setProducts(list);
          setTotalCount(list.length);
          setTotalPages(1);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
      return;
    }

    const qs = routePath.includes('?') ? routePath.split('?')[1] : '';
    apiFetch<any>(`/api/collections/${slug}${qs ? `?${qs}` : ''}`)
      .then((res) => {
        setCollection(res.collection);
        setProducts(res.products);
        setTotalCount(res.totalCount);
        setTotalPages(res.totalPages);
        setFacets(res.facets);
      })
      .catch(() => setCollection(null))
      .finally(() => setLoading(false));
  }, [slug, routePath, isSearch, q, size, color, inStock, priceMax, sort]);

  const FilterPanel = () => (
    <div className="space-y-6 text-sm">
      <div className="flex items-center justify-between border-b border-[#E4E1DA] pb-3">
        <span className="font-semibold text-[#18181B] flex items-center gap-2">
          <Filter className="h-4 w-4" />
          Filters
        </span>
        {(size || color || brand || tag || inStock || priceMax || rating) && (
          <button type="button" onClick={clearFilters} className="text-xs text-[#14452F] hover:underline cursor-pointer">
            Reset All
          </button>
        )}
      </div>

      {/* Availability */}
      <label className="flex items-center gap-2.5 cursor-pointer">
        <input
          type="checkbox"
          checked={inStock}
          onChange={(e) => updateParam('in_stock', e.target.checked ? 'true' : '')}
          className="h-4 w-4 accent-[#14452F]"
        />
        <span className="text-sm text-[#3F3F46]">In Stock Only</span>
      </label>

      {/* Price Ceiling Slider */}
      <div className="space-y-2">
        <div className="flex justify-between text-xs font-medium text-[#3F3F46]">
          <span>Max Price</span>
          <span className="tabular-nums">{priceMax ? formatMoney(Number(priceMax), currency) : 'Any'}</span>
        </div>
        <input
          type="range"
          min={3000}
          max={Math.max(20000, facets.priceRange.max)}
          step={500}
          value={priceMax || Math.max(20000, facets.priceRange.max)}
          onChange={(e) => updateParam('price_max', e.target.value)}
          className="w-full accent-[#14452F]"
        />
      </div>

      {/* Size Filter */}
      {Object.keys(facets.sizes).length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#71717A]">Size</p>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(facets.sizes).map(([s, cnt]) => (
              <button
                key={s}
                type="button"
                onClick={() => updateParam('size', size === s ? '' : s)}
                className={`px-2.5 py-1 text-xs rounded border cursor-pointer tabular-nums ${
                  size === s ? 'border-[#18181B] bg-[#18181B] text-white' : 'border-[#D6D2C9] bg-white text-[#3F3F46]'
                }`}
              >
                {s} ({cnt})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Color Swatches */}
      {Object.keys(facets.colors).length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#71717A]">Color</p>
          <div className="space-y-1.5">
            {Object.entries(facets.colors).map(([c, cnt]) => (
              <button
                key={c}
                type="button"
                onClick={() => updateParam('color', color === c ? '' : c)}
                className={`flex w-full items-center justify-between px-2.5 py-1.5 text-xs rounded border cursor-pointer ${
                  color === c ? 'border-[#14452F] bg-[#14452F]/5 font-medium text-[#14452F]' : 'border-transparent hover:bg-[#F2F0EB] text-[#3F3F46]'
                }`}
              >
                <span>{c}</span>
                <span className="tabular-nums text-[#71717A]">({cnt})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Brand */}
      {Object.keys(facets.vendors).length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#71717A]">Brand</p>
          <div className="space-y-1">
            {Object.entries(facets.vendors).map(([v, cnt]) => (
              <button
                key={v}
                type="button"
                onClick={() => updateParam('brand', brand === v ? '' : v)}
                className={`flex w-full items-center justify-between px-2 py-1 text-xs rounded cursor-pointer ${
                  brand === v ? 'bg-[#18181B] text-white' : 'text-[#3F3F46] hover:bg-[#F2F0EB]'
                }`}
              >
                <span>{v}</span>
                <span className="tabular-nums opacity-75">({cnt})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Rating */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#71717A]">Minimum Rating</p>
        <div className="flex gap-1.5">
          {['4', '3'].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => updateParam('rating', rating === r ? '' : r)}
              className={`px-2.5 py-1 text-xs rounded border cursor-pointer ${
                rating === r ? 'border-[#18181B] bg-[#18181B] text-white' : 'border-[#D6D2C9] bg-white'
              }`}
            >
              {r}★ & up
            </button>
          ))}
        </div>
      </div>

      {/* Tags */}
      {Object.keys(facets.tags).length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#71717A]">Tags</p>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(facets.tags).map(([tg]) => (
              <button
                key={tg}
                type="button"
                onClick={() => updateParam('tag', tag === tg ? '' : tg)}
                className={`px-2.5 py-1 text-xs rounded border cursor-pointer ${
                  tag === tg ? 'border-[#14452F] bg-[#14452F] text-white' : 'border-[#D6D2C9] bg-white text-[#52525B]'
                }`}
              >
                {tg}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Collection Banner */}
      {collection && (
        <div className="rounded-lg border border-[#E4E1DA] bg-[#F2F0EB] overflow-hidden grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-8 p-6 sm:p-10 flex flex-col justify-center space-y-2">
            <p className="text-xs uppercase tracking-[0.14em] text-[#71717A]">
              {collection.type === 'automatic' ? 'Curated Edit' : 'Atelier Collection'}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#18181B]">{collection.title}</h1>
            <p className="text-sm text-[#52525B] max-w-2xl leading-relaxed">{collection.description}</p>
          </div>
          {collection.image && (
            <div className="md:col-span-4 aspect-[4/3] md:aspect-auto">
              <ProductImage src={collection.image} alt={collection.title} className="h-full w-full" />
            </div>
          )}
        </div>
      )}

      {/* Toolbar: Count, Mobile Filter Button & Sorting */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E1DA] pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="lg:hidden inline-flex items-center gap-2 rounded-md border border-[#D6D2C9] bg-white px-3.5 py-2 text-xs font-medium cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filters</span>
          </button>
          <span className="text-xs text-[#52525B] tabular-nums">{totalCount} pieces</span>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="sort-select" className="text-xs text-[#71717A]">
            Sort by:
          </label>
          <select
            id="sort-select"
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            className="rounded-md border border-[#D6D2C9] bg-white px-3 py-1.5 text-xs font-medium text-[#18181B] focus:border-[#14452F] focus:outline-none"
          >
            <option value="featured">Featured</option>
            <option value="best_selling">Best Selling</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="newest">Newest</option>
            <option value="az">Alphabetical, A-Z</option>
          </select>
        </div>
      </div>

      {/* Main Content Split: Sidebar + Product Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="hidden lg:block lg:col-span-3">
          <FilterPanel />
        </aside>

        <div className="lg:col-span-9 space-y-8">
          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Skeleton key={i} className="aspect-[3/4] w-full" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-lg border border-[#E4E1DA] bg-white p-12 text-center space-y-3">
              {size || color || brand || tag || inStock || priceMax || rating || q ? (
                <>
                  <p className="font-display text-xl font-semibold text-[#18181B]">No pieces match those filters</p>
                  <p className="text-sm text-[#52525B]">Try adjusting your price range, size, or clearing active filters.</p>
                  <Button variant="outline" onClick={clearFilters}>
                    Clear Filters
                  </Button>
                </>
              ) : (
                <>
                  <p className="font-display text-xl font-semibold text-[#18181B]">Collection Coming Soon</p>
                  <p className="text-sm text-[#52525B]">New pieces are currently being added to this collection.</p>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-5 sm:gap-7">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                <button
                  key={pNum}
                  type="button"
                  onClick={() => updateParam('page', String(pNum))}
                  className={`h-9 min-w-[36px] px-3 rounded border text-xs font-medium tabular-nums cursor-pointer ${
                    page === pNum ? 'border-[#18181B] bg-[#18181B] text-white' : 'border-[#D6D2C9] bg-white text-[#18181B]'
                  }`}
                >
                  {pNum}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filters Drawer */}
      <Drawer open={mobileFilterOpen} onClose={() => setMobileFilterOpen(false)} title="Filter Collection" side="left">
        <div className="p-6">
          <FilterPanel />
          <div className="mt-6 pt-4 border-t border-[#E4E1DA]">
            <Button className="w-full" onClick={() => setMobileFilterOpen(false)}>
              Show {totalCount} Pieces
            </Button>
          </div>
        </div>
      </Drawer>
    </div>
  );
}
