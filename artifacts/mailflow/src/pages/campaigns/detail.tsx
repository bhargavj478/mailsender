import { useParams, Link } from "wouter";
import { useGetCampaign, useGetCampaignProgress } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Play, Pause, BarChart2 } from "lucide-react";
import { getStatusColor } from "./index";

export default function CampaignDetail() {
  const params = useParams();
  const id = parseInt(params.id || "0");
  
  const { data: campaign, isLoading } = useGetCampaign(id);
  const { data: progress } = useGetCampaignProgress(id, { query: { refetchInterval: 3000 } as any });

  if (isLoading) return <div className="p-8">Loading...</div>;
  if (!campaign) return <div className="p-8">Campaign not found</div>;

  const currentProgress = progress || {
    total: campaign.totalContacts || 0,
    sent: campaign.sentCount || 0,
    delivered: campaign.deliveredCount || 0,
    failed: campaign.failedCount || 0,
    pending: (campaign.totalContacts || 0) - (campaign.sentCount || 0),
    progressPct: campaign.totalContacts ? ((campaign.sentCount || 0) / campaign.totalContacts) * 100 : 0
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/campaigns">
            <Button variant="ghost" size="icon"><ArrowLeft className="w-4 h-4" /></Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{campaign.name}</h1>
            <p className="text-muted-foreground">{campaign.subject}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge className={`${getStatusColor(campaign.status)} capitalize text-sm px-3 py-1`}>
            {campaign.status}
          </Badge>
          <Link href={`/campaigns/${id}/report`}>
            <Button variant="outline">
              <BarChart2 className="w-4 h-4 mr-2" /> Report
            </Button>
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Sending Progress</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="font-medium">{currentProgress.progressPct.toFixed(1)}% Complete</span>
              <span className="text-muted-foreground">{currentProgress.sent} of {currentProgress.total} sent</span>
            </div>
            <div className="h-4 bg-secondary rounded-full overflow-hidden flex">
              <div className="bg-primary h-full transition-all duration-500" style={{ width: `${currentProgress.progressPct}%` }} />
            </div>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-muted p-4 rounded-lg text-center">
              <div className="text-2xl font-bold">{currentProgress.total}</div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mt-1">Total</div>
            </div>
            <div className="bg-primary/10 text-primary p-4 rounded-lg text-center">
              <div className="text-2xl font-bold">{currentProgress.sent}</div>
              <div className="text-xs uppercase tracking-wider font-semibold mt-1">Sent</div>
            </div>
            <div className="bg-green-500/10 text-green-600 p-4 rounded-lg text-center">
              <div className="text-2xl font-bold">{currentProgress.delivered}</div>
              <div className="text-xs uppercase tracking-wider font-semibold mt-1">Delivered</div>
            </div>
            <div className="bg-red-500/10 text-red-600 p-4 rounded-lg text-center">
              <div className="text-2xl font-bold">{currentProgress.failed}</div>
              <div className="text-xs uppercase tracking-wider font-semibold mt-1">Failed</div>
            </div>
            <div className="bg-slate-500/10 text-slate-600 p-4 rounded-lg text-center">
              <div className="text-2xl font-bold">{currentProgress.pending}</div>
              <div className="text-xs uppercase tracking-wider font-semibold mt-1">Pending</div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle>Configuration</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">List ID</span>
              <span className="font-medium">{campaign.listId}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">Email Account ID</span>
              <span className="font-medium">{campaign.emailAccountId}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">Template ID</span>
              <span className="font-medium">{campaign.templateId}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-muted-foreground">Created</span>
              <span className="font-medium">{new Date(campaign.createdAt).toLocaleString()}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Settings</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">Rate Limits</span>
              <span className="font-medium">{campaign.maxPerHour}/hr, {campaign.maxPerDay}/day</span>
            </div>
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">Delay</span>
              <span className="font-medium">
                {campaign.randomDelayMin ? `${campaign.randomDelayMin}-${campaign.randomDelayMax}s random` : `${campaign.delaySeconds}s fixed`}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">Tracking</span>
              <span className="font-medium">
                {[campaign.trackOpens && "Opens", campaign.trackClicks && "Clicks"].filter(Boolean).join(" & ") || "None"}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-muted-foreground">Schedule</span>
              <span className="font-medium">{campaign.scheduledAt ? new Date(campaign.scheduledAt).toLocaleString() : "Immediate"}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
