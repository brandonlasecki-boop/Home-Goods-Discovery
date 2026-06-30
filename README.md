# Home Goods Discovery

A polished one-page product discovery app built with Next.js App Router, TypeScript, and Tailwind CSS. It loads the supplied 4,000-item home goods catalog, normalizes messy product fields, and provides client-side search, guided chips, filters, sorting, responsive cards, and useful empty states.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

For production verification:

```bash
npm run lint
npm run build
```

## Search And Relevance

Search runs across title, brand, category, tags, and description. Title matches are weighted highest, category and tags are also strong signals, brand is medium, and description is lower. Exact phrase matches, matching more query terms, and matching all query terms add boosts. Rating and review count are used only as light tie-breakers so popularity does not overwhelm textual relevance.

I considered splitting browsing into area/use and product type, but the catalog only provides one reliable category field. To avoid inventing unsupported structure, I kept category filtering literal and used weighted search across title, category, tags, brand, and description for combined intent.

## Data Cleanup

The app trims and normalizes product text, fixes obvious capitalization issues, coerces string prices/ratings/reviews into numbers, validates rating ranges, and handles missing descriptions. Missing fields are never allowed to break filtering, search, or rendering.

## Imagery

The catalog includes placeholder-style image URLs that do not reliably represent the actual products. To avoid misleading users, product cards use warm editorial visual tiles, with any valid catalog image URL treated only as subtle decorative texture rather than trusted product photography. The UI leans on verified product fields like title, category, tags, brand, price, and rating because the assignment is about discovery and search, not catalog administration.

## Client-Side Tradeoff

For 4,000 products, client-side weighted search is fast, transparent, and appropriate for this task. The tradeoff is that it will not handle typos, synonyms, semantic intent, or analytics as well as a real search index. In production, I would consider Typesense, Meilisearch, Algolia, or Postgres full-text search depending on scale and requirements.

## What I Would Do Next

If this became a production product, I would add typo tolerance and synonym handling, instrument searches and zero-result queries, tune relevance with real behavior, lazy-load deeper result pages, and move search to a dedicated index once catalog size or ranking needs outgrow the browser.

If this became a production catalog, I’d add an internal merchandiser workflow to flag missing or low-confidence images and upload/approve corrected product photography. I did not build that here because the prompt was focused on product discovery, not catalog administration.
