import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useCreateEmailAccount } from "@workspace/api-client-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";

const PRESETS: Record<string, { host: string; port: number }> = {
  "Gmail": { host: "smtp.gmail.com", port: 587 },
  "Google Workspace": { host: "smtp.gmail.com", port: 587 },
  "Outlook": { host: "smtp.office365.com", port: 587 },
  "Mailgun": { host: "smtp.mailgun.org", port: 587 },
  "SendGrid": { host: "smtp.sendgrid.net", port: 587 },
  "Amazon SES": { host: "email-smtp.us-east-1.amazonaws.com", port: 587 },
  "Brevo": { host: "smtp-relay.brevo.com", port: 587 },
  "Custom": { host: "", port: 587 },
};

export default function NewEmailAccount() {
  const [, setLocation] = useLocation();
  const createMut = useCreateEmailAccount();
  const [showPassword, setShowPassword] = useState(false);
  const [preset, setPreset] = useState<string>("Gmail");

  const [form, setForm] = useState({
    name: "",
    email: "",
    smtpHost: "smtp.gmail.com",
    smtpPort: 587,
    username: "",
    password: "",
    dailyLimit: 500,
    hourlyLimit: 50,
    isDefault: false,
  });

  const applyPreset = (name: string) => {
    setPreset(name);
    const p = PRESETS[name];
    if (p) setForm(f => ({ ...f, smtpHost: p.host, smtpPort: p.port }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.smtpHost || !form.username || !form.password) {
      toast.error("Please fill all required fields");
      return;
    }
    try {
      await createMut.mutateAsync({ data: form });
      toast.success("Email account added");
      setLocation("/email-accounts");
    } catch {
      toast.error("Failed to add account");
    }
  };

  const f = (field: keyof typeof form, val: string | number | boolean) =>
    setForm(prev => ({ ...prev, [field]: val }));

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/email-accounts"><ArrowLeft className="w-4 h-4" /></Link>
        </Button>
        <h1 className="text-2xl font-bold tracking-tight">Add Email Account</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="text-sm">Provider Preset</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {Object.keys(PRESETS).map(p => (
                <Button key={p} type="button" variant={preset === p ? "default" : "outline"} size="sm" onClick={() => applyPreset(p)}>
                  {p}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Account Details</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Account Name *</Label>
              <Input value={form.name} onChange={e => f("name", e.target.value)} placeholder="My Gmail Account" />
            </div>
            <div>
              <Label>From Email *</Label>
              <Input type="email" value={form.email} onChange={e => f("email", e.target.value)} placeholder="you@gmail.com" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">SMTP Configuration</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="col-span-2">
                <Label>SMTP Host *</Label>
                <Input value={form.smtpHost} onChange={e => f("smtpHost", e.target.value)} placeholder="smtp.gmail.com" />
              </div>
              <div>
                <Label>Port *</Label>
                <Input type="number" value={form.smtpPort} onChange={e => f("smtpPort", parseInt(e.target.value))} />
              </div>
            </div>
            <div>
              <Label>Username *</Label>
              <Input value={form.username} onChange={e => f("username", e.target.value)} placeholder="you@gmail.com" />
            </div>
            <div>
              <Label>Password *</Label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={e => f("password", e.target.value)}
                  placeholder="App password or SMTP password"
                  className="pr-10"
                />
                <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 h-full px-3" onClick={() => setShowPassword(s => !s)}>
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Limits</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Daily Limit</Label>
                <Input type="number" value={form.dailyLimit} onChange={e => f("dailyLimit", parseInt(e.target.value))} min={1} />
              </div>
              <div>
                <Label>Hourly Limit</Label>
                <Input type="number" value={form.hourlyLimit} onChange={e => f("hourlyLimit", parseInt(e.target.value))} min={1} />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={form.isDefault} onCheckedChange={v => f("isDefault", v)} />
              <Label>Set as default sending account</Label>
            </div>
          </CardContent>
        </Card>

        <div className="flex gap-3">
          <Button type="button" variant="outline" asChild>
            <Link href="/email-accounts">Cancel</Link>
          </Button>
          <Button type="submit" disabled={createMut.isPending}>
            {createMut.isPending ? "Adding..." : "Add Account"}
          </Button>
        </div>
      </form>
    </div>
  );
}
