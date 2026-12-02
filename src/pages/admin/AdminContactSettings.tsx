import { useEffect, useState } from "react";
import { backend } from "@/lib/backend";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Phone, Save } from "lucide-react";

const SETTINGS_ID = "contact_numbers";

const AdminContactSettings = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settingsExist, setSettingsExist] = useState(false);
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [callPhone, setCallPhone] = useState("");

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const { data, error } = await backend.from("site_settings").select("*").eq("id", SETTINGS_ID).maybeSingle();
        if (error) throw error;
        if (data) {
          setSettingsExist(true);
          setWhatsappPhone(data.whatsapp_phone || "");
          setCallPhone(data.call_phone || "");
        }
      } catch (error) {
        toast({ title: "Could not load contact settings", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    void loadSettings();
  }, []);

  const saveSettings = async () => {
    setSaving(true);
    try {
      const values = { id: SETTINGS_ID, whatsapp_phone: whatsappPhone.trim(), call_phone: callPhone.trim() };
      const result = settingsExist
        ? await backend.from("site_settings").update(values).eq("id", SETTINGS_ID)
        : await backend.from("site_settings").insert(values);
      if (result.error) throw result.error;
      setSettingsExist(true);
      toast({ title: "Contact numbers saved", description: "The property details page will now use these numbers." });
    } catch (error) {
      toast({ title: "Could not save contact numbers", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Contact Settings</h1>
        <p className="mt-1 text-muted-foreground">Manage the WhatsApp and call numbers shown on property details.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Phone size={20} /> Property enquiry numbers</CardTitle>
          <CardDescription>Enter Kenyan numbers in local format (07…, 01…) or international format (+254…).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="whatsapp-phone">WhatsApp number</Label>
            <Input id="whatsapp-phone" type="tel" value={whatsappPhone} onChange={(event) => setWhatsappPhone(event.target.value)} placeholder="07XX XXX XXX" disabled={loading || saving} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="call-phone">Call number</Label>
            <Input id="call-phone" type="tel" value={callPhone} onChange={(event) => setCallPhone(event.target.value)} placeholder="07XX XXX XXX" disabled={loading || saving} />
          </div>
          <Button onClick={saveSettings} disabled={loading || saving}>
            <Save size={16} /> {saving ? "Saving…" : "Save contact numbers"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminContactSettings;
