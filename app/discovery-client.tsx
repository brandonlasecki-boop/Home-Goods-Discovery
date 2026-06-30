"use client";

import { useMemo, useState } from "react";

type RawProduct = Record<string, unknown>;

type Product = {
  id: string;
  title: string;
  brand: string;
  category: string;
  tags: string[];
  price: number | null;
  rating: number | null;
  reviews: number | null;
  inStock: boolean;
  releasedAt: number;
  decorativeImage: string | null;
  description: string | null;
  searchText: {
    title: string;
    brand: string;
    category: string;
    tags: string;
    description: string;
  };
};

type PriceRange = "all" | "under-100" | "100-250" | "250-500" | "500-plus";
type SortOption =
  | "relevance"
  | "price-asc"
  | "price-desc"
  | "rating"
  | "reviews"
  | "newest";

type ScoredProduct = Product & {
  score: number;
  matchedFields: string[];
  matchedTermCount: number;
};

const PAGE_SIZE = 60;

const QUICK_CHIPS = [
  {
    label: "Oak",
    descriptor: "natural",
    tint: "bg-[#ead6b7] border-[#c7a874] text-[#3f2f1f]",
    accent: "bg-[#8d6530]",
  },
  {
    label: "Linen",
    descriptor: "soft",
    tint: "bg-[#eef1ef] border-[#c7d0ca] text-[#2f3a37]",
    accent: "bg-[#7f9188]",
  },
  {
    label: "Rattan",
    descriptor: "woven",
    tint: "bg-[#e5cd97] border-[#c8a65b] text-[#3e311c]",
    accent: "bg-[#a67824]",
  },
  {
    label: "Marble",
    descriptor: "stone",
    tint: "bg-[#e3e7e8] border-[#bdc6c9] text-[#30383b]",
    accent: "bg-[#7b878b]",
  },
  {
    label: "Vintage",
    descriptor: "character",
    tint: "bg-[#e4c8bd] border-[#c99d8d] text-[#442f28]",
    accent: "bg-[#9a5f4c]",
  },
  {
    label: "Minimal",
    descriptor: "clean",
    tint: "bg-[#f8f7f3] border-[#b9b3aa] text-[#26221d]",
    accent: "bg-[#2d2924]",
  },
  {
    label: "Under $100",
    descriptor: "value",
    tint: "bg-[#dce8d4] border-[#aec89d] text-[#2d3f27]",
    accent: "bg-[#66844f]",
  },
  {
    label: "Highly rated",
    descriptor: "trusted",
    tint: "bg-[#ead595] border-[#c7a750] text-[#3f3114]",
    accent: "bg-[#a77d1d]",
  },
];

const FIELD_WEIGHTS = {
  title: 14,
  category: 10,
  tags: 10,
  brand: 7,
  description: 3,
} satisfies Record<keyof Product["searchText"], number>;

const titleCase = (value: string) =>
  value
    .toLowerCase()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    .replace(/\bAnd\b/g, "and");

const cleanText = (value: unknown, fallback = "") => {
  if (typeof value !== "string") {
    return fallback;
  }

  const cleaned = value.replace(/\s+/g, " ").trim();

  if (!cleaned) {
    return fallback;
  }

  const letters = cleaned.replace(/[^a-z]/gi, "");
  const isShouty = letters.length > 2 && cleaned === cleaned.toUpperCase();
  const isLower = letters.length > 2 && cleaned === cleaned.toLowerCase();

  return isShouty || isLower ? titleCase(cleaned) : cleaned;
};

const coerceNumber = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value.replace(/[$,\s]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
};

const cleanDecorativeImageUrl = (value: unknown) => {
  if (typeof value !== "string") {
    return null;
  }

  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && url.hostname === "picsum.photos"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
};

const normalizeProducts = (rawProducts: unknown): Product[] => {
  const products = Array.isArray(rawProducts) ? rawProducts : [];

  return products.map((item, index) => {
    const raw = typeof item === "object" && item !== null ? (item as RawProduct) : {};
    const title = cleanText(raw.title, "Untitled piece");
    const brand = cleanText(raw.brand, "Unknown studio");
    const category = cleanText(raw.category, "Home");
    const tags = Array.isArray(raw.tags)
      ? raw.tags
          .map((tag) => cleanText(tag))
          .filter((tag): tag is string => Boolean(tag))
          .slice(0, 8)
      : [];
    const price = coerceNumber(raw.price);
    const rating = coerceNumber(raw.rating);
    const reviews = coerceNumber(raw.reviews);
    const decorativeImage = cleanDecorativeImageUrl(raw.image);
    const description = cleanText(raw.description) || null;
    const releasedTime =
      typeof raw.releasedAt === "string"
        ? new Date(raw.releasedAt).getTime()
        : Number.NaN;

    return {
      id: String(raw.id ?? index),
      title,
      brand,
      category,
      tags,
      price,
      rating:
        rating !== null && rating >= 0 && rating <= 5
          ? Number(rating.toFixed(1))
          : null,
      reviews:
        reviews !== null && reviews >= 0 ? Math.round(reviews) : null,
      inStock: raw.inStock === true,
      releasedAt: Number.isFinite(releasedTime) ? releasedTime : 0,
      decorativeImage,
      description,
      searchText: {
        title: title.toLowerCase(),
        brand: brand.toLowerCase(),
        category: category.toLowerCase(),
        tags: tags.join(" ").toLowerCase(),
        description: (description ?? "").toLowerCase(),
      },
    };
  });
};

const tokenize = (query: string) =>
  query
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.trim())
    .filter(Boolean);

const scoreProduct = (product: Product, query: string): ScoredProduct => {
  const normalizedQuery = query.toLowerCase().trim();
  const terms = tokenize(query);

  if (terms.length === 0) {
    return {
      ...product,
      score:
        (product.rating ?? 0) * 1.5 +
        Math.log10((product.reviews ?? 0) + 1) +
        (product.inStock ? 0.5 : 0) +
        product.releasedAt / 10000000000000,
      matchedFields: [],
      matchedTermCount: 0,
    };
  }

  let score = 0;
  const matched = new Set<string>();
  const matchedTerms = new Set<string>();

  Object.entries(product.searchText).forEach(([field, text]) => {
    const weight = FIELD_WEIGHTS[field as keyof Product["searchText"]];

    if (normalizedQuery.length > 2 && text.includes(normalizedQuery)) {
      score += weight * 2.25;
      matched.add(field);
    }

    terms.forEach((term) => {
      if (text.includes(term)) {
        score += weight;
        matched.add(field);
        matchedTerms.add(term);
      }
    });
  });

  if (matchedTerms.size > 1) {
    score += matchedTerms.size * 4;
  }

  if (matchedTerms.size === terms.length) {
    score += 8;
  }

  score += (product.rating ?? 0) * 0.25 + Math.log10((product.reviews ?? 0) + 1) * 0.2;

  return {
    ...product,
    score,
    matchedFields: Array.from(matched),
    matchedTermCount: matchedTerms.size,
  };
};

const inPriceRange = (price: number | null, range: PriceRange) => {
  if (range === "all") {
    return true;
  }

  if (price === null) {
    return false;
  }

  if (range === "under-100") return price < 100;
  if (range === "100-250") return price >= 100 && price <= 250;
  if (range === "250-500") return price > 250 && price <= 500;
  return price > 500;
};

const matchesQuickFilter = (product: Product, chip: string) => {
  if (chip === "Under $100") {
    return product.price !== null && product.price < 100;
  }

  if (chip === "Highly rated") {
    return (product.rating ?? 0) >= 4.5;
  }

  const term = chip.toLowerCase();
  const searchableText = [
    product.searchText.title,
    product.searchText.brand,
    product.searchText.category,
    product.searchText.tags,
    product.searchText.description,
  ].join(" ");

  return searchableText.includes(term);
};

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const compactNumber = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const CATEGORY_VISUALS: Record<string, string> = {
  Bath: "from-[#e4ecec] via-[#f4f0e9] to-[#cbd7d5]",
  Decor: "from-[#efe0cb] via-[#f6eee5] to-[#d9bbb0]",
  Furniture: "from-[#d8c3a2] via-[#f1e7d8] to-[#c6b39b]",
  Kitchen: "from-[#e6d4b9] via-[#f6efe2] to-[#d7c09a]",
  Lighting: "from-[#f1dda0] via-[#f8efd3] to-[#d5b75f]",
  Office: "from-[#d9dddc] via-[#f2eee7] to-[#b8c0bd]",
  Outdoor: "from-[#d6e1ce] via-[#f1ebdc] to-[#b7c79f]",
  Storage: "from-[#ddd5c7] via-[#f3ead9] to-[#c5b08d]",
  Textiles: "from-[#eee7dd] via-[#f6ede6] to-[#d8c6bd]",
  "Wall Art": "from-[#e2dfd8] via-[#f5eadf] to-[#c8b7a8]",
};

const VISUAL_ACCENTS = [
  "after:absolute after:-right-8 after:top-5 after:h-24 after:w-24 after:rounded-full after:bg-white/40 after:blur-xl",
  "after:absolute after:-left-8 after:bottom-2 after:h-28 after:w-28 after:rounded-full after:bg-amber-100/35 after:blur-2xl",
  "after:absolute after:right-8 after:-bottom-12 after:h-32 after:w-32 after:rounded-full after:bg-stone-900/10 after:blur-2xl",
  "after:absolute after:left-1/2 after:top-4 after:h-20 after:w-20 after:rounded-full after:bg-white/50 after:blur-xl",
];

const getVisualAccent = (product: Product) => {
  const seed = product.id
    .split("")
    .reduce((total, character) => total + character.charCodeAt(0), 0);
  return VISUAL_ACCENTS[seed % VISUAL_ACCENTS.length];
};

export default function DiscoveryClient({
  rawProducts,
}: {
  rawProducts: unknown;
}) {
  const products = useMemo(() => normalizeProducts(rawProducts), [rawProducts]);
  const [query, setQuery] = useState("");
  const [selectedQuickFilters, setSelectedQuickFilters] = useState<string[]>([]);
  const [category, setCategory] = useState("all");
  const [brand, setBrand] = useState("all");
  const [priceRange, setPriceRange] = useState<PriceRange>("all");
  const [minRating, setMinRating] = useState("all");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState<SortOption>("relevance");
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const resultScope = [
    query,
    selectedQuickFilters.join(","),
    category,
    brand,
    priceRange,
    minRating,
    inStockOnly,
    sort,
  ].join("|");
  const [visibleState, setVisibleState] = useState({
    scope: "",
    count: PAGE_SIZE,
  });

  const brands = useMemo(
    () => Array.from(new Set(products.map((product) => product.brand))).sort(),
    [products],
  );

  const categories = useMemo(
    () => Array.from(new Set(products.map((product) => product.category))).sort(),
    [products],
  );

  const categoryCounts = useMemo(() => {
    return products.reduce<Record<string, number>>((counts, product) => {
      counts[product.category] = (counts[product.category] ?? 0) + 1;
      return counts;
    }, {});
  }, [products]);

  const activeFilters =
    Boolean(query.trim()) ||
    selectedQuickFilters.length > 0 ||
    category !== "all" ||
    brand !== "all" ||
    priceRange !== "all" ||
    minRating !== "all" ||
    inStockOnly;

  const results = useMemo(() => {
    const minimumRating = minRating === "all" ? 0 : Number(minRating);
    const queryTerms = tokenize(query);

    return products
      .map((product) => scoreProduct(product, query))
      .filter((product) => {
        const matchesQuery = queryTerms.length
          ? product.matchedTermCount === queryTerms.length
          : true;
        const matchesCategory =
          category === "all" || product.category === category;
        const matchesBrand = brand === "all" || product.brand === brand;
        const matchesPrice = inPriceRange(product.price, priceRange);
        const matchesRating =
          minRating === "all" || (product.rating ?? 0) >= minimumRating;
        const matchesStock = !inStockOnly || product.inStock;
        const matchesQuickFilters = selectedQuickFilters.every((chip) =>
          matchesQuickFilter(product, chip),
        );

        return (
          matchesQuery &&
          matchesQuickFilters &&
          matchesCategory &&
          matchesBrand &&
          matchesPrice &&
          matchesRating &&
          matchesStock
        );
      })
      .sort((a, b) => {
        if (sort === "price-asc") {
          return (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY);
        }
        if (sort === "price-desc") {
          return (b.price ?? 0) - (a.price ?? 0);
        }
        if (sort === "rating") {
          return (b.rating ?? 0) - (a.rating ?? 0) || (b.reviews ?? 0) - (a.reviews ?? 0);
        }
        if (sort === "reviews") {
          return (b.reviews ?? 0) - (a.reviews ?? 0);
        }
        if (sort === "newest") {
          return b.releasedAt - a.releasedAt;
        }

        return b.score - a.score || b.releasedAt - a.releasedAt;
      });
  }, [
    brand,
    category,
    inStockOnly,
    minRating,
    priceRange,
    products,
    query,
    selectedQuickFilters,
    sort,
  ]);

  const activeVisibleCount =
    visibleState.scope === resultScope ? visibleState.count : PAGE_SIZE;
  const visibleResults = results.slice(0, activeVisibleCount);

  const resetFilters = () => {
    setQuery("");
    setSelectedQuickFilters([]);
    setCategory("all");
    setBrand("all");
    setPriceRange("all");
    setMinRating("all");
    setInStockOnly(false);
    setSort("relevance");
  };

  const applyChip = (chip: string) => {
    setSort("relevance");
    setSelectedQuickFilters((current) =>
      current.includes(chip)
        ? current.filter((value) => value !== chip)
        : [...current, chip],
    );
  };
  return (
    <main className="min-h-screen bg-[#f8f1e6] bg-[radial-gradient(circle_at_top_left,rgba(219,185,128,0.18),transparent_34%),linear-gradient(180deg,#fbf6ed_0%,#f8f1e6_38%,#f5eddf_100%)] text-stone-950">
      <header className="border-b border-stone-200/80 bg-[#fffaf2]/90 backdrop-blur">
        <div className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6 lg:px-10">
          <h1 className="text-2xl font-semibold tracking-[-0.035em] text-stone-950 sm:text-3xl">
            Home Goods Discovery
          </h1>
          <p className="mt-1 text-sm leading-6 text-stone-600">
            {products.length.toLocaleString()} products · weighted search across
            title, category, tags, brand, and description
          </p>
        </div>
      </header>

      <section className="border-b border-stone-200/80 bg-[#fbf4e9]/70">
        <div className="mx-auto max-w-[1600px] px-4 py-3 sm:px-6 lg:px-10">
          <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-xs font-semibold text-stone-600">
              Popular discovery paths
            </p>
            <p className="text-xs text-stone-500">
              Quick ways into the catalog
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_CHIPS.map((chip) => {
              const isActive = selectedQuickFilters.includes(chip.label);

              return (
                <button
                  key={chip.label}
                  onClick={() => applyChip(chip.label)}
                  aria-pressed={isActive}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_1px_2px_rgba(41,37,36,0.08)] transition hover:-translate-y-0.5 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_4px_10px_rgba(41,37,36,0.10)] ${
                    isActive
                      ? "border-stone-900 bg-stone-900 text-white"
                      : `${chip.tint} hover:brightness-[0.98]`
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isActive ? "bg-white/75" : chip.accent
                    }`}
                    aria-hidden="true"
                  />
                  <span>{chip.label}</span>
                  <span
                    className={isActive ? "text-stone-300" : "text-stone-400"}
                  >
                    / {chip.descriptor}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border-b border-stone-200/80 bg-[#f8f1e6]/90 shadow-sm shadow-stone-900/5 backdrop-blur lg:sticky lg:top-0 lg:z-20">
        <div className="mx-auto max-w-[1600px] px-4 py-2 sm:px-6 lg:px-10 lg:py-2.5">
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-stone-200/70 bg-[#fffaf3]/75 p-2 shadow-[0_8px_24px_rgba(41,37,36,0.06)] ring-1 ring-white/60 lg:grid-cols-[minmax(360px,1fr)_220px_190px_auto_auto] lg:items-end">
            <label className="col-span-2 block lg:col-span-1">
              <span className="sr-only">Search products</span>
              <input
                id="product-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search linen storage, oak dining, minimal lighting..."
                className="h-11 w-full rounded-xl border border-stone-200 bg-white/95 px-3 text-sm shadow-sm outline-none transition placeholder:text-stone-400 focus:border-stone-500 focus:shadow-md"
              />
            </label>
            <Select
              label="Category"
              value={category}
              onChange={setCategory}
              options={[
                {
                  label: `All categories (${products.length.toLocaleString()})`,
                  value: "all",
                },
                ...categories.map((value) => ({
                  label: `${value} (${(
                    categoryCounts[value] ?? 0
                  ).toLocaleString()})`,
                  value,
                })),
              ]}
            />
            <Select
              label="Sort"
              value={sort}
              onChange={(value) => setSort(value as SortOption)}
              options={[
                { label: "Relevance", value: "relevance" },
                { label: "Price low-high", value: "price-asc" },
                { label: "Price high-low", value: "price-desc" },
                { label: "Highest rated", value: "rating" },
                { label: "Most reviewed", value: "reviews" },
                { label: "Newest", value: "newest" },
              ]}
            />
            <label className="flex h-11 items-center gap-2 rounded-xl border border-stone-200 bg-white/95 px-3 text-sm font-medium text-stone-700 shadow-sm">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(event) => setInStockOnly(event.target.checked)}
                className="h-4 w-4 accent-stone-900"
              />
              In stock only
            </label>
            <button
              type="button"
              onClick={() => setMoreFiltersOpen((open) => !open)}
              className="h-11 rounded-xl border border-stone-200 bg-white px-3 text-sm font-semibold text-stone-700 shadow-sm transition hover:border-stone-400"
            >
              More filters
            </button>
          </div>
          {moreFiltersOpen ? (
            <div className="mt-2 grid gap-2 rounded-2xl border border-stone-200 bg-white/80 p-2 shadow-sm sm:grid-cols-3">
              <Select
                label="Brand"
                value={brand}
                onChange={setBrand}
                options={[
                  { label: "All brands", value: "all" },
                  ...brands.map((value) => ({ label: value, value })),
                ]}
              />
              <Select
                label="Price"
                value={priceRange}
                onChange={(value) => setPriceRange(value as PriceRange)}
                options={[
                  { label: "Any price", value: "all" },
                  { label: "Under $100", value: "under-100" },
                  { label: "$100-$250", value: "100-250" },
                  { label: "$250-$500", value: "250-500" },
                  { label: "$500+", value: "500-plus" },
                ]}
              />
              <Select
                label="Rating"
                value={minRating}
                onChange={setMinRating}
                options={[
                  { label: "Any rating", value: "all" },
                  { label: "4.0+", value: "4" },
                  { label: "4.5+", value: "4.5" },
                ]}
              />
            </div>
          ) : null}
        </div>
      </section>

      <section className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6 lg:px-10">
        <div className="flex flex-col gap-3 border-b border-stone-200/80 pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-stone-500">
              {activeFilters ? "Active discovery" : "Browse the catalog"}
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-stone-950">
              {results.length.toLocaleString()} matching pieces
            </h2>
            {results.length > 0 ? (
              <p className="mt-1 text-sm text-stone-500">
                Showing {visibleResults.length.toLocaleString()} of{" "}
                {results.length.toLocaleString()}
              </p>
            ) : null}
            {query.trim() ? (
              <p className="mt-1 text-sm text-stone-500">
                Ranked by title, category, tags, brand, and description matches.
              </p>
            ) : null}
            {category !== "all" ? (
              <p className="mt-1 text-sm font-medium text-stone-600">
                Category: {category}
              </p>
            ) : null}
            {selectedQuickFilters.length > 0 ? (
              <p className="mt-1 text-sm font-medium text-stone-600">
                Quick filters: {selectedQuickFilters.join(" + ")}
              </p>
            ) : null}
          </div>
          {activeFilters ? (
            <button
              onClick={resetFilters}
              className="rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 shadow-sm transition hover:border-stone-500"
            >
              Clear search and filters
            </button>
          ) : null}
        </div>

        {visibleResults.length > 0 ? (
          <>
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibleResults.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  showMatchReason={Boolean(query.trim())}
                  showBestMatch={Boolean(query.trim()) && index < 3}
                />
              ))}
            </div>
            {visibleResults.length < results.length ? (
              <div className="mt-8 flex justify-center">
                <button
                  onClick={() =>
                    setVisibleState({
                      scope: resultScope,
                      count: activeVisibleCount + PAGE_SIZE,
                    })
                  }
                  className="rounded-full border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-800 shadow-sm transition hover:-translate-y-0.5 hover:border-stone-500"
                >
                  Show more pieces
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <EmptyState onSuggestion={setQuery} />
        )}
      </section>
    </main>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { label: string; value: string }[];
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-500">
        {label}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full rounded-xl border border-stone-200 bg-white/95 px-3 text-sm font-medium text-stone-800 shadow-sm outline-none transition focus:border-stone-500"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function ProductCard({
  product,
  showMatchReason,
  showBestMatch,
}: {
  product: ScoredProduct;
  showMatchReason: boolean;
  showBestMatch: boolean;
}) {
  const visualTags = product.tags.slice(0, 2);
  const visualGradient =
    CATEGORY_VISUALS[product.category] ??
    "from-stone-100 via-neutral-100 to-amber-100";
  const visualAccent = getVisualAccent(product);

  return (
    <article className="group overflow-hidden rounded-[1.35rem] border border-stone-200/80 bg-[#fffdf8] shadow-[0_1px_2px_rgba(41,37,36,0.06),0_10px_24px_rgba(41,37,36,0.045)] ring-1 ring-white/70 transition hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-[0_2px_4px_rgba(41,37,36,0.08),0_18px_36px_rgba(41,37,36,0.10)]">
      <div
        className={`relative h-32 overflow-hidden bg-gradient-to-br ${visualGradient} ${visualAccent}`}
      >
        {product.decorativeImage ? (
          // The source imagery is decorative only; product identity comes from verified fields.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.decorativeImage}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full scale-110 object-cover opacity-[0.10] blur-md saturate-75 transition duration-500 group-hover:scale-[1.15]"
            loading="lazy"
          />
        ) : null}
        <div className="absolute -left-12 -top-16 h-36 w-36 rounded-full bg-white/60 blur-2xl" />
        <div className="absolute -bottom-16 right-0 h-40 w-40 rounded-full bg-stone-900/[0.08] blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.68),transparent_46%),radial-gradient(circle_at_78%_22%,rgba(255,255,255,0.74),transparent_23%)]" />

        <div className="relative flex h-full flex-col justify-between p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {showBestMatch ? (
                <span className="rounded-full border border-stone-900/10 bg-stone-950 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
                  Best match
                </span>
              ) : null}
              <span className="rounded-full border border-white/70 bg-white/75 px-2.5 py-1 text-[11px] font-semibold text-stone-600 shadow-sm backdrop-blur">
                {product.category}
              </span>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm ${
                product.inStock
                  ? "bg-emerald-950 text-emerald-50"
                  : "bg-stone-900/75 text-white"
              }`}
            >
              {product.inStock ? "In stock" : "Out of stock"}
            </span>
          </div>

          <div>
            <div className="flex flex-wrap gap-1.5">
              {visualTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/70 bg-white/75 px-2.5 py-1 text-[11px] font-semibold text-stone-700 shadow-sm backdrop-blur"
                >
                  {tag}
                </span>
              ))}
            </div>
            {visualTags.length === 0 ? (
              <div className="flex flex-wrap gap-1.5">
                <span className="rounded-full border border-white/70 bg-white/75 px-2.5 py-1 text-[11px] font-semibold text-stone-700 shadow-sm backdrop-blur">
                  Curated home
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="p-4">
          <h3 className="line-clamp-2 min-h-[2.55rem] text-[1.05rem] font-semibold leading-snug tracking-[-0.015em] text-stone-950">
          {product.title}
        </h3>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="min-w-0 text-sm font-medium text-stone-500">
            {product.brand} / {product.category}
          </p>
          <p className="text-lg font-semibold tracking-[-0.02em] text-stone-950">
            {product.price === null ? "Price TBD" : currency.format(product.price)}
          </p>
        </div>

        <div className="mt-2.5 flex items-center gap-2 text-sm text-stone-600">
          <span className="font-semibold text-stone-950">
            {product.rating === null ? "No rating" : `${product.rating.toFixed(1)} stars`}
          </span>
          <span className="text-stone-300">/</span>
          <span>
            {product.reviews === null
              ? "No reviews yet"
              : `${compactNumber.format(product.reviews)} reviews`}
          </span>
        </div>

        {product.description ? (
          <p className="mt-2 line-clamp-2 text-sm leading-5 text-stone-600">
            {product.description}
          </p>
        ) : (
          <p className="mt-2 text-sm leading-5 text-stone-400">
            No description provided yet.
          </p>
        )}

        {product.tags.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {product.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-stone-200/70 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-stone-600"
              >
                {tag}
              </span>
            ))}
          </div>
        ) : null}

        {showMatchReason && product.matchedFields.length > 0 ? (
          <p className="mt-3 inline-flex rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-stone-500">
            Matched on: {product.matchedFields.join(" + ")}
          </p>
        ) : null}
      </div>
    </article>
  );
}

function EmptyState({ onSuggestion }: { onSuggestion: (query: string) => void }) {
  const suggestions = ["storage", "lighting", "linen", "wood", "kitchen"];

  return (
    <div className="mt-8 rounded-[2rem] border border-dashed border-stone-300 bg-white/75 p-8 text-center">
      <p className="text-sm font-semibold uppercase tracking-[0.22em] text-stone-500">
        No matches found
      </p>
      <h2 className="mt-3 text-2xl font-semibold text-stone-950">
        Try a broader room, material, or category.
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-stone-600">
        This search favors exact product language, so broader terms often work
        better than highly specific phrases.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            onClick={() => onSuggestion(suggestion)}
            className="rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 transition hover:border-stone-500"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}
