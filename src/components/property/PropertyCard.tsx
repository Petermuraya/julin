import React, { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  MapPin,
  Maximize,
  Phone,
  Play,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Heart,
  BedDouble,
  Bath,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { backend } from "@/lib/backend";
import { generateWhatsAppLink } from "@/lib/whatsapp";
import type { Property } from "@/types/property";
import { normalizeImageUrl } from "@/lib/imageUtils";
import { propertySlug } from "@/lib/propertySeo";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Reveal from "@/components/ui/Reveal";
import { cardHover } from "@/lib/motion";

interface PropertyCardProps {
  property: Property;
  delay?: number;
}

const PropertyCard: React.FC<PropertyCardProps> = ({ property, delay = 0 }) => {
  const reducedMotion = useReducedMotion();
  const {
    id,
    title,
    location,
    price,
    size,
    description,
    seller_phone,
    images = [],
    video_url,
    status,
  } = property;

  const queryClient = useQueryClient();

  // Inquiry dialog & form state
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [message, setMessage] = useState(`I'm interested in ${title}. Kindly share more details.`);

  const inquiryMutation = useMutation({
    mutationFn: async (payload: { property_id: string; buyer_name: string; buyer_phone: string; message: string }) => {
      const { error } = await backend.from("buyer_inquiries").insert([payload]);
      if (error) throw error;
      return payload;
    },
    onSuccess: (vars) => {
      const waLink = generateWhatsAppLink(seller_phone || "", vars.message);
      setInquiryOpen(false);
      queryClient.invalidateQueries({ queryKey: ["properties"] });
      window.open(waLink, "_blank");
    },
    onError: (err: Error) => {
      console.error(err);
      toast({ title: "Error", description: err?.message || "Failed to record inquiry.", variant: "destructive" });
    },
  });

  const handleContact = (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (!buyerName || !buyerPhone) {
      toast({ title: "Missing info", description: "Please provide your name and phone number.", variant: "destructive" });
      return;
    }
    inquiryMutation.mutate({ property_id: id, buyer_name: buyerName, buyer_phone: buyerPhone, message });
  };

  // Lightbox / gallery - normalize all image URLs
  const imageSources = Array.isArray(images) && images.length ? images : property.image_url ? [property.image_url] : [];
  const gallery = imageSources.map(img => normalizeImageUrl(img));
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const openLightboxAt = useCallback((i: number, e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    setIndex(i);
    setLightboxOpen(true);
  }, []);

  const prev = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    setIndex((p) => (p - 1 + gallery.length) % Math.max(1, gallery.length));
  }, [gallery.length]);

  const next = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    setIndex((p) => (p + 1) % Math.max(1, gallery.length));
  }, [gallery.length]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "ArrowLeft") prev();
      if (ev.key === "ArrowRight") next();
      if (ev.key === "Escape") setLightboxOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen, gallery.length, prev, next]);

  const statusLabel = property.is_demo ? "Sample Listing" : status === "available" ? "Available" : status === "sold" ? "Sold" : status === "pending" ? "Pending" : String(status);
  const purposeLabel = property.listing_purpose === "rent" ? "For Rent" : "For Sale";

  return (
    <Reveal delay={Math.min(delay, 350) / 1000} className="h-full">
    <Link to={`/property/${propertySlug(property)}`} className="block h-full" aria-label={`View details for ${title}`}>
      <motion.article
        whileHover={reducedMotion ? undefined : cardHover}
        style={{ transitionDelay: `${Math.min(delay, 350)}ms` }}
        className="motion-card group h-full border border-slate-200/80 bg-white rounded-2xl overflow-hidden shadow-[0_8px_24px_rgba(26,46,88,0.08)] hover:shadow-[0_16px_38px_rgba(26,46,88,0.14)] transition-shadow duration-300"
      >
        {/* Image */}
        <div className="relative h-56 overflow-hidden sm:h-60">
          <button
            onClick={(e) => openLightboxAt(0, e)}
            className="block w-full h-full p-0 border-0 bg-transparent cursor-zoom-in"
            aria-label={`Open gallery for ${title}`}
            title="Open gallery"
          >
            <img
              src={gallery[0] || "/placeholder.svg"}
              alt={title}
              width={960}
              height={640}
              loading="lazy"
              decoding="async"
              fetchPriority="low"
              sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw"
              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
              onError={(event) => { event.currentTarget.src = "/placeholder.svg"; }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-navy/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          </button>

          {/* Status */}
          <Badge
            className={`absolute top-4 left-4 ${
              property.is_demo
                ? "bg-amber-100 text-amber-900"
                : statusLabel === "Available"
                ? "bg-emerald-600 text-white"
                : statusLabel === "Sold"
                ? "bg-rose-600 text-white"
                : "bg-slate-900 text-white"
            }`}
            aria-hidden
          >
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-current opacity-70" />
            {statusLabel}
          </Badge>

          <button type="button" className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#142a56] shadow-md transition hover:scale-105" aria-label={saved ? "Remove saved listing" : "Save listing"} onClick={(event) => { event.preventDefault(); event.stopPropagation(); setSaved((value) => !value); }}>
            <Heart size={19} className={saved ? "fill-rose-600 text-rose-600" : ""} />
          </button>

          {/* Media indicators */}
          <div className="absolute bottom-4 left-4 flex gap-2">
            <span className="flex items-center gap-1 bg-navy/80 text-primary-foreground text-xs px-2 py-1 rounded">
              <ImageIcon className="h-3 w-3" />
              {gallery.length} {gallery.length === 1 ? "Photo" : "Photos"}
            </span>
            {video_url && (
              <span className="flex items-center gap-1 bg-accent/90 text-accent-foreground text-xs px-2 py-1 rounded">
                <Play className="h-3 w-3" />
                Video
              </span>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5">
          <h3 className="font-display text-lg font-bold leading-snug text-[#111b37] mb-2 line-clamp-2 min-h-[3.1rem]">
            {title}
          </h3>

          <div className="flex items-center gap-2 text-muted-foreground mb-4">
            <MapPin className="h-4 w-4 text-primary" />
            <span className="text-sm text-[#35435e]">{location}</span>
          </div>

          <div className="mb-4 flex min-h-7 items-center gap-3 overflow-hidden border-y border-slate-100 py-2 text-xs text-[#34415c]">
            {property.bedrooms ? <span className="flex shrink-0 items-center gap-1.5"><BedDouble className="h-4 w-4" />{property.bedrooms} Beds</span> : null}
            {property.bathrooms ? <span className="flex shrink-0 items-center gap-1.5 border-l border-slate-200 pl-3"><Bath className="h-4 w-4" />{property.bathrooms} Baths</span> : null}
            {size ? <span className="flex min-w-0 items-center gap-1.5 truncate border-l border-slate-200 pl-3"><Maximize className="h-4 w-4 shrink-0" /><span className="truncate">{size}</span></span> : !property.bedrooms && !property.bathrooms ? <span className="text-slate-500">{property.property_type}</span> : null}
          </div>

          <p className="text-sm text-muted-foreground mb-4 line-clamp-2 min-h-10">{description}</p>

          <div className="border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">{property.listing_purpose === "rent" ? "Monthly rent" : "Price"}</p>
                <p className="font-display text-xl font-bold text-[#111b37] sm:text-2xl">{`KES ${Number(price).toLocaleString()}`}{property.listing_purpose === "rent" ? <span className="text-xs font-medium"> / month</span> : null}</p>
              </div>
              <Badge variant="secondary" className="rounded-full bg-emerald-50 px-3 text-emerald-800">{purposeLabel}</Badge>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <div className="flex gap-2">
                <Button size="sm" className="rounded-full bg-[#111b37] px-4 text-white hover:bg-[#253960]" asChild>
                  <span>View Details <ChevronRight className="ml-1 h-4 w-4" /></span>
                </Button>
                <Dialog open={inquiryOpen} onOpenChange={setInquiryOpen}>
                  <DialogTrigger asChild><Button size="sm" variant="ghost" className="rounded-full text-[#17274b]" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setInquiryOpen(true); }}>Enquire</Button></DialogTrigger>
                  <DialogContent onClick={(e) => e.stopPropagation()} aria-describedby={undefined}>
                    <DialogHeader><DialogTitle>Enquire about this listing</DialogTitle></DialogHeader>
                    <div className="grid gap-2"><Input placeholder="Your name" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} /><Input placeholder="Your phone (e.g. 07xxxxxxxx)" value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} /><Textarea value={message} onChange={(e) => setMessage(e.target.value)} /></div>
                    <DialogFooter><div className="flex gap-2"><Button variant="outline" onClick={(e) => { e.stopPropagation(); setInquiryOpen(false); }}>Cancel</Button><Button onClick={handleContact} disabled={inquiryMutation.isPending}>{inquiryMutation.isPending ? "Sending…" : "Send & WhatsApp"}</Button></div></DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {seller_phone && <a href={`tel:${seller_phone}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-[#13244a] hover:bg-slate-200" onClick={(e) => { e.preventDefault(); e.stopPropagation(); window.location.href = `tel:${seller_phone}`; }} aria-label={`Call about ${title}`}><Phone className="h-4 w-4" /></a>}
                {seller_phone && <a href={generateWhatsAppLink(seller_phone, `Hello, I am interested in ${title} in ${location}.`)} target="_blank" rel="noopener noreferrer" className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100" onClick={(e) => e.stopPropagation()} aria-label={`WhatsApp about ${title}`}><MessageCircle className="h-4 w-4" /></a>}
              </div>
            </div>

              {/* Keep market source disclosure for imported listings. */}
              {property.is_demo || property.source_url ? (
                <p className="mt-2 text-right text-[10px] text-muted-foreground">{property.source_url ? "Market listing" : "Illustrative sample"}</p>
              ) : null}

          </div>
        </div>
      </motion.article>

      {/* Lightbox dialog */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent onClick={(e) => e.stopPropagation()} aria-describedby={undefined}>
          <DialogHeader className="sr-only">
            <DialogTitle>Property Gallery</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4">
            <div className="relative w-full max-w-3xl">
              {gallery.length > 0 ? (
                <>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.img
                      key={gallery[index]}
                      src={gallery[index]}
                      alt={`${title} (${index + 1}/${gallery.length})`}
                      className="w-full h-[480px] object-cover rounded"
                      initial={reducedMotion ? false : { opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={reducedMotion ? undefined : { opacity: 0, x: -8 }}
                      transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </AnimatePresence>
                  <button aria-label="Previous image" className="absolute left-2 top-1/2 -translate-y-1/2 p-2 bg-black/40 rounded" onClick={prev}>
                    <ChevronLeft className="h-5 w-5 text-white" />
                  </button>
                  <button aria-label="Next image" className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-black/40 rounded" onClick={next}>
                    <ChevronRight className="h-5 w-5 text-white" />
                  </button>
                </>
              ) : (
                <div className="w-full h-64 bg-muted rounded flex items-center justify-center">
                  <ImageIcon />
                </div>
              )}
            </div>

            {/* Thumbnails */}
            {gallery.length > 1 && (
              <div className="flex gap-2 overflow-x-auto mt-2">
                {gallery.map((g, i) => (
                  <button
                    key={g + i}
                    onClick={(e) => { e.stopPropagation(); setIndex(i); }}
                    className={`w-20 h-12 rounded overflow-hidden border ${i === index ? "ring-2 ring-primary" : "border-border"}`}
                    aria-label={`Show image ${i + 1}`}
                  >
                    <img src={g} alt={`thumb-${i}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </Link>
    </Reveal>
  );
};

export default PropertyCard;
