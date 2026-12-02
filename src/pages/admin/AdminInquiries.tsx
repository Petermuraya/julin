import { useEffect, useState } from "react";
import { backend } from "@/lib/backend";
import { toast } from "@/components/ui/use-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Phone, Search } from "lucide-react";

type Inquiry = {
  id: string;
  buyer_name: string;
  buyer_phone: string;
  buyer_email?: string | null;
  property_id?: string | null;
  message?: string | null;
  lead_status?: "hot" | "warm" | "cold" | null;
  stage?: string | null;
  source?: string | null;
  priority?: string | null;
  next_follow_up?: string | null;
  notes?: string | null;
  assigned_to?: string | null;
  created_at?: string | null;
};

type StaffMember = { user_id: string; full_name: string | null };

import Reveal from "@/components/ui/Reveal";

const AdminInquiries = () => {
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [stageFilter, setStageFilter] = useState("all");
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newLead, setNewLead] = useState({ name: "", phone: "", email: "", message: "", source: "Phone call" });
  const stages = ["New", "Contacted", "Qualified", "Viewing Scheduled", "Offer / Negotiation", "Closed Won", "Closed Lost", "On Hold", "Unresponsive", "Not Qualified"];

  const filteredInquiries = inquiries.filter((i) => {
    const matchesSearch = `${i.buyer_name} ${i.buyer_phone} ${i.buyer_email || ""} ${i.message || ""}`.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch && (stageFilter === "all" || (i.stage || "New") === stageFilter);
  });

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [leadsResult, staffResult] = await Promise.all([
        backend.from("buyer_inquiries").select("*").is("archived_at", null).order("created_at", { ascending: false }),
        backend.from("profiles").select("user_id,full_name").order("full_name"),
      ]);
      const { data, error } = leadsResult;
      if (error) console.error(error);
      setInquiries((data || []) as Inquiry[]);
      if (!staffResult.error) setStaff(staffResult.data || []);
      setLoading(false);
    };
    load();
  }, []);

  const updateLead = async (id: string, status: "hot" | "warm" | "cold") => {
    try {
      const { error } = await backend.from("buyer_inquiries").update({ lead_status: status }).eq("id", id);
      if (error) throw error;
      setInquiries((q) => q.map((x) => (x.id === id ? { ...x, lead_status: status } : x)));
      toast({ title: "Priority updated", description: `Lead marked ${status}.` });
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : String(err);
      toast({ title: "Error", description: message || "Failed to update lead status", variant: "destructive" });
    }
  };

  const updateStage = async (lead: Inquiry, stage: string) => {
    const previousStage = lead.stage || "New";
    const { error } = await backend.from("buyer_inquiries").update({ stage }).eq("id", lead.id);
    if (error) {
      toast({ title: "Could not update stage", description: error.message, variant: "destructive" });
      return;
    }
    setInquiries((rows) => rows.map((row) => row.id === lead.id ? { ...row, stage } : row));
    const { error: activityError } = await backend.from("lead_activities").insert({ inquiry_id: lead.id, activity_type: "stage_changed", summary: `Stage changed from ${previousStage} to ${stage}` });
    if (activityError) console.warn("Lead stage saved, but its activity could not be recorded", activityError);
  };

  const assignLead = async (lead: Inquiry, value: string) => {
    const assignedTo = value === "unassigned" ? null : value;
    const { error } = await backend.from("buyer_inquiries").update({ assigned_to: assignedTo }).eq("id", lead.id);
    if (error) {
      toast({ title: "Assignment failed", description: error.message, variant: "destructive" });
      return;
    }
    setInquiries((rows) => rows.map((row) => row.id === lead.id ? { ...row, assigned_to: assignedTo } : row));
    const assignee = staff.find((person) => person.user_id === assignedTo)?.full_name || "Unassigned";
    const { error: activityError } = await backend.from("lead_activities").insert({ inquiry_id: lead.id, activity_type: "assignment", summary: `Lead assigned to ${assignee}` });
    if (activityError) console.warn("Lead assignment saved, but its activity could not be recorded", activityError);
  };

  const createLead = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreating(true);
    const { data, error } = await backend.from("buyer_inquiries").insert({
      buyer_name: newLead.name.trim(),
      buyer_phone: newLead.phone.trim(),
      buyer_email: newLead.email.trim() || null,
      message: newLead.message.trim() || null,
      property_id: null,
      stage: "New",
      source: newLead.source,
    }).select().single();
    setCreating(false);
    if (error) {
      toast({ title: "Could not create lead", description: error.message, variant: "destructive" });
      return;
    }
    setInquiries((rows) => [data as Inquiry, ...rows]);
    setNewLead({ name: "", phone: "", email: "", message: "", source: "Phone call" });
    setShowCreate(false);
    toast({ title: "Lead created", description: "The enquiry was added to the New stage." });
  };

  return (
    <Reveal>
      <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Leads</h1>
        <p className="text-slate-600 dark:text-slate-400 mt-1">Manage enquiries through the sales pipeline and prioritize follow-up.</p>
      </div>

      <div className="flex justify-end"><Button onClick={() => setShowCreate((shown) => !shown)}>{showCreate ? "Cancel" : "Add lead"}</Button></div>
      {showCreate && <form onSubmit={createLead} className="grid gap-3 rounded-lg border bg-white p-5 shadow-sm dark:bg-slate-800 sm:grid-cols-2">
        <Input required minLength={2} placeholder="Full name" value={newLead.name} onChange={(event) => setNewLead({ ...newLead, name: event.target.value })} />
        <Input required placeholder="Phone number" value={newLead.phone} onChange={(event) => setNewLead({ ...newLead, phone: event.target.value })} />
        <Input type="email" placeholder="Email (optional)" value={newLead.email} onChange={(event) => setNewLead({ ...newLead, email: event.target.value })} />
        <Select value={newLead.source} onValueChange={(source) => setNewLead({ ...newLead, source })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["Phone call", "Walk-in", "Referral", "Social media", "Property portal", "WhatsApp", "Paid advertisement", "Manual entry"].map((source) => <SelectItem key={source} value={source}>{source}</SelectItem>)}</SelectContent></Select>
        <Input className="sm:col-span-2" placeholder="Enquiry notes" value={newLead.message} onChange={(event) => setNewLead({ ...newLead, message: event.target.value })} />
        <div className="sm:col-span-2 flex justify-end"><Button type="submit" disabled={creating}>{creating ? "Saving…" : "Create lead"}</Button></div>
      </form>}

      {/* Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1"><Search className="absolute left-3 top-3 text-slate-400" size={20} /><Input
          placeholder="Search by name, phone, or message..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10 py-2 h-10"
        /></div>
        <Select value={stageFilter} onValueChange={setStageFilter}>
          <SelectTrigger className="sm:w-56"><SelectValue placeholder="All pipeline stages" /></SelectTrigger>
          <SelectContent><SelectItem value="all">All stages</SelectItem>{stages.map((stage) => <SelectItem key={stage} value={stage}>{stage}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {/* Inquiries Table */}
      <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center">
            <div className="animate-spin inline-block w-8 h-8 border-4 border-slate-300 border-t-blue-600 rounded-full"></div>
            <p className="mt-2 text-slate-600 dark:text-slate-400">Loading inquiries...</p>
          </div>
        ) : filteredInquiries.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-slate-600 dark:text-slate-400 text-lg">
              {searchQuery ? "No inquiries found matching your search" : "No inquiries yet"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 dark:bg-slate-700 border-b border-slate-200 dark:border-slate-600">
                <tr>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900 dark:text-white">
                    Buyer
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900 dark:text-white">
                    Contact
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900 dark:text-white">
                    Message
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900 dark:text-white">
                    Lead Status
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900 dark:text-white">Pipeline Stage</th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900 dark:text-white">Assigned agent</th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900 dark:text-white">Source</th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900 dark:text-white">
                    Date
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {filteredInquiries.map((i) => (
                  <tr
                    key={i.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900 dark:text-white">{i.buyer_name}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                          <Phone size={16} />
                          <a href={`tel:${i.buyer_phone}`} className="hover:text-blue-600 dark:hover:text-blue-400">
                            {i.buyer_phone}
                          </a>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xs truncate">
                        {(i.message || "").slice(0, 50)}
                        {(i.message || "").length > 50 ? "..." : ""}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <Select
                        value={i.lead_status || "warm"}
                        onValueChange={(v) => updateLead(i.id, v as "hot" | "warm" | "cold")}
                      >
                        <SelectTrigger className="w-32 h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="hot">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 bg-red-500 rounded-full"></span>
                              Hot
                            </div>
                          </SelectItem>
                          <SelectItem value="warm">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 bg-orange-500 rounded-full"></span>
                              Warm
                            </div>
                          </SelectItem>
                          <SelectItem value="cold">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                              Cold
                            </div>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="px-6 py-4 min-w-52">
                      <Select value={i.stage || "New"} onValueChange={(stage) => updateStage(i, stage)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{stages.map((stage) => <SelectItem key={stage} value={stage}>{stage}</SelectItem>)}</SelectContent>
                      </Select>
                    </td>
                    <td className="px-6 py-4 min-w-48">
                      <Select value={i.assigned_to || "unassigned"} onValueChange={(value) => assignLead(i, value)}>
                        <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                        <SelectContent><SelectItem value="unassigned">Unassigned</SelectItem>{staff.map((person) => <SelectItem key={person.user_id} value={person.user_id}>{person.full_name || "Team member"}</SelectItem>)}</SelectContent>
                      </Select>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">{i.source || "Website enquiry"}</td>
                    <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">
                      {i.created_at ? new Date(i.created_at).toLocaleDateString() : "Not provided"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {!loading && filteredInquiries.length > 0 && <p className="text-sm text-slate-500">Showing {filteredInquiries.length} of {inquiries.length} leads</p>}
      </div>
    </Reveal>
  );
};

export default AdminInquiries;
