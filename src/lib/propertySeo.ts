import type { Property } from "@/types/property";

export function slugify(value: string) {
  return value.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 72).replace(/-$/g, "");
}

export function propertySlug(property: Pick<Property, "id" | "title" | "location"> & { seo_slug?: string | null }) {
  if (property.seo_slug) return property.seo_slug;
  const suffix = property.id.replace(/[^a-z0-9]/gi, "").slice(0, 8).toLowerCase();
  return `${slugify(`${property.title}-${property.location}`)}-${suffix}`;
}
