import { describe, expect, it } from "vitest";
import worker from "../server/worker.mjs";

type RecordRow = { id: string; payload: string; created_at: string; updated_at: string };
function mockD1(records: RecordRow[]) {
  return {
    prepare(sql: string) {
      let args: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) { args = values; return statement; },
        async all() {
          if (sql.includes("FROM records")) return { results: records };
          return { results: [] };
        },
        async first() { return null; },
        async run() { return { success: true }; },
      };
      return statement;
    },
  };
}

const property = {
  id: "property-12345678", title: "Test Villa", location: "Nairobi", status: "available",
  seller_phone: "+254700000000", internal_notes: "confidential", price: 1000000,
  property_type: "house", description: "A public description", images: [], is_demo: false,
  seo_slug: "test-villa-nairobi-property-12345678",
};
const records: RecordRow[] = [
  { id: property.id, payload: JSON.stringify(property), created_at: "2026-01-01", updated_at: "2026-01-01" },
];
const env = { DB: mockD1(records), PUBLIC_SITE_URL: "https://example.test" };

describe("public API security boundaries", () => {
  it("only returns the public property field allowlist", async () => {
    const response = await worker.request("/api/data/properties", {}, env);
    expect(response.status).toBe(200);
    const json = await response.json() as { data: Record<string, unknown>[] };
    expect(json.data[0]).toHaveProperty("title", "Test Villa");
    expect(json.data[0]).not.toHaveProperty("seller_phone");
    expect(json.data[0]).not.toHaveProperty("internal_notes");
  });

  it("does not allow anonymous property mutations", async () => {
    const response = await worker.request("/api/data/properties", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Injected listing", status: "available" }),
    }, env);
    expect(response.status).toBe(401);
  });

  it("does not expose unpublished or demo listings through detail lookup", async () => {
    const hiddenEnv = { DB: mockD1([{ ...records[0], payload: JSON.stringify({ ...property, is_demo: true }) }]), PUBLIC_SITE_URL: "https://example.test" };
    const response = await worker.request(`/api/public/properties/${property.seo_slug}`, {}, hiddenEnv);
    expect(response.status).toBe(404);
  });

  it("adds browser security headers to API responses", async () => {
    const response = await worker.request("/api/health", {}, env);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  });
});
