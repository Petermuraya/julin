import { useEffect, useMemo, useState } from "react";
import { KeyRound, Plus, Save, ShieldCheck, UserRound, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { backend, type ManagedUser, type ManagedUserInput, type StaffRole } from "@/lib/backend";
import { useAuth } from "@/contexts/AuthContextValue";

const roleOptions: Array<{ value: StaffRole; label: string; description: string; permissions: string[] }> = [
  { value: "admin", label: "Administrator", description: "Full system access, user management, settings, team, and all content.", permissions: ["Dashboard", "Listings", "Leads", "Analytics", "Submissions", "Blogs", "Chats", "Team", "Settings", "Users"] },
  { value: "sales_manager", label: "Sales Manager", description: "Manage listings, leads, submissions, chats, and performance analytics.", permissions: ["Dashboard", "Listings", "Leads", "Analytics", "Submissions", "Chats"] },
  { value: "sales_agent", label: "Sales Agent", description: "Work assigned leads and maintain a personal staff profile.", permissions: ["Assigned leads", "Profile"] },
  { value: "listing_manager", label: "Listing Manager", description: "Create and update listings, review submissions, view leads, and see analytics.", permissions: ["Dashboard", "Listings", "Submissions", "Leads", "Analytics"] },
  { value: "marketing_manager", label: "Marketing Manager", description: "Manage blog content, review listing data and leads, and view analytics.", permissions: ["Dashboard", "Listings view", "Leads view", "Blogs", "Analytics"] },
  { value: "content_manager", label: "Content Manager", description: "Manage blog content and update a personal staff profile.", permissions: ["Blogs", "Profile"] },
];

type Draft = { role: StaffRole; active: boolean };
const initialNewUser: ManagedUserInput = { email: "", full_name: "", phone: "", role: "sales_agent", password: "" };

const AdminUsers = () => {
  const { user } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newUser, setNewUser] = useState<ManagedUserInput>(initialNewUser);
  const [passwordTarget, setPasswordTarget] = useState<ManagedUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    const result = await backend.admin.users.list();
    if (result.error) toast({ title: "Could not load users", description: result.error.message, variant: "destructive" });
    else {
      const rows = result.data || [];
      setUsers(rows);
      setDrafts(Object.fromEntries(rows.map((row) => [row.id, { role: row.role, active: row.active }])));
    }
    setLoading(false);
  };

  useEffect(() => { void loadUsers(); }, []);

  const activeAdmins = useMemo(() => users.filter((account) => account.active && account.role === "admin").length, [users]);

  const saveAccess = async (account: ManagedUser) => {
    const draft = drafts[account.id];
    if (!draft) return;
    setSavingId(account.id);
    const result = await backend.admin.users.update(account.id, draft);
    if (result.error) toast({ title: "Could not update access", description: result.error.message, variant: "destructive" });
    else {
      const updated = result.data!;
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item));
      setDrafts((current) => ({ ...current, [updated.id]: { role: updated.role, active: updated.active } }));
      toast({ title: "Access updated", description: `${updated.full_name}'s role and account status were saved.` });
    }
    setSavingId(null);
  };

  const createUser = async () => {
    setCreating(true);
    const result = await backend.admin.users.create(newUser);
    if (result.error) {
      toast({ title: "Could not create account", description: result.error.message, variant: "destructive" });
    } else {
      const created = result.data!;
      setUsers((current) => [created, ...current]);
      setDrafts((current) => ({ ...current, [created.id]: { role: created.role, active: created.active } }));
      setCreateOpen(false);
      setNewUser(initialNewUser);
      toast({ title: "Staff account created", description: `The account for ${created.email} is ready.` });
    }
    setCreating(false);
  };

  const resetPassword = async () => {
    if (!passwordTarget) return;
    setSavingPassword(true);
    const result = await backend.admin.users.update(passwordTarget.id, { password: newPassword });
    if (result.error) toast({ title: "Could not reset password", description: result.error.message, variant: "destructive" });
    else {
      setPasswordTarget(null);
      setNewPassword("");
      toast({ title: "Password reset", description: "The user will need to sign in again with the new password." });
    }
    setSavingPassword(false);
  };

  const getRole = (role: StaffRole) => roleOptions.find((option) => option.value === role) || roleOptions[2];

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#b51220]">Administration</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#10234a]">Users &amp; Access</h1>
          <p className="mt-1 text-sm text-slate-600">Create staff accounts and control access through assigned roles.</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="bg-[#b51220] text-white hover:bg-[#99101b]"><Plus className="mr-2 h-4 w-4" />Add staff user</Button>
      </header>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg text-[#10234a]"><Users className="h-5 w-5 text-[#b51220]" />Staff accounts</CardTitle>
            <CardDescription>Role and active status changes take effect on the next request. Disabled users cannot sign in.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? <div className="space-y-3">{[0, 1, 2].map((item) => <div key={item} className="h-20 animate-pulse rounded-lg bg-slate-100" />)}</div> : users.length === 0 ? <p className="rounded-lg bg-slate-50 p-8 text-center text-sm text-slate-500">No staff accounts found.</p> : (
              <div className="space-y-3">
                {users.map((account) => {
                  const draft = drafts[account.id] || { role: account.role, active: account.active };
                  const roleInfo = getRole(draft.role);
                  const dirty = draft.role !== account.role || draft.active !== account.active;
                  const isLastAdmin = account.role === "admin" && account.active && activeAdmins <= 1;
                  return (
                    <article key={account.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-800"><UserRound className="h-5 w-5" /></span>
                          <div className="min-w-0"><p className="truncate font-semibold text-[#10234a]">{account.full_name}</p><p className="truncate text-sm text-slate-500">{account.email}</p></div>
                        </div>
                        <Badge variant={draft.active ? "secondary" : "outline"} className={draft.active ? "bg-emerald-50 text-emerald-700" : "text-slate-500"}>{draft.active ? "Active" : "Disabled"}</Badge>
                      </div>
                      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(170px,1fr)_minmax(160px,1fr)_auto] sm:items-end">
                        <div className="space-y-1.5"><Label>Role</Label><Select value={draft.role} onValueChange={(role) => setDrafts((current) => ({ ...current, [account.id]: { ...draft, role: role as StaffRole } }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{roleOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select></div>
                        <div className="space-y-1.5"><Label>Account status</Label><Select value={draft.active ? "active" : "disabled"} onValueChange={(value) => setDrafts((current) => ({ ...current, [account.id]: { ...draft, active: value === "active" } }))} disabled={isLastAdmin}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="disabled">Disabled</SelectItem></SelectContent></Select></div>
                        <Button variant="outline" disabled={!dirty || savingId === account.id} onClick={() => void saveAccess(account)}><Save className="mr-2 h-4 w-4" />{savingId === account.id ? "Saving" : "Save access"}</Button>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                        <div className="flex min-w-0 flex-wrap gap-1.5">{roleInfo.permissions.map((permission) => <Badge key={permission} variant="outline" className="bg-slate-50 text-[10px] font-medium text-slate-600">{permission}</Badge>)}</div>
                        {account.id !== user?.id && <Button type="button" variant="ghost" size="sm" className="shrink-0 text-slate-600" onClick={() => { setPasswordTarget(account); setNewPassword(""); }}><KeyRound className="mr-1.5 h-4 w-4" />Reset password</Button>}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="h-fit border-slate-200 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg text-[#10234a]"><ShieldCheck className="h-5 w-5 text-[#b51220]" />Role access</CardTitle>
            <CardDescription>Roles determine both visible staff sections and backend permissions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {roleOptions.map((role) => <div key={role.value} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"><div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-[#10234a]">{role.label}</p><span className="text-xs text-slate-400">{role.permissions.length} areas</span></div><p className="mt-1 text-xs leading-relaxed text-slate-600">{role.description}</p></div>)}
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">There are {activeAdmins} active administrator{activeAdmins === 1 ? "" : "s"}. The last active administrator cannot be disabled or reassigned.</p>
          </CardContent>
        </Card>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create a staff account</DialogTitle><DialogDescription>Choose a role and set an initial password of at least 12 characters.</DialogDescription></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5"><Label htmlFor="new-user-name">Full name</Label><Input id="new-user-name" value={newUser.full_name} onChange={(event) => setNewUser((current) => ({ ...current, full_name: event.target.value }))} autoComplete="name" /></div>
            <div className="space-y-1.5"><Label htmlFor="new-user-email">Email</Label><Input id="new-user-email" type="email" value={newUser.email} onChange={(event) => setNewUser((current) => ({ ...current, email: event.target.value }))} autoComplete="email" /></div>
            <div className="space-y-1.5"><Label htmlFor="new-user-phone">Phone (optional)</Label><Input id="new-user-phone" type="tel" value={newUser.phone || ""} onChange={(event) => setNewUser((current) => ({ ...current, phone: event.target.value }))} autoComplete="tel" /></div>
            <div className="space-y-1.5"><Label>Role</Label><Select value={newUser.role} onValueChange={(role) => setNewUser((current) => ({ ...current, role: role as StaffRole }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{roleOptions.map((role) => <SelectItem key={role.value} value={role.value}>{role.label}</SelectItem>)}</SelectContent></Select><p className="text-xs text-slate-500">{roleOptions.find((role) => role.value === newUser.role)?.description}</p></div>
            <div className="space-y-1.5"><Label htmlFor="new-user-password">Initial password</Label><Input id="new-user-password" type="password" minLength={12} value={newUser.password} onChange={(event) => setNewUser((current) => ({ ...current, password: event.target.value }))} autoComplete="new-password" /><p className="text-xs text-slate-500">Share the initial password with the team member securely.</p></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button onClick={() => void createUser()} disabled={creating || !newUser.email || !newUser.full_name || newUser.password.length < 12} className="bg-[#b51220] text-white hover:bg-[#99101b]">{creating ? "Creating…" : "Create account"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!passwordTarget} onOpenChange={(open) => { if (!open) { setPasswordTarget(null); setNewPassword(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Reset password</DialogTitle><DialogDescription>Set a new password for {passwordTarget?.email}. Their current sessions will be ended.</DialogDescription></DialogHeader>
          <div className="space-y-1.5 py-2"><Label htmlFor="reset-user-password">New password</Label><Input id="reset-user-password" type="password" minLength={12} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></div>
          <DialogFooter><Button variant="outline" onClick={() => setPasswordTarget(null)}>Cancel</Button><Button onClick={() => void resetPassword()} disabled={savingPassword || newPassword.length < 12} className="bg-[#b51220] text-white hover:bg-[#99101b]">{savingPassword ? "Saving…" : "Reset password"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminUsers;
