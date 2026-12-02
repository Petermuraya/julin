import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PropertyCard from "@/components/property/PropertyCard";
import { Seo } from "@/components/Seo";
import { backend } from "@/lib/backend";
import type { Property } from "@/types/property";

const categories: Record<string, { label: string; title: string; description: string; matches: string[] }> = {
  land: { label: "Land", title: "Land and Plots in Kenya", description: "Browse current land and plot listings for sale or rent in Kenya from Numero Ventures Ltd.", matches: ["land", "plot"] },
  apartments: { label: "Apartments", title: "Apartments in Kenya", description: "Explore current apartments for sale or rent in Kenya. Confirm availability and listing details with Numero Ventures Ltd.", matches: ["apartment"] },
  houses: { label: "Houses", title: "Houses in Kenya", description: "Explore current houses for sale or rent in Kenya. Confirm availability and property details with Numero Ventures Ltd.", matches: ["house"] },
  commercial: { label: "Commercial property", title: "Commercial Property in Kenya", description: "Browse current commercial property listings in Kenya from Numero Ventures Ltd.", matches: ["commercial"] },
};

export default function PropertyCategoryPage({ locationPage = false }: { locationPage?: boolean }) {
  const { category = "", location = "" } = useParams();
  const [all, setAll] = useState<Property[]>([]);
  const [loaded, setLoaded] = useState(false);
  const categoryInfo = categories[category];
  const locationTitle = location.replace(/-/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());

  useEffect(() => {
    backend.from("properties").select("*").eq("status", "available").order("created_at", { ascending: false })
      .then(({ data }) => setAll(((data || []) as Property[]).filter((item) => !item.is_demo)))
      .finally(() => setLoaded(true));
  }, []);

  const items = useMemo(() => all.filter((property) => locationPage
    ? `${property.location} ${property.county || ""}`.toLowerCase().includes(locationTitle.toLowerCase())
    : categoryInfo?.matches.includes(property.property_type)), [all, categoryInfo, locationPage, locationTitle]);
  const title = locationPage ? `Property in ${locationTitle}, Kenya` : categoryInfo?.title || "Property listings";
  const listingPurposes = new Set(items.map((item) => item.listing_purpose).filter(Boolean));
  const purposeLabel = listingPurposes.size === 1 ? (listingPurposes.has("rent") ? " for Rent" : " for Sale") : listingPurposes.size > 1 ? " for Sale and Rent" : "";
  const pageTitle = `${title.replace(/ in Kenya$/, "")}${purposeLabel}${title.endsWith(", Kenya") ? title.slice(title.lastIndexOf(",")) : " in Kenya"}`;
  const description = locationPage
    ? `Browse current listings${purposeLabel.toLowerCase()} in ${locationTitle}, Kenya. Review availability and confirm details with Numero Ventures Ltd.`
    : categoryInfo ? `${categoryInfo.description} Current collection: ${items.length} listing${items.length === 1 ? "" : "s"}.` : "Browse current property listings from Numero Ventures Ltd.";
  const indexable = loaded && items.length > 0;
  const path = locationPage ? `/locations/${location}` : `/properties/${category}`;
  return <>
    <Seo title={`${pageTitle} | Numero Ventures Ltd.`} description={description} path={path} noindex={!indexable} structuredData={indexable ? { "@context": "https://schema.org", "@type": "CollectionPage", name: pageTitle, description, url: `https://numeroventureltd.co.ke${path}` } : undefined} />
    <Navbar />
    <main className="min-h-screen bg-[#f6f8fc] px-4 pb-20 pt-28">
      <div className="container mx-auto max-w-7xl"><p className="mb-3 text-sm font-semibold uppercase tracking-widest text-primary">Numero Ventures Ltd. listings</p><h1 className="mb-4 text-4xl font-bold">{pageTitle}</h1><p className="mb-10 max-w-3xl text-muted-foreground">{description}</p>
        {!loaded ? <p role="status">Loading current listings…</p> : items.length ? <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">{items.map((property) => <PropertyCard key={property.id} property={property} />)}</div> : <p className="rounded-xl border bg-white p-6 text-muted-foreground">There are no current listings in this collection. Contact Numero Ventures Ltd. to ask about upcoming inventory.</p>}
      </div>
    </main>
    <Footer />
  </>;
}
