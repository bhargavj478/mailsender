import { useState, useEffect } from "react";
import {
  useGetSettings,
  useUpdateSettings,
  getGetSettingsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save } from "lucide-react";

const TIMEZONES = [
  "UTC", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles",
  "Europe/London", "Europe/Paris", "Europe/Berlin", "Asia/Tokyo", "Asia/Shanghai",
  "Asia/Kolkata", "Australia/Sydney",
];

const LANGUAGES = ["en", "es", "fr", "de", "pt", "ja", "zh"];

export default function Settings() {
  const queryClient = useQueryClient();
  const { data: settings, isLoading } = useGetSettings();
  const updateMut = useUpdateSettings();

  const [form, setForm] = useState({
    timezone: "UTC",
    language: "en",
    defaultDelaySeconds: 1,
    defaultDailyLimit: 500,
    signature: "",
    companyName: "",
    companyAddress: "",
    emailNotifications: true,
  });

  useEffect(() => {
    if (settings) {
      setForm({
        timezone: settings.timezone ?? "UTC",
        language: settings.language ?? "en",
        defaultDelaySeconds: settings.defaultDelaySeconds ?? 1,
        defaultDailyLimit: settings.defaultDailyLimit ?? 500,
        signature: settings.signature ?? "",
        companyName: settings.companyName ?? "",
        companyAddress: settings.companyAddress ?? "",
        emailNotifications: settings.emailNotifications ?? true,
      });
    }
  }, [settings]);

  const handleSave = async () => {
    try {
      await updateMut.mutateAsync({ data: form });
      toast.success("Settings saved");
      queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
    } catch {
      toast.error("Failed to save settings");
    }
  };

  const f = (field: keyof typeof form, val: string | number | boolean) =>
    setForm(prev => ({ ...prev, [field]: val }));

  if (isLoading) {
    return <div className="p-8 text-muted-foreground">Loading settings...</div>;
  }

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground mt-1">Configure your account preferences</p>
        </div>
        <Button onClick={handleSave} disabled={updateMut.isPending}>
          <Save className="w-4 h-4 mr-2" /> Save
        </Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">General</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Timezone</Label>
            <Select value={form.timezone} onValueChange={v => f("timezone", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIMEZONES.map(tz => <SelectItem key={tz} value={tz}>{tz}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Language</Label>
            <Select value={form.language} onValueChange={v => f("language", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map(l => <SelectItem key={l} value={l}>{l.toUpperCase()}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Sending Defaults</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Default Delay (seconds)</Label>
              <Input type="number" min={0} value={form.defaultDelaySeconds} onChange={e => f("defaultDelaySeconds", parseInt(e.target.value) || 0)} />
              <p className="text-xs text-muted-foreground mt-1">Delay between each email</p>
            </div>
            <div>
              <Label>Default Daily Limit</Label>
              <Input type="number" min={1} value={form.defaultDailyLimit} onChange={e => f("defaultDailyLimit", parseInt(e.target.value) || 500)} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Company</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Company Name</Label>
            <Input value={form.companyName} onChange={e => f("companyName", e.target.value)} placeholder="Acme Corp" />
          </div>
          <div>
            <Label>Company Address</Label>
            <Textarea value={form.companyAddress} onChange={e => f("companyAddress", e.target.value)} placeholder="123 Main St, City, Country" rows={3} />
            <p className="text-xs text-muted-foreground mt-1">Required for CAN-SPAM compliance</p>
          </div>
          <div>
            <Label>Email Signature</Label>
            <Textarea value={form.signature} onChange={e => f("signature", e.target.value)} placeholder="Best regards,\nYour Name" rows={4} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Notifications</CardTitle></CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <Switch checked={form.emailNotifications} onCheckedChange={v => f("emailNotifications", v)} />
            <div>
              <Label>Email Notifications</Label>
              <p className="text-xs text-muted-foreground">Get notified when campaigns complete or fail</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
