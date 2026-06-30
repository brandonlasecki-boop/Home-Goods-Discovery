import DiscoveryClient from "./discovery-client";

const CATALOG_URL =
  "https://media.downshift.app/hiring/founding-engineer/items.json";

export default async function Home() {
  const response = await fetch(CATALOG_URL, {
    next: { revalidate: 60 * 60 },
  });

  if (!response.ok) {
    throw new Error("Unable to load product catalog.");
  }

  const products: unknown = await response.json();

  return <DiscoveryClient rawProducts={products} />;
}
