import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import useInView from "@/hooks/use-in-view";
import { Seo } from "@/components/Seo";
import { backend } from "@/lib/backend";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { PropertySearchBar } from "@/components/property/PropertySearchBar";
import { PropertyGrid } from "@/components/property/PropertyGrid";
import type { Property } from '@/types/property';

const PropertiesPage = () => {
  const [searchParams] = useSearchParams();
  const hasSearchFilters = ["q", "type", "minPrice", "maxPrice", "purpose", "sort"].some((key) => Boolean(searchParams.get(key)?.trim()));
  const header = useInView<HTMLDivElement>();
  const [query, setQuery] = useState(() => searchParams.get("q") || "");
  const [type, setType] = useState<string | undefined>(() => searchParams.get("type") || undefined);
  const [minPrice, setMinPrice] = useState(() => searchParams.get("minPrice") || "");
  const [maxPrice, setMaxPrice] = useState(() => searchParams.get("maxPrice") || "");
  const [purpose, setPurpose] = useState(() => searchParams.get("purpose") || "");
  const [sortBy, setSortBy] = useState("newest");
  const [properties, setProperties] = useState<Property[]>([]);
  const [allProperties, setAllProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [priceRange, setPriceRange] = useState<[number, number]>([0, 100000000]); // 0 to 100M KES

  const fetchProperties = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      // Use Hono API client directly for reliable fetching
      const { data, error } = await backend
        .from('properties')
        .select('*')
        .eq('status', 'available')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const fetched = (data || []) as Property[];
      setAllProperties(fetched);
      applyFilters(fetched);
    } catch (err: unknown) {
      console.error("Error fetching properties:", err);
      const message = err instanceof Error ? err.message : String(err);
      setErrorMsg(message || "Failed to load properties");
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = (data: Property[]) => {
    let rows = data;

    // Apply filters
    rows = rows.filter((p) => {
      if (type === "land" && !["land", "plot"].includes(p.property_type)) return false;
      if (type && type !== "land" && p.property_type !== type) return false;
      if (purpose && p.listing_purpose !== purpose) return false;
      if (minPrice && Number(p.price) < Number(minPrice)) return false;
      if (maxPrice && Number(p.price) > Number(maxPrice)) return false;
      if (query) {
        const searchLower = query.toLowerCase();
        const matchesLocation = p.location?.toLowerCase().includes(searchLower);
        const matchesTitle = p.title?.toLowerCase().includes(searchLower);
        const matchesCounty = p.county?.toLowerCase().includes(searchLower);
        if (!matchesLocation && !matchesTitle && !matchesCounty) return false;
      }
      return true;
    });

    // Apply sorting
    rows.sort((a, b) => {
      switch (sortBy) {
        case "newest":
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        case "oldest":
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        case "price-low":
          return Number(a.price) - Number(b.price);
        case "price-high":
          return Number(b.price) - Number(a.price);
        default:
          return 0;
      }
    });

    setProperties(rows);
  };

  useEffect(() => {
    fetchProperties();

    // Set up real-time subscription for properties
    const channel = backend
      .channel("properties-page-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "properties",
        },
        (payload: unknown) => {
          console.log("Real-time update:", payload);
          fetchProperties();
        }
      )
      .subscribe();

    return () => {
      backend.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-apply filters when filter values change
  useEffect(() => {
    applyFilters(allProperties);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, type, minPrice, maxPrice, purpose, sortBy]);

  const handleSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    applyFilters(allProperties);
  };

  const clearFilters = () => {
    setQuery("");
    setType(undefined);
    setMinPrice("");
    setMaxPrice("");
    setPurpose("");
    setSortBy("newest");
    setPriceRange([0, 100000000]);
  };

  const getActiveFiltersCount = () => {
    let count = 0;
    if (query) count++;
    if (type) count++;
    if (purpose) count++;
    if (minPrice) count++;
    if (maxPrice) count++;
    if (sortBy !== "newest") count++;
    return count;
  };

  return (
    <>
      <Seo title="Property Listings for Sale and Rent in Kenya | Numero Ventures Ltd." description="Browse houses, apartments, land, plots and commercial property listings for sale or rent in Kenya. Explore current listings and enquire about availability." path="/properties" noindex={hasSearchFilters} />
      <div className="min-h-screen bg-[#f6f8fc]">
        <Navbar />

        <main className="relative overflow-hidden pb-20 pt-24">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[470px] bg-[radial-gradient(ellipse_at_top_left,_rgba(226,29,54,0.08),_transparent_35%),radial-gradient(ellipse_at_top_right,_rgba(75,116,211,0.12),_transparent_48%),linear-gradient(180deg,_#fff_0%,_#f6f8fc_100%)]" />
          <div className="container relative mx-auto px-4 sm:px-6 lg:px-10">
            {/* Header */}
            <div
              ref={header.ref as React.RefObject<HTMLDivElement>}
              className={`mb-7 flex flex-col gap-5 transition-all duration-700 ${header.inView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'} lg:flex-row lg:items-end lg:justify-between`}
            >
              <div className="max-w-2xl">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#182a50]"><span className="h-1 w-14 rounded-full bg-[#c8102e]" />Premium Listings</div>
                <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-tight text-[#111b37] sm:text-5xl">Featured Listings</h1>
                <p className="mt-3 text-base text-[#4b5872] sm:text-lg">Discover handpicked property listings across Kenya, tailored to your needs.</p>
              </div>
            </div>

            <PropertySearchBar
              query={query}
              setQuery={setQuery}
              type={type}
              setType={setType}
              purpose={purpose}
              setPurpose={setPurpose}
              sortBy={sortBy}
              setSortBy={setSortBy}
              minPrice={minPrice}
              setMinPrice={setMinPrice}
              maxPrice={maxPrice}
              setMaxPrice={setMaxPrice}
              priceRange={priceRange}
              setPriceRange={setPriceRange}
              filtersOpen={filtersOpen}
              setFiltersOpen={setFiltersOpen}
              clearFilters={clearFilters}
              getActiveFiltersCount={getActiveFiltersCount}
            />

            <PropertyGrid
              properties={properties}
              loading={loading}
              errorMsg={errorMsg}
              fetchProperties={fetchProperties}
              clearFilters={clearFilters}
            />
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
};

export default PropertiesPage;
