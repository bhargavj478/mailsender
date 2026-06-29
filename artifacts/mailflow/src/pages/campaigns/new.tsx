import { useState } from "react";
import { useLocation } from "wouter";
import { useListEmailAccounts, useListContactLists, useListTemplates, useCreateCampaign } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { ArrowLeft, Save } from "lucide-react";
import { Link } from "wouter";

export default function NewCampaign() {
  const [, setLocation] = useLocation();
  const { data: accounts } = useListEmailAccounts();
  const { data: lists } = useListContactLists();
  const { data: templates } = useListTemplates();
  const createMut = useCreateCampaign();

  const [formData, setFormData] = useState({
    name: "",
    emailAccountId: "",
    listId: "",
    templateId: "",
    subject: "",
    delaySeconds: 30,
    randomDelayMin: 15,
    randomDelayMax: 60,
    maxPerHour: 50,
    maxPerDay: 500,
    trackOpens: true,
    trackClicks: true,
    useRandomDelay: false,
    schedule: "now",
    scheduledAt: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: any = {
        name: formData.name,
        emailAccountId: parseInt(formData.emailAccountId),
        listId: parseInt(formData.listId),
        templateId: parseInt(formData.templateId),
        subject: formData.subject,
        delaySeconds: formData.delaySeconds,
        maxPerHour: formData.maxPerHour,
        maxPerDay: formData.maxPerDay,
        trackOpens: formData.trackOpens,
        trackClicks: formData.trackClicks,
      };

      if (formData.useRandomDelay) {
        payload.randomDelayMin = formData.randomDelayMin;
        payload.randomDelayMax = formData.randomDelayMax;
      }

      if (formData.schedule === "later" && formData.scheduledAt) {
        payload.scheduledAt = new Date(formData.scheduledAt).toISOString();
        payload.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      }

      const res = await createMut.mutateAsync({ data: payload });
      toast.success("Campaign created");
      setLocation(`/campaigns/${res.id}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to create campaign");
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-4">
        <Link href="/campaigns">
          <Button variant="ghost" size="icon"><ArrowLeft className="w-4 h-4" /></Button>
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">Create Campaign</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <Card>
          <CardHeader><CardTitle>Basic Info</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Campaign Name</Label>
              <Input required value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="Q3 Newsletter" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Email Account</Label>
                <Select value={formData.emailAccountId} onValueChange={v => setFormData({...formData, emailAccountId: v})}>
                  <SelectTrigger><SelectValue placeholder="Select sender account" /></SelectTrigger>
                  <SelectContent>
                    {accounts?.map(a => <SelectItem key={a.id} value={a.id.toString()}>{a.name} ({a.email})</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Contact List</Label>
                <Select value={formData.listId} onValueChange={v => setFormData({...formData, listId: v})}>
                  <SelectTrigger><SelectValue placeholder="Select recipients" /></SelectTrigger>
                  <SelectContent>
                    {lists?.map(l => <SelectItem key={l.id} value={l.id.toString()}>{l.name} ({l.contactCount} contacts)</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Content</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Template</Label>
              <Select value={formData.templateId} onValueChange={v => setFormData({...formData, templateId: v})}>
                <SelectTrigger><SelectValue placeholder="Select email template" /></SelectTrigger>
                <SelectContent>
                  {templates?.map(t => <SelectItem key={t.id} value={t.id.toString()}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Subject Line</Label>
              <Input required value={formData.subject} onChange={e => setFormData({...formData, subject: e.target.value})} placeholder="Check out our new features" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Sending Rules</CardTitle></CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Schedule</Label>
                <Select value={formData.schedule} onValueChange={v => setFormData({...formData, schedule: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="now">Send Immediately (when started)</SelectItem>
                    <SelectItem value="later">Schedule for Later</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {formData.schedule === "later" && (
                <div className="space-y-2">
                  <Label>Scheduled Time</Label>
                  <Input type="datetime-local" required value={formData.scheduledAt} onChange={e => setFormData({...formData, scheduledAt: e.target.value})} />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Max Per Hour</Label>
                <Input type="number" required min={1} value={formData.maxPerHour} onChange={e => setFormData({...formData, maxPerHour: parseInt(e.target.value)})} />
              </div>
              <div className="space-y-2">
                <Label>Max Per Day</Label>
                <Input type="number" required min={1} value={formData.maxPerDay} onChange={e => setFormData({...formData, maxPerDay: parseInt(e.target.value)})} />
              </div>
            </div>

            <div className="space-y-4 pt-2 border-t">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label>Use Random Delay</Label>
                  <p className="text-sm text-muted-foreground">More human-like sending pattern</p>
                </div>
                <Switch checked={formData.useRandomDelay} onCheckedChange={c => setFormData({...formData, useRandomDelay: c})} />
              </div>

              {formData.useRandomDelay ? (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Min Delay (seconds)</Label>
                    <Input type="number" required min={1} value={formData.randomDelayMin} onChange={e => setFormData({...formData, randomDelayMin: parseInt(e.target.value)})} />
                  </div>
                  <div className="space-y-2">
                    <Label>Max Delay (seconds)</Label>
                    <Input type="number" required min={1} value={formData.randomDelayMax} onChange={e => setFormData({...formData, randomDelayMax: parseInt(e.target.value)})} />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>Fixed Delay Between Emails (seconds)</Label>
                  <Input type="number" required min={1} value={formData.delaySeconds} onChange={e => setFormData({...formData, delaySeconds: parseInt(e.target.value)})} />
                </div>
              )}
            </div>
            
            <div className="space-y-4 pt-2 border-t">
              <div className="flex items-center justify-between">
                <Label>Track Opens</Label>
                <Switch checked={formData.trackOpens} onCheckedChange={c => setFormData({...formData, trackOpens: c})} />
              </div>
              <div className="flex items-center justify-between">
                <Label>Track Clicks</Label>
                <Switch checked={formData.trackClicks} onCheckedChange={c => setFormData({...formData, trackClicks: c})} />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-4">
          <Link href="/campaigns">
            <Button variant="outline" type="button">Cancel</Button>
          </Link>
          <Button type="submit" disabled={createMut.isPending}>
            <Save className="w-4 h-4 mr-2" />
            {createMut.isPending ? "Saving..." : "Create Campaign"}
          </Button>
        </div>
      </form>
    </div>
  );
}
