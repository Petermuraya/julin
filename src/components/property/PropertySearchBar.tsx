import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Search, SlidersHorizontal, X, Home, Tag, Building2, MapPin, KeyRound } from "lucide-react";
import { PropertyFilters, PROPERTY_TYPES, SORT_OPTIONS } from "./PropertyFilters";

interface PropertySearchBarProps {
  query: string;
  setQuery: (value: string) => void;
  type: string | undefined;
  setType: (value: string | undefined) => void;
  purpose: string;
  setPurpose: (value: string) => void;
  minPrice: string;
  setMinPrice: (value: string) => void;
  maxPrice: string;
  setMaxPrice: (value: string) => void;
  sortBy: string;
  setSortBy: (value: string) => void;
  priceRange: [number, number];
  setPriceRange: (value: [number, number]) => void;
  clearFilters: () => void;
  getActiveFiltersCount: () => number;
  filtersOpen: boolean;
  setFiltersOpen: (open: boolean) => void;
}

export const PropertySearchBar = ({
  query,
  setQuery,
  type,
  setType,
  purpose,
  setPurpose,
  minPrice,
  setMinPrice,
  maxPrice,
  setMaxPrice,
  sortBy,
  setSortBy,
  priceRange,
  setPriceRange,
  clearFilters,
  getActiveFiltersCount,
  filtersOpen,
  setFiltersOpen,
}: PropertySearchBarProps) => {
  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:justify-end">
        {[
          { label: "All Listings", icon: Home, active: !purpose && !type, onClick: () => { setPurpose(""); setType(undefined); } },
          { label: "For Rent", icon: KeyRound, active: purpose === "rent", onClick: () => { setPurpose("rent"); setType(undefined); } },
          { label: "For Sale", icon: Tag, active: purpose === "sale", onClick: () => { setPurpose("sale"); setType(undefined); } },
          { label: "Commercial", icon: Building2, active: type === "commercial", onClick: () => { setPurpose(""); setType("commercial"); } },
          { label: "Land", icon: MapPin, active: type === "land", onClick: () => { setPurpose(""); setType("land"); } },
        ].map(({ label, icon: Icon, active, onClick }) => (
          <Button key={label} type="button" onClick={onClick} variant="outline" className={`h-10 shrink-0 rounded-full border-0 px-5 shadow-sm transition-colors focus-visible:ring-2 focus-visible:ring-[#1676d2] focus-visible:ring-offset-2 ${active ? "bg-[#c8102e] text-white hover:bg-[#a90e27] hover:text-white" : "bg-white text-[#13244a] hover:bg-[#edf1fa] hover:text-[#13244a]"}`}>
            <Icon className="mr-2 h-4 w-4" />{label}
          </Button>
        ))}
      </div>
      {/* Search Bar */}
      <div className="relative mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
        <Input
          placeholder="Search listings by title, location, or features..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-12 border-0 pl-12 pr-4 text-base shadow-none focus-visible:ring-0"
        />
      </div>

      {/* Filters Row */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <PropertyFilters
            type={type}
            setType={setType}
            minPrice={minPrice}
            setMinPrice={setMinPrice}
            maxPrice={maxPrice}
            setMaxPrice={setMaxPrice}
            sortBy={sortBy}
            setSortBy={setSortBy}
            priceRange={priceRange}
            setPriceRange={setPriceRange}
            clearFilters={clearFilters}
            getActiveFiltersCount={getActiveFiltersCount}
            isMobile={false}
          />
        </div>

        {/* Mobile Filter Button */}
        <div className="flex items-center gap-3">
          <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="lg:hidden relative">
                <SlidersHorizontal className="h-4 w-4 mr-2" />
                Filters
                {getActiveFiltersCount() > 0 && (
                  <Badge className="ml-2 h-5 w-5 p-0 flex items-center justify-center text-xs">
                    {getActiveFiltersCount()}
                  </Badge>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-80">
              <SheetHeader>
                <SheetTitle>Filters</SheetTitle>
              </SheetHeader>
              <div className="mt-6">
                <PropertyFilters
                  type={type}
                  setType={setType}
                  minPrice={minPrice}
                  setMinPrice={setMinPrice}
                  maxPrice={maxPrice}
                  setMaxPrice={setMaxPrice}
                  sortBy={sortBy}
                  setSortBy={setSortBy}
                  priceRange={priceRange}
                  setPriceRange={setPriceRange}
                  clearFilters={clearFilters}
                  getActiveFiltersCount={getActiveFiltersCount}
                  isMobile={true}
                />
              </div>
            </SheetContent>
          </Sheet>

          {/* Clear Filters Button */}
          {getActiveFiltersCount() > 0 && (
            <Button variant="ghost" onClick={clearFilters} className="text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4 mr-2" />
              Clear ({getActiveFiltersCount()})
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
