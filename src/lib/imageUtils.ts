/** Normalizes image URLs while preserving local API and external media URLs. */
export function normalizeImageUrl(url: string | null | undefined): string {
  if (!url) return '/placeholder.svg';
  const value = String(url).trim();
  return value || '/placeholder.svg';
}

export function getFirstImage(images: string[] | null | undefined, fallback = '/placeholder.svg'): string {
  return images?.[0] ? normalizeImageUrl(images[0]) : fallback;
}
