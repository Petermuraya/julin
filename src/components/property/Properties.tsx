import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PropertyCard from "./PropertyCard";
import { backend } from "@/lib/backend";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";

import type { Property } from '@/types/property';

type ExtendedProperty = Property & { _firstImage?: string };

const Properties = () => {
  const [properties, setProperties] = useState<ExtendedProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProperties = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await backend
        .from("properties")
        .select("*")
        .eq("status", "available")
        .order("created_at", { ascending: false })
        .limit(8);

      if (error) throw error;

      const rows = (data || []) as Property[];

      // Resolve first image public URLs where needed
      const resolved: ExtendedProperty[] = rows.map((p) => {
        const images = p.images?.length ? p.images : p.image_url ? [p.image_url] : [];
        const firstImage = images[0] || undefined;
        return { ...p, _firstImage: firstImage };
      });

      setProperties(resolved);
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : String(err);
      setError(message || "Failed to load properties");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProperties();

    // Set up real-time subscription for properties
    const channel = backend
      .channel("properties-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "properties",
        },
        (payload) => {
          console.log("Real-time update:", payload);
          // Refetch properties on any change
          fetchProperties();
        }
      )
      .subscribe();

    return () => {
      backend.removeChannel(channel);
    };
  }, []);

  return (
    <section id="properties" className="py-20 bg-secondary">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <span className="inline-block text-primary font-semibold text-sm uppercase tracking-widest mb-4">
            Featured Listings
          </span>
          <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-4">
            Discover Our Listings
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Browse current property listings. Open a listing to view details and send an enquiry.
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin h-10 w-10 border-4 border-primary border-t-transparent rounded-full"></div>
          </div>
        ) : error ? (
          <p className="text-center text-red-500">{error}</p>
        ) : properties.length === 0 ? (
          <p className="text-center text-muted-foreground">No listings available right now.</p>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {properties.map((property, index) => (
                <PropertyCard key={property.id} property={property} delay={index * 70} />
              ))}
            </div>

            <div className="text-center mt-12">
              <Button asChild size="lg">
                <Link to="/properties" className="inline-flex items-center gap-2">
                  View All Listings
                  <ArrowRight size={18} />
                </Link>
              </Button>
            </div>
          </>
        )}
      </div>
    </section>
  );
};

export default Properties;
