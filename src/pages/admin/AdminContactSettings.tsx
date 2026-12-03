import { useEffect, useState } from "react";
import { backend } from "@/lib/backend";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, Download, Mail, Phone, Save, Send, ShieldCheck } from "lucide-react";

const CONTACT_SETTINGS_ID = "contact_numbers";

interface EmailSettings {
  host: string;
  port: number;
  username: string;
  sender_email: string;
  sender_name: string;
  notification_email: string;
  password_configured: boolean;
}

interface NewsletterSubscriber {
  email: string;
  created_at: string;
}

const EMPTY_EMAIL_SETTINGS: EmailSettings = {
  host: "smtp-relay.brevo.com",
  port: 465,
  username: "",
  sender_email: "",
  sender_name: "Numero Ventures LTD",
  notification_email: "",
  password_configured: false,
};

const AdminContactSettings = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [settingsExist, setSettingsExist] = useState(false);
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [callPhone, setCallPhone] = useState("");
  const [emailSettings, setEmailSettings] = useState<EmailSettings>(EMPTY_EMAIL_SETTINGS);
  const [smtpPassword, setSmtpPassword] = useState("");
  const [encryptionReady, setEncryptionReady] = useState(false);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);

  const loadEmailSettings = async () => {
    const response = await fetch("/api/admin/email-settings", { credentials: "include", cache: "no-store" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result?.error?.message || "Could not load email settings.");
    setEmailSettings(result.data ? { ...EMPTY_EMAIL_SETTINGS, ...result.data } : EMPTY_EMAIL_SETTINGS);
    setEncryptionReady(result.encryption_ready === true);
    setSubscribers(Array.isArray(result.subscribers) ? result.subscribers : []);
  };

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const [{ data, error }] = await Promise.all([
          backend.from("site_settings").select("*").eq("id", CONTACT_SETTINGS_ID).maybeSingle(),
          loadEmailSettings(),
        ]);
        if (error) throw error;
        if (data) {
          setSettingsExist(true);
          setWhatsappPhone(data.whatsapp_phone || "");
          setCallPhone(data.call_phone || "");
        }
      } catch (error) {
        toast({ title: "Could not load settings", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
      } finally {
        setLoading(false);
      }
    };
    void loadSettings();
  }, []);

  const saveContactSettings = async () => {
    setSaving(true);
    try {
      const values = { id: CONTACT_SETTINGS_ID, whatsapp_phone: whatsappPhone.trim(), call_phone: callPhone.trim() };
      const result = settingsExist
        ? await backend.from("site_settings").update(values).eq("id", CONTACT_SETTINGS_ID)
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

  const saveEmailSettings = async () => {
    setSaving(true);
    try {
      const response = await fetch("/api/admin/email-settings", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...emailSettings, smtp_password: smtpPassword }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error?.message || "Could not save Brevo SMTP settings.");
      setEmailSettings({ ...EMPTY_EMAIL_SETTINGS, ...result.data });
      setSmtpPassword("");
      toast({ title: "Brevo SMTP settings saved", description: "Contact and newsletter notifications will use these settings." });
      await loadEmailSettings();
    } catch (error) {
      toast({ title: "Could not save email settings", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const sendTestEmail = async () => {
    setTesting(true);
    try {
      const response = await fetch("/api/admin/email-settings/test", { method: "POST", credentials: "include" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.error?.message || "The test email could not be sent.");
      toast({ title: "Test email sent", description: result.message });
    } catch (error) {
      toast({ title: "SMTP test failed", description: error instanceof Error ? error.message : String(error), variant: "destructive" });
    } finally {
      setTesting(false);
    }
  };

  const downloadSubscribers = () => {
    const csvCell = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const rows = [["Email", "Subscribed at"], ...subscribers.map((subscriber) => [subscriber.email, subscriber.created_at])];
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "numero-ventures-newsletter-subscribers.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const updateEmailSetting = (field: keyof EmailSettings, value: string) => {
    setEmailSettings((current) => ({ ...current, [field]: value }));
  };

  return (
    <div className="max-w-4xl space-y-6 pb-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Contact & Email Settings</h1>
        <p className="mt-1 text-muted-foreground">Set the contact numbers and secure email delivery used by public forms.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Phone size={20} /> Property enquiry numbers</CardTitle>
          <CardDescription>Enter Kenyan numbers in local format (07…, 01…) or international format (+254…).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="whatsapp-phone">WhatsApp number</Label>
              <Input id="whatsapp-phone" type="tel" value={whatsappPhone} onChange={(event) => setWhatsappPhone(event.target.value)} placeholder="07XX XXX XXX" disabled={loading || saving} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="call-phone">Call number</Label>
              <Input id="call-phone" type="tel" value={callPhone} onChange={(event) => setCallPhone(event.target.value)} placeholder="07XX XXX XXX" disabled={loading || saving} />
            </div>
          </div>
          <Button onClick={saveContactSettings} disabled={loading || saving}><Save size={16} /> {saving ? "Saving…" : "Save contact numbers"}</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Mail size={20} /> Brevo SMTP delivery</CardTitle>
          <CardDescription>Contact enquiries and newsletter sign-ups are saved in the database and sent to your notification email using Brevo’s encrypted SMTP relay.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {!encryptionReady && (
            <div role="alert" className="flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <AlertTriangle size={19} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Secure credential storage needs a Cloudflare secret.</p>
                <p className="mt-1 leading-5">Add <code className="rounded bg-amber-100 px-1 py-0.5">EMAIL_SETTINGS_ENCRYPTION_KEY</code> to the Worker secrets before saving SMTP credentials. Generate a random 32-byte value and keep it private. The Brevo SMTP key is encrypted before it is stored.</p>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="smtp-host">SMTP host</Label>
              <Input id="smtp-host" value={emailSettings.host} readOnly aria-readonly className="bg-muted" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="smtp-port">Encrypted port</Label>
              <Input id="smtp-port" value={`${emailSettings.port} · TLS`} readOnly aria-readonly className="bg-muted" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="smtp-username">Brevo SMTP username</Label>
              <Input id="smtp-username" type="email" autoComplete="username" value={emailSettings.username} onChange={(event) => updateEmailSetting("username", event.target.value)} placeholder="Brevo SMTP login" disabled={loading || saving} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="smtp-password">Brevo SMTP key</Label>
              <Input id="smtp-password" type="password" autoComplete="new-password" value={smtpPassword} onChange={(event) => setSmtpPassword(event.target.value)} placeholder={emailSettings.password_configured ? "Saved securely · leave blank to keep" : "Paste the SMTP key from Brevo"} disabled={loading || saving || !encryptionReady} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="smtp-sender-name">Sender name</Label>
              <Input id="smtp-sender-name" value={emailSettings.sender_name} onChange={(event) => updateEmailSetting("sender_name", event.target.value)} maxLength={70} disabled={loading || saving} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="smtp-sender-email">Verified sender email</Label>
              <Input id="smtp-sender-email" type="email" autoComplete="email" value={emailSettings.sender_email} onChange={(event) => updateEmailSetting("sender_email", event.target.value)} placeholder="notifications@your-verified-domain.co.ke" disabled={loading || saving} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="smtp-notification-email">Deliver contact and subscription notifications to</Label>
              <Input id="smtp-notification-email" type="email" autoComplete="email" value={emailSettings.notification_email} onChange={(event) => updateEmailSetting("notification_email", event.target.value)} placeholder="info@numeroventuresltd.co.ke" disabled={loading || saving} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={saveEmailSettings} disabled={loading || saving || !encryptionReady} className="gap-2"><Save size={16} /> {saving ? "Saving…" : "Save SMTP settings"}</Button>
            <Button variant="outline" onClick={sendTestEmail} disabled={loading || saving || testing || !emailSettings.password_configured} className="gap-2"><Send size={16} /> {testing ? "Sending…" : "Send test email"}</Button>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck size={15} /> SMTP key is never displayed after saving</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle>Newsletter sign-ups</CardTitle>
            <CardDescription className="mt-1">Subscribers are stored in D1. SMTP sends a notification to the address above; export the list if you want to import it into a Brevo marketing list.</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={downloadSubscribers} disabled={!subscribers.length} className="shrink-0 gap-2"><Download size={15} /> CSV</Button>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm font-medium text-muted-foreground">{subscribers.length} subscriber{subscribers.length === 1 ? "" : "s"}</p>
          {subscribers.length ? (
            <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border">
              {subscribers.slice(0, 50).map((subscriber) => (
                <li key={`${subscriber.email}-${subscriber.created_at}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-3 py-2 text-sm">
                  <span className="break-all font-medium">{subscriber.email}</span>
                  <span className="text-muted-foreground">{subscriber.created_at ? new Date(subscriber.created_at).toLocaleDateString() : ""}</span>
                </li>
              ))}
            </ul>
          ) : <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">No newsletter sign-ups yet.</p>}
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminContactSettings;
