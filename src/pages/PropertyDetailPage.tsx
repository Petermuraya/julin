import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { backend } from "@/lib/backend";
import { Seo, canonicalUrl } from "@/components/Seo";
import { propertySlug, slugify } from "@/lib/propertySeo";
import Reveal from "@/components/ui/Reveal";
import ImageReveal from "@/components/ui/ImageReveal";
import type { Property as PropertyRecord } from "@/types/property";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPhoneForWhatsApp, generateWhatsAppLink } from "@/lib/whatsapp";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

type Property = PropertyRecord & { image?: string };

const  PropertyDetailPage = () => {
  const { slug: id } = useParams();
  const navigate = useNavigate();
  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [contactNumbers, setContactNumbers] = useState<{ whatsapp_phone: string; call_phone: string } | null>(null);

  useEffect(() => {
    const loadContactNumbers = async () => {
      const { data } = await backend.from("site_settings").select("*").eq("id", "contact_numbers").maybeSingle();
      if (data) setContactNumbers({ whatsapp_phone: data.whatsapp_phone || "", call_phone: data.call_phone || "" });
    };
    void loadContactNumbers();
  }, []);

  useEffect(() => {
    const fetchProperty = async () => {
      if (!id) {
        setError("Property not found");
        setLoading(false);
        return;
      }

      try {
        const requested = id.toLowerCase();
        // Use the same public D1-backed data endpoint as the listing cards. The separate
        // detail endpoint can be stale across deployments, while the card query is current.
        const { data: slugMatch, error: slugError } = await backend
          .from("properties")
          .select("*")
          .eq("seo_slug", id)
          .maybeSingle();
        if (slugError) throw slugError;
        let data = slugMatch;

        if (!data) {
          const { data: idMatch, error: idError } = await backend
            .from("properties")
            .select("*")
            .eq("id", id)
            .maybeSingle();
          if (idError) throw idError;
          data = idMatch;
        }

        // Older listing links may not equal the current canonical slug; resolve them
        // against current public listings as a last fallback.
        if (!data) {
          const { data: listings, error: listingsError } = await backend
            .from("properties")
            .select("*")
            .eq("status", "available");
          if (listingsError) throw listingsError;
          const candidates = (listings || []) as Property[];
          data = candidates.find((item) => {
            const canonical = propertySlug(item).toLowerCase();
            const legacy = slugify(`${item.title}-${item.location}`);
            const aliases = (item.legacy_slugs || []).map((slug: string) => slug.toLowerCase());
            return item.id.toLowerCase() === requested || canonical === requested ||
              aliases.includes(requested) || requested === legacy || requested.startsWith(`${legacy}-`);
          });
        }

        if (!data) throw new Error("Property not found");
        const canonicalSlug = propertySlug(data);
        if (id !== canonicalSlug) navigate(`/property/${canonicalSlug}`, { replace: true });
        setProperty({ ...data, image: data.images?.[0] || "" });
      } catch (err) {
        console.error("Error fetching property:", err);
        setError("Failed to load property details. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchProperty();
  }, [id, navigate]);

  const handleContact = async () => {
    if (!buyerName || !buyerPhone || !property) return;

    setSubmitting(true);
    try {
      // Record inquiry
      const { error: insertError } = await backend.from("buyer_inquiries").insert({
        property_id: property.id,
        buyer_name: buyerName,
        buyer_phone: buyerPhone,
        message,
        inquiry_source: "property_detail_page",
      });

      if (insertError) throw insertError;

      // Redirect to WhatsApp
      const formattedPhone = formatPhoneForWhatsApp(contactNumbers?.whatsapp_phone);
      if (!formattedPhone) throw new Error("The WhatsApp contact number has not been configured yet.");
      const whatsappMessage = `Hi! I'm interested in "${property.title}" listed at KES ${property.price.toLocaleString()}. ${message || "Please provide more details."}`;
      const whatsappLink = generateWhatsAppLink(formattedPhone, whatsappMessage);

      window.open(whatsappLink, "_blank");

      // Reset and close
      setBuyerName("");
      setBuyerPhone("");
      setMessage("");
      setOpen(false);
    } catch (err) {
      console.error("Error recording inquiry:", err);
      alert("Failed to send inquiry. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <main className="py-8 px-4">
        <div className="max-w-4xl mx-auto">
          <Skeleton className="h-96 w-full mb-6" />
          <Skeleton className="h-8 w-2/3 mb-4" />
          <Skeleton className="h-4 w-1/2 mb-8" />
          <Skeleton className="h-32 w-full" />
        </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Navbar />
        <main className="flex-1 py-8 px-4 flex items-center justify-center">
        <div className="text-center">
          <p className="text-xl text-slate-700 mb-4">{error || "Property not found"}</p>
          <Button onClick={() => navigate("/properties")}>
            Back to Listings
          </Button>
        </div>
        </main>
        <Footer />
      </div>
    );
  }

  // SEO-optimized description
  const listingTerm = property.listing_purpose === "rent" ? "for rent" : property.listing_purpose === "sale" ? "for sale" : "";
  const generatedTitle = `${property.title}${listingTerm ? ` ${listingTerm}` : ""} in ${property.location} | Numero Ventures Ltd.`;
  const seoDescription = (property.seo_description || `${property.title}${listingTerm ? ` ${listingTerm}` : ""} in ${property.location}, Kenya. ${property.price ? `KES ${property.price.toLocaleString()}. ` : ""}Review listing details and contact Numero Ventures Ltd. to enquire.`).slice(0, 160);
  const canonicalPath = `/property/${propertySlug(property)}`;
  const propertyName = property.property_type === "apartment" ? "Apartment" : property.property_type === "house" ? "House" : property.property_type === "commercial" ? "Place" : "Place";

  // Structured Data (JSON-LD)
  const structuredData = [{
    "@context": "https://schema.org",
    "@type": propertyName,
    name: property.title,
    description: property.description,
    image: property.images || (property.image ? [property.image] : undefined),
    url: canonicalUrl(canonicalPath),
    ...(property.size ? { floorSize: { "@type": "QuantitativeValue", value: property.size } } : {}),
    ...(property.bedrooms ? { numberOfBedrooms: property.bedrooms } : {}),
    ...(property.bathrooms ? { numberOfBathroomsTotal: property.bathrooms } : {}),
    ...(property.price && !property.is_demo ? { offers: { "@type": "Offer", price: property.price, priceCurrency: "KES", availability: property.status === "sold" ? "https://schema.org/SoldOut" : "https://schema.org/InStock", url: canonicalUrl(canonicalPath) } } : {}),
    address: {
      "@type": "PostalAddress",
      addressLocality: property.location,
      addressCountry: "KE",
    },
    provider: { "@type": "Organization", name: "Numero Ventures Ltd.", url: canonicalUrl("/") },
    datePublished: new Date(property.created_at).toISOString(),
    dateModified: new Date(property.updated_at).toISOString(),
  }, {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: canonicalUrl("/") },
      { "@type": "ListItem", position: 2, name: "Listings", item: canonicalUrl("/properties") },
      { "@type": "ListItem", position: 3, name: property.title, item: canonicalUrl(canonicalPath) },
    ],
  }];

  return (
    <>
    <Seo title={property.seo_title || generatedTitle} description={seoDescription} path={canonicalPath} canonical={property.canonical_url} image={property.social_image || property.image} structuredData={structuredData} noindex={!!property.noindex || !!property.is_demo || property.status !== "available"} />

      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <main className="py-8 px-4">
        <div className="max-w-4xl mx-auto">
          {/* Back Button */}
          <Button
            variant="outline"
            onClick={() => navigate("/properties")}
            className="mb-6"
          >
            ← Back to Listings
          </Button>

          {/* Main Content Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Left Column - Image & Details */}
            <div className="lg:col-span-2">
              {/* Image */}
              <ImageReveal className="bg-white rounded-lg shadow-md mb-6">
                {property.image ? (
                  <img
                    src={property.image}
                    alt={`${property.title}, ${property.location}`}
                    loading="eager"
                    width={800}
                    height={600}
                    className="w-full h-auto object-cover"
                  />
                ) : (
                  <div className="w-full h-96 bg-gradient-to-br from-slate-300 to-slate-400 flex items-center justify-center">
                    <span className="text-slate-600">Image not available</span>
                  </div>
                )}
              </ImageReveal>

              {/* Property Info */}
              <Reveal><div className="bg-white rounded-lg shadow-md p-6 mb-6">
                <div className="mb-4">
                  <nav aria-label="Breadcrumb" className="mb-4 text-sm text-slate-500"><a href="/">Home</a> / <a href="/properties">Listings</a> / {property.location}</nav>
                  <Badge className="bg-blue-600 hover:bg-blue-700 text-white mb-3">
                    {property.status === "sold" ? "Sold" : property.listing_purpose === "rent" ? "For rent" : "For sale"} · {property.property_type.charAt(0).toUpperCase() + property.property_type.slice(1)}
                  </Badge>
                  <h1 className="text-3xl font-bold text-slate-900 mb-2">
                    {property.title}
                  </h1>
                  <div className="flex items-center text-slate-600 mb-4">
                    <svg
                      className="w-5 h-5 mr-2"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path
                        fillRule="evenodd"
                        d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z"
                        clipRule="evenodd"
                      />
                    </svg>
                    {property.location}
                  </div>
                  {property.reference && <p className="text-sm text-slate-500">Reference: {property.reference}</p>}
                  {property.image_disclaimer && <p className="mt-2 text-xs text-slate-500">{property.image_disclaimer}</p>}
                </div>

                {/* Price - Prominent */}
                <div className="border-b border-slate-200 pb-4 mb-4">
                  <p className="text-slate-600 text-sm font-medium mb-1">Price</p>
                  <p className="text-4xl font-bold text-green-600">
                    KES {property.price.toLocaleString()}
                  </p>
                </div>

                {/* Description */}
                <div className="mb-6">
                  <h2 className="text-xl font-semibold text-slate-900 mb-3">
                    Description
                  </h2>
                  <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {property.description}
                  </p>
                </div>

                {/* Seller Info */}
                <div className="bg-slate-50 rounded-md p-4">
                  <p className="text-sm text-slate-600 mb-2">Enquiries</p>
                  <p className="text-lg font-semibold text-slate-900">Numero Ventures Ltd.</p>
                  {contactNumbers?.call_phone && <p className="text-sm text-slate-600">Phone: {contactNumbers.call_phone}</p>}
                </div>
              </div></Reveal>
            </div>

            {/* Right Column - Contact CTA */}
            <div className="lg:col-span-1">
              <Reveal><div className="bg-white rounded-lg shadow-md p-6 sticky top-4">
                {property.is_demo ? (
                  <>
                    <h2 className="text-2xl font-bold text-slate-900 mb-4">Sample listing</h2>
                    <p className="text-slate-600 mb-6">This listing is illustrative. Prices and property details are fictional and availability has not been verified.</p>
                    <Button asChild size="lg" className="w-full">
                      <a href="/contact">Ask about current listings</a>
                    </Button>
                  </>
                ) : (
                  <>
                    <h2 className="text-2xl font-bold text-slate-900 mb-4">Interested?</h2>
                    <p className="text-slate-600 mb-6">Contact Numero Ventures Ltd. to discuss this property.</p>
                    {formatPhoneForWhatsApp(contactNumbers?.whatsapp_phone) ? (
                      <Button onClick={() => setOpen(true)} size="lg" className="w-full bg-green-600 hover:bg-green-700 text-white mb-3">
                        Send Inquiry via WhatsApp
                      </Button>
                    ) : (
                      <p className="mb-3 rounded-md bg-slate-50 p-3 text-sm text-slate-600">WhatsApp enquiries are being set up. Please use the call option.</p>
                    )}
                    {formatPhoneForWhatsApp(contactNumbers?.call_phone) && (
                      <Button asChild variant="outline" size="lg" className="w-full">
                        <a href={`tel:+${formatPhoneForWhatsApp(contactNumbers?.call_phone)}`}>Call Numero Ventures</a>
                      </Button>
                    )}
                  </>
                )}

                {/* Quick Info Cards */}
                <div className="mt-6 space-y-3 pt-6 border-t border-slate-200">
                  <div>
                    <p className="text-xs text-slate-600 font-medium">Property Type</p>
                    <p className="text-sm font-semibold text-slate-900">
                      {property.property_type.charAt(0).toUpperCase() +
                        property.property_type.slice(1)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-600 font-medium">Location</p>
                    <p className="text-sm font-semibold text-slate-900">
                      {property.location}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-600 font-medium">Listed</p>
                    <p className="text-sm font-semibold text-slate-900">
                      {new Date(property.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </div></Reveal>
            </div>
          </div>
        </div>
        </main>
        <Footer />
      </div>

      {/* Contact Modal */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send Inquiry to Numero Ventures Ltd.</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* Property Preview */}
            <div className="bg-slate-100 p-3 rounded-md">
              <p className="text-sm font-semibold text-slate-900">{property.title}</p>
              <p className="text-sm text-slate-600">
                KES {property.price.toLocaleString()} • {property.location}
              </p>
            </div>

            {/* Form */}
            <div>
              <label className="text-sm font-medium text-slate-700">Your Name</label>
              <Input
                type="text"
                placeholder="John Doe"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                disabled={submitting}
              />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">
                Your Phone (WhatsApp)
              </label>
              <Input
                type="tel"
                placeholder="07XXXXXXXX"
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                disabled={submitting}
              />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700">Message</label>
              <Textarea
                placeholder="Ask about the property..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={submitting}
                rows={3}
              />
            </div>

            <Button
              onClick={handleContact}
              disabled={submitting || !buyerName || !buyerPhone}
              className="w-full bg-green-600 hover:bg-green-700 text-white"
            >
              {submitting ? "Sending..." : "Send via WhatsApp"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PropertyDetailPage;
