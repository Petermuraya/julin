import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ImageUp, Plus, Save, Trash2, Users } from "lucide-react";
import { backend } from "@/lib/backend";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { defaultTeamMembers, type TeamMember } from "@/types/team";

const SETTINGS_ID = "team_members";

const AdminTeam = () => {
  const [members, setMembers] = useState<TeamMember[]>(defaultTeamMembers);
  const [settingsExist, setSettingsExist] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadTeam = async () => {
      try {
        const { data, error } = await backend.from("site_settings").select("*").eq("id", SETTINGS_ID).maybeSingle();
        if (error) throw error;
        if (!active) return;
        if (data && Array.isArray(data.members)) {
          setSettingsExist(true);
          setMembers(data.members.map((member: TeamMember, index: number) => ({ ...member, id: member.id || `member-${index + 1}`, visible: member.visible !== false })));
        }
      } catch (error) {
        toast({ title: "Could not load team", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadTeam();
    return () => { active = false; };
  }, []);

  const updateMember = (index: number, patch: Partial<TeamMember>) => {
    setMembers((current) => current.map((member, memberIndex) => memberIndex === index ? { ...member, ...patch } : member));
  };

  const moveMember = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= members.length) return;
    setMembers((current) => {
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  };

  const uploadPortrait = async (index: number, member: TeamMember, file?: File) => {
    if (!file) return;
    setUploadingId(member.id);
    try {
      const path = `team/${member.id}-${Date.now()}.webp`;
      const { data, error } = await backend.storage.from("blog-images").upload(path, file, { cacheControl: "3600" });
      if (error) throw error;
      const imageUrl = backend.storage.from("blog-images").getPublicUrl(data?.path || path).data.publicUrl;
      updateMember(index, { image: imageUrl });
      toast({ title: "Portrait uploaded", description: "Save and publish the team to show it publicly." });
    } catch (error) {
      toast({ title: "Could not upload portrait", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
    } finally {
      setUploadingId(null);
    }
  };

  const saveTeam = async () => {
    if (members.some((member) => !member.name.trim() || !member.role.trim())) {
      toast({ title: "Name and role are required", description: "Complete those fields for each team member before saving.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const values = { id: SETTINGS_ID, members: members.map((member) => ({ ...member, name: member.name.trim(), role: member.role.trim(), bio: member.bio.trim(), image: member.image.trim() })) };
      const result = settingsExist
        ? await backend.from("site_settings").update(values).eq("id", SETTINGS_ID)
        : await backend.from("site_settings").insert(values);
      if (result.error) throw result.error;
      setSettingsExist(true);
      toast({ title: "Team published", description: "The public About page will show the saved team members." });
    } catch (error) {
      toast({ title: "Could not save team", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Team Members</h1>
          <p className="mt-1 text-muted-foreground">Edit the people and roles displayed in the public About page.</p>
        </div>
        <Button onClick={saveTeam} disabled={loading || saving}><Save size={16} className="mr-2" />{saving ? "Publishing..." : "Save and publish"}</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Users size={19} /> Public team</CardTitle>
          <CardDescription>Use a public image URL or a path in the site assets, such as /francis-md.jpg. Hidden members stay in the editor.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {members.map((member, index) => (
            <article key={member.id} className="grid gap-4 rounded-xl border p-4 md:grid-cols-[120px_1fr]">
              <div>
                <img src={member.image || "/numero-ventures-logo.webp"} alt={member.name ? `${member.name} portrait preview` : "Team member portrait preview"} className="aspect-[0.82/1] w-full rounded-lg bg-muted object-cover object-top" />
                <div className="mt-2 flex justify-center gap-1">
                  <Button type="button" variant="outline" size="icon" aria-label="Move member up" onClick={() => moveMember(index, -1)} disabled={index === 0}><ArrowUp size={15} /></Button>
                  <Button type="button" variant="outline" size="icon" aria-label="Move member down" onClick={() => moveMember(index, 1)} disabled={index === members.length - 1}><ArrowDown size={15} /></Button>
                  <Button type="button" variant="destructive" size="icon" aria-label="Remove member" onClick={() => setMembers((current) => current.filter((_, memberIndex) => memberIndex !== index))}><Trash2 size={15} /></Button>
                </div>
              </div>
              <div className="grid content-start gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor={`team-name-${member.id}`}>Name</Label><Input id={`team-name-${member.id}`} value={member.name} onChange={(event) => updateMember(index, { name: event.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor={`team-role-${member.id}`}>Role</Label><Input id={`team-role-${member.id}`} value={member.role} onChange={(event) => updateMember(index, { role: event.target.value })} /></div>
                <div className="space-y-1.5 sm:col-span-2"><Label htmlFor={`team-image-${member.id}`}>Portrait image URL (optional)</Label><Input id={`team-image-${member.id}`} value={member.image} onChange={(event) => updateMember(index, { image: event.target.value })} placeholder="https://… or upload an image below" /></div>
                <div className="space-y-2 sm:col-span-2">
                  <input id={`team-upload-${member.id}`} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploadingId === member.id} onChange={(event) => { void uploadPortrait(index, member, event.target.files?.[0]); event.currentTarget.value = ""; }} />
                  <Button type="button" variant="outline" disabled={uploadingId === member.id} onClick={() => document.getElementById(`team-upload-${member.id}`)?.click()}>
                    <ImageUp size={16} className="mr-2" />{uploadingId === member.id ? "Compressing and uploading…" : "Upload portrait"}
                  </Button>
                  <p className="text-xs text-muted-foreground">JPEG, PNG, or WebP. The upload is resized, converted to WebP, and compressed before it is saved.</p>
                </div>
                <div className="space-y-1.5 sm:col-span-2"><Label htmlFor={`team-bio-${member.id}`}>Short description</Label><Textarea id={`team-bio-${member.id}`} value={member.bio} onChange={(event) => updateMember(index, { bio: event.target.value })} rows={2} /></div>
                <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={member.visible} onChange={(event) => updateMember(index, { visible: event.target.checked })} /> Show this member on the public About page</label>
              </div>
            </article>
          ))}
          <Button type="button" variant="outline" onClick={() => setMembers((current) => [...current, { id: `team-${crypto.randomUUID()}`, name: "", role: "", bio: "", image: "", visible: true }])}><Plus size={16} className="mr-2" />Add team member</Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminTeam;
