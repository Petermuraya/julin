import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, Bell, Building2, CalendarDays, CheckCircle2, Eye, FileText,
  Home, MapPin, MessageSquare, Plus, TrendingUp, Users, UserRound,
} from "lucide-react";
import {
  CartesianGrid, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import { backend } from "@/lib/backend";
import { useAuth } from "@/contexts/AuthContextValue";
import { normalizeImageUrl } from "@/lib/imageUtils";
import heroBanner from "@/assets/hero-property.jpg";
import type { Property } from "@/types/property";

type DashboardListing = Pick<Property, "id" | "title" | "location" | "price" | "status" | "images" | "created_at" | "bedrooms" | "bathrooms" | "listing_purpose"> & {
  property_type?: string;
};
type DashboardLead = { id: string; buyer_name?: string; property_id?: string; message?: string; created_at?: string };
type DashboardSubmission = { id: string; title: string; location?: string; status?: string; created_at?: string };
type PageView = { id: string; path?: string; created_at: string };
type Activity = { id: string; kind: "listing" | "lead" | "submission"; title: string; detail: string; created_at: string };

const money = (value?: number | null) => `KES ${Number(value || 0).toLocaleString("en-KE")}`;
const initials = (value: string) => value.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
const shortTime = (value?: string) => {
  if (!value) return "Recently";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000));
  if (minutes < 60) return `${Math.max(1, minutes)}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days < 7 ? `${days}d ago` : date.toLocaleDateString("en-KE", { day: "numeric", month: "short" });
};

function buildMonthlySeries(views: PageView[], leads: DashboardLead[]) {
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return { key, month: date.toLocaleDateString("en", { month: "short" }), views: 0, leads: 0 };
  });
  const monthByKey = new Map(months.map((month) => [month.key, month]));
  views.forEach((view) => {
    const month = monthByKey.get(view.created_at.slice(0, 7));
    if (month) month.views += 1;
  });
  leads.forEach((lead) => {
    if (!lead.created_at) return;
    const month = monthByKey.get(lead.created_at.slice(0, 7));
    if (month) month.leads += 1;
  });
  return months;
}

const AdminDashboard = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({ properties: 0, leads: 0, views: 0, active: 0 });
  const [properties, setProperties] = useState<DashboardListing[]>([]);
  const [leads, setLeads] = useState<DashboardLead[]>([]);
  const [submissions, setSubmissions] = useState<DashboardSubmission[]>([]);
  const [views, setViews] = useState<PageView[]>([]);

  useEffect(() => {
    let cancelled = false;
    const loadDashboard = async () => {
      setLoading(true);
      const since = new Date();
      since.setDate(1);
      since.setMonth(since.getMonth() - 5);
      since.setHours(0, 0, 0, 0);
      try {
        const [propertyCount, activeCount, leadCount, propertyRows, leadRows, submissionRows, viewCount, viewRows] = await Promise.all([
          backend.from("properties").select("id", { count: "exact" }),
          backend.from("properties").select("id", { count: "exact" }).eq("status", "available"),
          backend.from("buyer_inquiries").select("id", { count: "exact" }),
          backend.from("properties").select("id,title,location,price,status,images,created_at,bedrooms,bathrooms,listing_purpose,property_type").order("created_at", { ascending: false }).limit(8),
          backend.from("buyer_inquiries").select("id,buyer_name,property_id,message,created_at").order("created_at", { ascending: false }).limit(1000),
          backend.from("property_submissions").select("id,title,location,status,created_at").order("created_at", { ascending: false }).limit(6),
          backend.from("page_views").select("id", { count: "exact" }).gte("created_at", since.toISOString()),
          backend.from("page_views").select("id,path,created_at").gte("created_at", since.toISOString()).order("created_at", { ascending: false }).limit(1000),
        ]);
        if (cancelled) return;
        setCounts({ properties: propertyCount.count ?? 0, leads: leadCount.count ?? 0, active: activeCount.count ?? 0, views: viewCount.count ?? viewRows.data?.length ?? 0 });
        setProperties((propertyRows.data || []) as DashboardListing[]);
        setLeads((leadRows.data || []) as DashboardLead[]);
        setSubmissions((submissionRows.data || []) as DashboardSubmission[]);
        setViews((viewRows.data || []) as PageView[]);
      } catch (error) {
        console.error("Could not load dashboard data:", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadDashboard();
    return () => { cancelled = true; };
  }, []);

  const monthlySeries = useMemo(() => buildMonthlySeries(views, leads), [views, leads]);
  const activities = useMemo<Activity[]>(() => [
    ...properties.map((property) => ({ id: `property-${property.id}`, kind: "listing" as const, title: "New property listed", detail: property.title, created_at: property.created_at })),
    ...leads.map((lead) => ({ id: `lead-${lead.id}`, kind: "lead" as const, title: "New lead received", detail: lead.buyer_name || "Website enquiry", created_at: lead.created_at || "" })),
    ...submissions.map((submission) => ({ id: `submission-${submission.id}`, kind: "submission" as const, title: "Listing submitted", detail: submission.title, created_at: submission.created_at || "" })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5), [properties, leads, submissions]);

  const topLocation = useMemo(() => {
    const groups = new Map<string, number>();
    properties.forEach((property) => {
      const parts = property.location?.split(",") || [];
      const location = parts[parts.length - 1]?.trim() || property.location || "Unspecified";
      groups.set(location, (groups.get(location) || 0) + 1);
    });
    return [...groups.entries()].sort((a, b) => b[1] - a[1])[0];
  }, [properties]);

  const displayName = user?.full_name?.trim() || user?.email?.split("@")[0] || "there";
  const metricCards = [
    { label: "Total Properties", value: counts.properties, icon: Home, tone: "rose", note: "All listings" },
    { label: "Total Leads", value: counts.leads, icon: Users, tone: "blue", note: "Buyer enquiries" },
    { label: "Total Views", value: counts.views, icon: Eye, tone: "amber", note: "Last 6 months" },
    { label: "Active Listings", value: counts.active, icon: Building2, tone: "green", note: "Available now" },
  ];

  return (
    <div className="space-y-5 pb-4 text-[#10234a]">
      <header className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <img src="/numero-ventures-logo.webp" alt="Numero Ventures LTD" className="h-11 w-11 rounded-full object-contain ring-1 ring-slate-200 md:hidden" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Numero Ventures LTD</p>
            <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">Dashboard</h1>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <Link to="/staff/submissions" aria-label="Open submissions and notifications" className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-[#10234a] shadow-sm">
            <Bell className="h-4 w-4" />
            {submissions.length > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#c51625] ring-2 ring-white" />}
          </Link>
          <Link to="/staff/profile" className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1.5 pl-1.5 pr-3 shadow-sm hover:bg-slate-50">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#10234a] text-xs font-semibold text-white">{initials(displayName)}</span>
            <span className="hidden max-w-36 truncate text-sm font-semibold sm:inline">{displayName}</span>
            <UserRound className="hidden h-4 w-4 text-slate-400 sm:block" />
          </Link>
        </div>
      </header>

      <section className="relative isolate overflow-hidden rounded-2xl bg-[#dce8fb] shadow-sm">
        <img src={heroBanner} alt="Modern home in the Numero Ventures property collection" className="absolute inset-0 h-full w-full object-cover object-center" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#edf3ff]/95 via-[#edf3ff]/75 to-[#10234a]/5" />
        <div className="relative max-w-2xl px-6 py-8 sm:px-8 sm:py-10 lg:py-11">
          <h2 className="text-3xl font-bold leading-tight tracking-tight text-[#10234a] sm:text-4xl">Welcome back, {displayName.split(" ")[0]}!</h2>
        </div>
      </section>

      <section aria-label="Business metrics" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metricCards.map(({ label, value, icon: Icon, tone, note }) => {
          const tones: Record<string, string> = {
            rose: "bg-rose-100 text-[#c51625]",
            blue: "bg-blue-100 text-blue-700",
            amber: "bg-amber-100 text-amber-600",
            green: "bg-emerald-100 text-emerald-600",
          };
          return (
            <article key={label} className="flex min-w-0 items-center gap-3 rounded-xl border border-[#e3eaf8] bg-white p-4 shadow-sm sm:p-5">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${tones[tone]}`}><Icon className="h-5 w-5" /></span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-500 sm:text-sm">{label}</p>
                <p className="mt-0.5 text-2xl font-bold leading-none text-[#10234a]">{loading ? "—" : value.toLocaleString("en-KE")}</p>
                <p className="mt-1 text-[11px] text-slate-500">{note}</p>
              </div>
            </article>
          );
        })}
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1.65fr_1fr]">
        <article className="min-w-0 rounded-xl border border-[#e3eaf8] bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold sm:text-lg">Performance Overview</h2>
              <p className="text-xs text-slate-500">Website views and incoming leads</p>
            </div>
            <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600">Last 6 months</span>
          </div>
          <div className="mb-2 flex items-center gap-4 text-xs font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#123f91]" />Views</span>
            <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#c51625]" />Leads</span>
          </div>
          <div className="h-56 w-full sm:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlySeries} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#e8eef8" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 10 }} width={42} />
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: "#e3eaf8", fontSize: 12 }} />
                <Line type="monotone" dataKey="views" name="Views" stroke="#123f91" strokeWidth={2.5} dot={{ r: 3, fill: "#123f91" }} activeDot={{ r: 5 }} />
                <Line type="monotone" dataKey="leads" name="Leads" stroke="#c51625" strokeWidth={2.5} dot={{ r: 3, fill: "#c51625" }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="min-w-0 rounded-xl border border-[#e3eaf8] bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div><h2 className="text-base font-bold sm:text-lg">Property Insights</h2><p className="text-xs text-slate-500">From your current listings</p></div>
            <TrendingUp className="h-5 w-5 text-[#123f91]" />
          </div>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              {properties[0]?.images?.[0] ? <img src={normalizeImageUrl(properties[0].images[0])} alt="" className="h-14 w-16 rounded-lg object-cover" /> : <span className="flex h-14 w-16 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Building2 className="h-5 w-5" /></span>}
              <div className="min-w-0 flex-1"><p className="text-[11px] text-slate-500">Latest Listing</p><p className="truncate text-sm font-semibold">{properties[0]?.title || "No listings yet"}</p><p className="text-xs text-slate-500">{properties[0] ? money(properties[0].price) : "Add your first property"}</p></div>
            </div>
            <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-[#c51625]"><MapPin className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1"><p className="text-[11px] text-slate-500">Most Listed Location</p><p className="truncate text-sm font-semibold">{topLocation?.[0] || "No location data"}</p></div>
              <span className="text-sm font-bold text-[#10234a]">{topLocation?.[1] ?? 0}</span>
            </div>
            <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><MessageSquare className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1"><p className="text-[11px] text-slate-500">Most Recent Lead</p><p className="truncate text-sm font-semibold">{leads[0]?.buyer_name || "No enquiries yet"}</p></div>
              <Link to="/staff/inquiries" className="text-xs font-semibold text-blue-700 hover:underline">View</Link>
            </div>
          </div>
        </article>
      </section>

      <section className="rounded-xl border border-[#e3eaf8] bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><h2 className="text-base font-bold sm:text-lg">Recent Listings</h2><p className="text-xs text-slate-500">Recently added to your portfolio</p></div>
          <Link to="/staff/properties" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-blue-700 hover:underline sm:text-sm">View all <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {loading ? <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[0, 1, 2, 3].map((item) => <div key={item} className="h-48 animate-pulse rounded-xl bg-slate-100" />)}</div> : properties.length === 0 ? <p className="rounded-lg bg-slate-50 p-8 text-center text-sm text-slate-500">Your listings will appear here when added.</p> : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {properties.slice(0, 4).map((property) => (
              <Link key={property.id} to="/staff/properties" className="group min-w-0 overflow-hidden rounded-xl border border-slate-200 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="relative h-32 bg-slate-100">
                  {property.images?.[0] && <img src={normalizeImageUrl(property.images[0])} alt={property.title} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-[1.02]" />}
                  <span className={`absolute left-2 top-2 rounded-full px-2.5 py-1 text-[10px] font-semibold text-white ${property.listing_purpose === "rent" ? "bg-[#10234a]" : "bg-[#c51625]"}`}>{property.listing_purpose === "rent" ? "For Rent" : "For Sale"}</span>
                </div>
                <div className="p-3">
                  <h3 className="truncate text-sm font-semibold text-[#10234a]">{property.title}</h3>
                  <p className="mt-1 truncate text-sm font-bold">{money(property.price)}{property.listing_purpose === "rent" ? "/mo" : ""}</p>
                  <div className="mt-2 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{property.location || "Location not set"}</span></div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_1fr_.82fr]">
        <article className="rounded-xl border border-[#e3eaf8] bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex items-center justify-between"><div><h2 className="text-base font-bold">Recent Activity</h2><p className="text-xs text-slate-500">Latest updates across your account</p></div><CalendarDays className="h-4 w-4 text-slate-400" /></div>
          {activities.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">New activity will appear here.</p> : <div className="divide-y divide-slate-100">{activities.map((activity) => {
            const Icon = activity.kind === "listing" ? Home : activity.kind === "lead" ? MessageSquare : FileText;
            const iconTone = activity.kind === "listing" ? "bg-rose-50 text-[#c51625]" : activity.kind === "lead" ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-700";
            return <div key={activity.id} className="flex items-center gap-3 py-3 first:pt-1 last:pb-1"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${iconTone}`}><Icon className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="text-xs font-semibold sm:text-sm">{activity.title}</p><p className="truncate text-xs text-slate-500">{activity.detail}</p></div><time className="shrink-0 text-[10px] text-slate-500 sm:text-xs">{shortTime(activity.created_at)}</time></div>;
          })}</div>}
        </article>

        <article className="rounded-xl border border-[#e3eaf8] bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-1 text-base font-bold">Quick Actions</h2><p className="mb-4 text-xs text-slate-500">Get straight to what needs attention.</p>
          <div className="grid grid-cols-2 gap-2.5">
            <Link to="/staff/properties" className="flex min-h-24 flex-col items-center justify-center rounded-xl bg-[#b51220] p-3 text-center text-white transition hover:bg-[#99101b]"><Plus className="mb-1 h-5 w-5" /><span className="text-xs font-semibold">Add Property</span><span className="mt-0.5 text-[10px] text-white/80">Create a listing</span></Link>
            <Link to="/staff/analytics" className="flex min-h-24 flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-3 text-center transition hover:bg-blue-50"><TrendingUp className="mb-1 h-5 w-5 text-blue-800" /><span className="text-xs font-semibold">View Analytics</span><span className="mt-0.5 text-[10px] text-slate-500">Track performance</span></Link>
            <Link to="/staff/properties" className="flex min-h-24 flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-3 text-center transition hover:bg-blue-50"><Building2 className="mb-1 h-5 w-5 text-blue-800" /><span className="text-xs font-semibold">Manage Listings</span><span className="mt-0.5 text-[10px] text-slate-500">Edit your properties</span></Link>
            <Link to="/staff/submissions" className="flex min-h-24 flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-3 text-center transition hover:bg-blue-50"><CheckCircle2 className="mb-1 h-5 w-5 text-blue-800" /><span className="text-xs font-semibold">Submissions</span><span className="mt-0.5 text-[10px] text-slate-500">Review new listings</span></Link>
          </div>
        </article>

        <aside className="relative flex min-h-60 flex-col justify-center overflow-hidden rounded-xl bg-[#10234a] p-5 text-white shadow-sm sm:p-6">
          <div className="absolute -right-10 -top-12 h-44 w-44 rounded-full bg-[#c51625]/20 blur-2xl" />
          <div className="relative"><TrendingUp className="mb-4 h-7 w-7 text-amber-300" /><h2 className="text-xl font-bold leading-tight">Grow your property business</h2><p className="mt-2 text-sm text-blue-100">Stay on top of enquiries and keep your listings up to date.</p><Link to="/staff/inquiries" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-amber-300 px-3.5 py-2 text-xs font-bold text-[#10234a] hover:bg-amber-200">Review leads <ArrowRight className="h-4 w-4" /></Link></div>
          <div className="absolute -bottom-8 -right-5 h-24 w-40 rotate-[-12deg] rounded-full border-t-8 border-[#c51625]/80" />
        </aside>
      </section>
    </div>
  );
};

export default AdminDashboard;
