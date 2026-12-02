import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { MapPin, Navigation, Upload, X, Video, Sparkles } from "lucide-react";
import { PropertyForm as PropertyFormType } from "@/types/property";
import { useState } from "react";
import { backend } from "@/lib/backend";
import { toast } from "@/components/ui/use-toast";

interface PropertyFormProps {
  form: PropertyFormType;
  setForm: (form: PropertyFormType | ((prev: PropertyFormType) => PropertyFormType)) => void;
  locationSearch: string;
  setLocationSearch: (value: string) => void;
  searchLocation: () => void;
  getCurrentLocation: () => void;
  isLocating: boolean;
  useUpload: boolean;
  setUseUpload: (value: boolean) => void;
  existingImages: string[];
  uploadProgress: string | null;
  handleImageUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  handleVideoUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  removeImage: (index: number) => void;
  removeVideo: (index: number) => void;
}

// Property types that should show bedrooms/bathrooms/features
const RESIDENTIAL_TYPES = ['house', 'apartment'];

export const PropertyForm = ({
  form,
  setForm,
  locationSearch,
  setLocationSearch,
  searchLocation,
  getCurrentLocation,
  isLocating,
  useUpload,
  setUseUpload,
  existingImages,
  uploadProgress,
  handleImageUpload,
  handleVideoUpload,
  removeImage,
  removeVideo,
}: PropertyFormProps) => {
  const [generatingDescription, setGeneratingDescription] = useState(false);
  
  const showResidentialFields = RESIDENTIAL_TYPES.includes(form.property_type);

  const generateDescription = async () => {
    if (!form.title.trim()) {
      toast({
        title: "Error",
        description: "Please enter a property title first",
        variant: "destructive",
      });
      return;
    }

    setGeneratingDescription(true);
    try {
      const propertyDetails = [
        form.title,
        form.location && `Location: ${form.location}`,
        form.size && `Size: ${form.size}`,
        form.property_type && `Type: ${form.property_type}`,
        form.price && `Price: KES ${Number(form.price).toLocaleString()}`,
        showResidentialFields && form.bathrooms && `${form.bathrooms} bathroom${Number(form.bathrooms) > 1 ? 's' : ''}`,
      ].filter(Boolean).join(', ');

      const { data, error } = await backend.functions.invoke('chat', {
        body: {
          type: 'generate_description',
          propertyDetails,
          title: form.title,
          property_type: form.property_type,
          location: form.location,
          price: form.price ? Number(form.price) : undefined,
          size: form.size,
          bathrooms: form.bathrooms ? Number(form.bathrooms) : undefined,
        }
      });

      if (error) throw error;

      // Handle various response shapes from the edge function
      const description = data?.description || data?.enhanced || data?.response || data?.reply || '';
      
      if (description) {
        setForm(prev => ({ ...prev, description }));
        toast({ title: 'Success', description: 'Description generated successfully!' });
      } else {
        throw new Error('No description returned');
      }
    } catch (err: unknown) {
      console.error('Error generating description:', err);
      toast({ 
        title: 'Error', 
        description: 'Failed to generate description. Please try again.', 
        variant: 'destructive' 
      });
    } finally {
      setGeneratingDescription(false);
    }
  };

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-4">
        <Input
          placeholder="Property Title *"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          className="col-span-2"
        />
        <Input
          placeholder="Location *"
          value={form.location}
          onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
        />
        <Input
          placeholder="Price (KES) *"
          type="number"
          value={form.price}
          onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
        />
      </div>

      <Select value={form.listing_purpose} onValueChange={(v) => setForm((f) => ({ ...f, listing_purpose: v as PropertyFormType["listing_purpose"] }))}>
        <SelectTrigger><SelectValue placeholder="Listing purpose" /></SelectTrigger>
        <SelectContent><SelectItem value="sale">For sale</SelectItem><SelectItem value="rent">For rent</SelectItem></SelectContent>
      </Select>

      <div className="grid grid-cols-2 gap-4">
        <Select value={form.property_type} onValueChange={(v) => setForm((f) => ({ ...f, property_type: v as unknown as PropertyFormType['property_type'] }))}>
          <SelectTrigger>
            <SelectValue placeholder="Property Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="land">Land</SelectItem>
            <SelectItem value="plot">Plot</SelectItem>
            <SelectItem value="house">House</SelectItem>
            <SelectItem value="apartment">Apartment</SelectItem>
            <SelectItem value="commercial">Commercial</SelectItem>
          </SelectContent>
        </Select>
        <Input
          placeholder="Size (e.g., 1/8 Acre, 50x100)"
          value={form.size}
          onChange={(e) => setForm((f) => ({ ...f, size: e.target.value }))}
        />
      </div>

      {/* Residential-only fields: bedrooms, bathrooms, features */}
      {showResidentialFields && (
        <div className="grid grid-cols-3 gap-4">
          <Input
            placeholder="Bathrooms"
            type="number"
            value={form.bathrooms}
            onChange={(e) => setForm((f) => ({ ...f, bathrooms: e.target.value }))}
          />
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-foreground">Description</span>
          <Button 
            type="button" 
            variant="ghost" 
            size="sm"
            onClick={generateDescription}
            disabled={generatingDescription}
          >
            <Sparkles className="h-4 w-4 mr-1" />
            {generatingDescription ? "Generating..." : "AI Generate"}
          </Button>
        </div>
        <Textarea
          placeholder="Property description..."
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          className="min-h-24"
        />
      </div>

      <section className="space-y-3 rounded-lg border p-4" aria-labelledby="property-seo-heading">
        <div>
          <h3 id="property-seo-heading" className="font-semibold">Search and sharing</h3>
          <p className="text-xs text-muted-foreground">These fields control the listing title and description shown in search and link previews.</p>
        </div>
        <Input aria-label="SEO title" placeholder="SEO title (optional)" value={form.seo_title} onChange={(e) => setForm((f) => ({ ...f, seo_title: e.target.value }))} maxLength={70} />
        <p className="text-xs text-muted-foreground">{form.seo_title.length}/70 characters</p>
        <Textarea aria-label="SEO description" placeholder="Search description (optional)" value={form.seo_description} onChange={(e) => setForm((f) => ({ ...f, seo_description: e.target.value }))} maxLength={170} rows={3} />
        <p className="text-xs text-muted-foreground">{form.seo_description.length}/170 characters</p>
        <Input aria-label="Custom property URL slug" placeholder="Custom URL slug (optional)" value={form.seo_slug} onChange={(e) => setForm((f) => ({ ...f, seo_slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-") }))} />
        <Input aria-label="Canonical URL" placeholder="Canonical URL (optional; same site only)" value={form.canonical_url} onChange={(e) => setForm((f) => ({ ...f, canonical_url: e.target.value }))} />
        <Input aria-label="Social sharing image URL" placeholder="Social sharing image URL (optional)" value={form.social_image} onChange={(e) => setForm((f) => ({ ...f, social_image: e.target.value }))} />
        <div className="rounded-md bg-muted/50 p-3 text-sm">
          <p className="font-medium">Search preview</p>
          <p className="mt-1 text-primary">{form.seo_title || `${form.title || "Property"} for ${form.listing_purpose === "rent" ? "Rent" : "Sale"} in ${form.location || "Kenya"} | Numero Ventures`}</p>
          <p className="text-xs text-muted-foreground">{form.seo_description || form.description || `Explore this ${form.property_type} ${form.listing_purpose === "rent" ? "for rent" : "for sale"} in ${form.location || "Kenya"}. Contact Numero Ventures for details.`}</p>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.noindex} onChange={(e) => setForm((f) => ({ ...f, noindex: e.target.checked }))} /> Keep this listing out of search results</label>
      </section>

      <div className="grid grid-cols-2 gap-4">
        <Input
          placeholder="Seller name"
          value={form.seller_name}
          onChange={(e) => setForm((f) => ({ ...f, seller_name: e.target.value }))}
        />
        <Input
          placeholder="Seller phone"
          value={form.seller_phone}
          onChange={(e) => setForm((f) => ({ ...f, seller_phone: e.target.value }))}
        />
      </div>

      {/* Location/Map Section */}
      <div className="border border-border rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <MapPin size={20} />
          Property Location
        </h3>

        <div className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="Search for a location..."
              value={locationSearch}
              onChange={(e) => setLocationSearch(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && searchLocation()}
              className="flex-1"
            />
            <Button
              type="button"
              onClick={searchLocation}
              variant="outline"
              size="sm"
            >
              Search
            </Button>
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              onClick={getCurrentLocation}
              variant="outline"
              size="sm"
              disabled={isLocating}
              className="flex items-center gap-2"
            >
              <Navigation size={16} />
              {isLocating ? "Getting Location..." : "Use My Location"}
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              placeholder="Latitude"
              type="number"
              step="any"
              value={form.latitude}
              onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))}
            />
            <Input
              placeholder="Longitude"
              type="number"
              step="any"
              value={form.longitude}
              onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))}
            />
          </div>

          {form.latitude && form.longitude && (
            <div className="text-sm text-muted-foreground">
              Coordinates: {parseFloat(form.latitude).toFixed(6)}, {parseFloat(form.longitude).toFixed(6)}
            </div>
          )}

          <div id="property-map" className="w-full h-64 rounded-lg border border-border"></div>
        </div>
      </div>

      {/* Image Upload Section */}
      <div className="border border-border rounded-lg p-4">
        <div className="flex items-center gap-6 mb-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              checked={useUpload}
              onChange={() => setUseUpload(true)}
              className="w-4 h-4"
            />
            <span className="text-sm font-medium text-foreground">Upload Images</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              checked={!useUpload}
              onChange={() => setUseUpload(false)}
              className="w-4 h-4"
            />
            <span className="text-sm font-medium text-foreground">Image URLs</span>
          </label>
        </div>

        {/* Existing Images (for editing) */}
        {existingImages.length > 0 && (
          <div className="mb-4">
            <p className="text-sm font-medium text-foreground mb-2">Current Images</p>
            <div className="grid grid-cols-4 gap-2">
              {existingImages.map((url, index) => (
                <div key={index} className="relative group">
                  <img
                    src={url}
                    alt={`Property ${index + 1}`}
                    className="w-full h-20 object-cover rounded-lg border border-border"
                  />
                  <button
                    type="button"
                    onClick={() => removeImage(index)}
                    className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {useUpload ? (
          <div className="space-y-4">
            <div className="border-2 border-dashed border-border rounded-lg p-6 text-center">
              <Upload className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  Drag and drop images here, or click to select
                </p>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                  id="image-upload"
                />
                <label htmlFor="image-upload">
                  <Button type="button" variant="outline" size="sm" asChild>
                    <span>Choose Images</span>
                  </Button>
                </label>
              </div>
              {uploadProgress && (
                <div className="mt-4">
                  <p className="text-xs text-muted-foreground">
                    {uploadProgress}
                  </p>
                </div>
              )}
            </div>

            {/* Image URLs textarea */}
            <Textarea
              placeholder="Or enter image URLs (one per line)"
              value={form.images}
              onChange={(e) => setForm((f) => ({ ...f, images: e.target.value }))}
              className="min-h-20"
            />
          </div>
        ) : (
          <Textarea
            placeholder="Enter image URLs (one per line)"
            value={form.images}
            onChange={(e) => setForm((f) => ({ ...f, images: e.target.value }))}
            className="min-h-20"
          />
        )}
      </div>

      {/* Video Upload Section */}
      <div className="border border-border rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Video size={20} />
          Property Videos
        </h3>

        <div className="space-y-4">
          <div className="border-2 border-dashed border-border rounded-lg p-6 text-center">
            <Video className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Drag and drop videos here, or click to select
              </p>
              <input
                type="file"
                multiple
                accept="video/*"
                onChange={handleVideoUpload}
                className="hidden"
                id="video-upload"
              />
              <label htmlFor="video-upload">
                <Button type="button" variant="outline" size="sm" asChild>
                  <span>Choose Videos</span>
                </Button>
              </label>
              <p className="mt-2 text-xs text-muted-foreground">Videos are resized and compressed to WebM before saving. Clips must be 45 seconds or shorter.</p>
            </div>
          </div>

          {/* Video URLs textarea */}
          <Textarea
            placeholder="Or enter video URLs (one per line)"
            value={form.videos}
            onChange={(e) => setForm((f) => ({ ...f, videos: e.target.value }))}
            className="min-h-20"
          />
        </div>
      </div>
    </div>
  );
};
