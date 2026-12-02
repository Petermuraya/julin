import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, CircleDollarSign, Home, KeyRound, MapPin, Play, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import heroImage from "@/assets/hero-property.jpg";
import kenyaHeroImage from "@/assets/images/kenya-real-estate-hero.jpg";
import { normalizeImageUrl } from "@/lib/imageUtils";
import type { Property } from "@/types/property";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Reveal from "@/components/ui/Reveal";

type Purpose = "sale" | "rent";

const popularLocations = ["Nairobi", "Mombasa", "Kisumu", "Nakuru"];
const propertyTypes = [
  { value: "", label: "Any Type" },
  { value: "house", label: "House" },
  { value: "apartment", label: "Apartment" },
  { value: "land", label: "Land / Plot" },
  { value: "commercial", label: "Commercial" },
];
const priceRanges = [
  { value: "", label: "Any Price", min: "", max: "" },
  { value: "under-5m", label: "Under KES 5M", min: "", max: "5000000" },
  { value: "5m-10m", label: "KES 5M – 10M", min: "5000000", max: "10000000" },
  { value: "10m-20m", label: "KES 10M – 20M", min: "10000000", max: "20000000" },
  { value: "20m-50m", label: "KES 20M – 50M", min: "20000000", max: "50000000" },
  { value: "over-50m", label: "Above KES 50M", min: "50000000", max: "" },
];

const Hero = () => {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const [properties, setProperties] = useState<Property[]>([]);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [imageError, setImageError] = useState(false);
  const [purpose, setPurpose] = useState<Purpose>("sale");
  const [location, setLocation] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [priceRange, setPriceRange] = useState("");

  const fallbackImages = [heroImage, kenyaHeroImage];
  const currentProperty = properties.length ? properties[currentImageIndex % properties.length] : null;
  const backgroundImage = currentProperty?.images?.[0] && !imageError
    ? normalizeImageUrl(currentProperty.images[0])
    : fallbackImages[currentImageIndex % fallbackImages.length];

  useEffect(() => {
    let cancelled = false;
    const loadPropertyImages = async () => {
      try {
        const { backend } = await import("@/lib/backend");
        const { data, error } = await backend
          .from("properties")
          .select("id, title, location, price, property_type, images, is_demo")
          .eq("status", "available")
          .order("created_at", { ascending: false })
          .limit(20);
        if (error) throw error;
        if (!cancelled) setProperties((data || []).filter((item: Property) => item.images?.length || item.image_url) as Property[]);
      } catch (error) {
        console.warn("Failed to load property images for the hero:", error);
      }
    };
    void loadPropertyImages();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    const timer = window.setInterval(() => {
      setCurrentImageIndex((index) => index + 1);
      setImageError(false);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [properties.length, reducedMotion]);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = new URLSearchParams();
    params.set("purpose", purpose);
    if (location.trim()) params.set("q", location.trim());
    if (propertyType) params.set("type", propertyType);
    const selectedPrice = priceRanges.find((range) => range.value === priceRange);
    if (selectedPrice?.min) params.set("minPrice", selectedPrice.min);
    if (selectedPrice?.max) params.set("maxPrice", selectedPrice.max);
    navigate(`/properties?${params.toString()}`);
  };

  return (
    <section id="home" className="relative isolate flex min-h-[100svh] items-center overflow-hidden bg-navy pt-24 pb-12 md:pt-28" aria-label="Find a property in Kenya">
      <div className="absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={backgroundImage}
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url("${backgroundImage}")` }}
            initial={reducedMotion ? false : { opacity: 0, scale: 1.015 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.65, ease: [0.22, 1, 0.36, 1] }}
          />
        </AnimatePresence>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(5,18,45,.76)_0%,rgba(6,22,53,.56)_48%,rgba(6,20,47,.28)_100%)]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#06152f]/45 via-transparent to-[#081a40]/20" />
      </div>

      <div className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-10 px-5 sm:px-8 lg:grid-cols-[1.08fr_.92fr] lg:gap-12 xl:px-10">
        <Reveal className="max-w-3xl text-center lg:text-left" direction="up">
          <h1 className="font-display text-5xl font-bold leading-[0.98] tracking-tight text-white sm:text-6xl lg:text-7xl xl:text-[5.4rem]">
            Find a Property
            <br />
            in <span className="text-[#ef2b32]">Kenya</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base font-medium leading-relaxed text-white/90 sm:text-lg lg:mx-0 lg:text-xl">
            Explore available property listings across Kenya.
          </p>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
            <Button asChild size="lg" className="h-14 rounded-xl bg-[#bd111c] px-7 text-base font-semibold text-white shadow-lg shadow-black/20 hover:bg-[#a20d17]">
              <Link to="/properties"><Search className="mr-2 h-5 w-5" />Browse Listings</Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-14 rounded-xl border-2 border-white/80 bg-black/15 px-7 text-base font-semibold text-white backdrop-blur-sm hover:bg-white/15 hover:text-white">
              <Link to="/about"><Play className="mr-2 h-5 w-5 fill-current" />Our Story</Link>
            </Button>
          </div>
        </Reveal>

        <Reveal className="mx-auto w-full max-w-lg lg:ml-auto" direction="left" delay={0.12}>
        <aside
          id="search-section"
          className="w-full rounded-[1.7rem] border border-white/55 bg-[#101728]/65 p-4 text-white shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-5"
        >
          <header className="mb-4">
            <h2 className="font-display text-3xl font-bold">Search Listings</h2>
            <p className="mt-1.5 text-sm text-white/85 sm:text-base">Find your dream property with ease</p>
          </header>

          <form onSubmit={submitSearch} className="space-y-3">
            <div className="grid grid-cols-2 rounded-2xl bg-white/15 p-1">
              <button
                type="button"
                aria-pressed={purpose === "sale"}
                onClick={() => setPurpose("sale")}
                className={`flex h-11 items-center justify-center gap-2 rounded-xl font-semibold transition-colors ${purpose === "sale" ? "bg-[#bd111c] text-white shadow" : "text-white/90 hover:bg-white/10"}`}
              >
                <Home className="h-5 w-5" />Buy
              </button>
              <button
                type="button"
                aria-pressed={purpose === "rent"}
                onClick={() => setPurpose("rent")}
                className={`flex h-11 items-center justify-center gap-2 rounded-xl font-semibold transition-colors ${purpose === "rent" ? "bg-[#bd111c] text-white shadow" : "text-white/90 hover:bg-white/10"}`}
              >
                <KeyRound className="h-5 w-5" />Rent
              </button>
            </div>

            <label className="flex min-h-[60px] items-center gap-3 rounded-2xl bg-white px-4 text-[#10254e] ring-1 ring-white/80 focus-within:ring-2 focus-within:ring-[#bd111c]">
              <MapPin className="h-6 w-6 shrink-0 text-[#10254e]" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold">Location</span>
                <input
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="e.g. Nairobi, Mombasa, Kisumu..."
                  className="mt-1 w-full bg-transparent text-sm text-[#10254e] outline-none placeholder:text-slate-500"
                  aria-label="Search by location"
                />
              </span>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex min-h-[60px] items-center gap-3 rounded-2xl bg-white px-4 text-[#10254e] ring-1 ring-white/80 focus-within:ring-2 focus-within:ring-[#bd111c]">
                <Building2 className="h-6 w-6 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold">Property Type</span>
                  <select value={propertyType} onChange={(event) => setPropertyType(event.target.value)} className="mt-1 w-full bg-transparent text-sm text-slate-600 outline-none">
                    {propertyTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                  </select>
                </span>
              </label>
              <label className="flex min-h-[60px] items-center gap-3 rounded-2xl bg-white px-4 text-[#10254e] ring-1 ring-white/80 focus-within:ring-2 focus-within:ring-[#bd111c]">
                <CircleDollarSign className="h-6 w-6 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold">Price Range</span>
                  <select value={priceRange} onChange={(event) => setPriceRange(event.target.value)} className="mt-1 w-full bg-transparent text-sm text-slate-600 outline-none">
                    {priceRanges.map((range) => <option key={range.value} value={range.value}>{range.label}</option>)}
                  </select>
                </span>
              </label>
            </div>

            <Button type="submit" size="lg" className="h-12 w-full rounded-full bg-[#bd111c] text-base font-bold text-white hover:bg-[#a20d17]">
              <Search className="mr-2 h-5 w-5" />Search Listings
            </Button>
          </form>

          <div className="mt-4 border-t border-white/25 pt-3">
            <p className="mb-3 text-center text-sm font-medium text-white/90">Popular Locations</p>
            <div className="flex flex-wrap justify-center gap-2">
              {popularLocations.map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => setLocation(city)}
                  className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${location.toLowerCase() === city.toLowerCase() ? "border-white bg-white/20 text-white" : "border-white/45 bg-white/5 text-white/95 hover:bg-white/15"}`}
                >
                  <MapPin className="mr-1 inline h-3.5 w-3.5" />{city}
                </button>
              ))}
            </div>
          </div>
        </aside>
        </Reveal>
      </div>

      {currentProperty && (
        <div className="absolute bottom-4 left-5 hidden items-center gap-2 rounded-full border border-white/25 bg-[#081a40]/60 px-4 py-2 text-xs text-white/90 backdrop-blur-md md:flex">
          <MapPin className="h-3.5 w-3.5 text-[#f04449]" />
          <span>{currentProperty.location}</span>
          <span className="text-white/55">·</span>
          <span>Featured property</span>
        </div>
      )}
    </section>
  );
};

export default Hero;
