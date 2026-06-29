import { useParams, Link } from "wouter";
import { useGetCampaignReport } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, Mail, CheckCircle2, XCircle, Clock, RotateCcw } from "lucide-react";

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    draft: "bg-gray-100 text-gray-700",
    queued: "bg-blue-100 text-blue-700",
    sending: "bg-emerald-100 text-emerald-700",
    paused: "bg-amber-100 text-amber-700",
    completed: "bg-green-100 text-green-700",
    cancelled: "bg-gray-100 text-gray-500",
    failed: "bg-red-100 text-red-700",
  };
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-medium ${colors[status] ?? "bg-gray-100 text-gray-700"}`}>
      {status}
    </span>
  );
}

export default function CampaignReport() {
  const { id } = useParams<{ id: string }>();
  const campaignId = parseInt(id ?? "0");
  const { data: report, isLoading } = useGetCampaignReport(campaignId);

  if (isLoading) {
    return <div className="p-8 text-muted-foreground">Loading report...</div>;
  }

  if (!report) {
    return <div className="p-8 text-muted-foreground">Report not found.</div>;
  }

  const deliveryRate = report.totalEmails > 0 ? Math.round((report.delivered / report.totalEmails) * 100) : 0;
  const failureRate = report.totalEmails > 0 ? Math.round((report.failed / report.totalEmails) * 100) : 0;
  const openRate = report.delivered > 0 ? Math.round((report.opened / report.delivered) * 100) : 0;
  const clickRate = report.delivered > 0 ? Math.round((report.clicked / report.delivered) * 100) : 0;

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href={`/campaigns/${campaignId}`}><ArrowLeft className="w-4 h-4" /></Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{report.name}</h1>
          <p className="text-sm text-muted-foreground">Campaign Report</p>
        </div>
        <div className="ml-auto">
          <span className="text-sm text-muted-foreground">{report.sent.toLocaleString()} sent</span>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total Emails", value: report.totalEmails, icon: Mail, color: "text-blue-500" },
          { label: "Delivered", value: report.delivered, icon: CheckCircle2, color: "text-green-500" },
          { label: "Failed", value: report.failed, icon: XCircle, color: "text-red-500" },
          { label: "Bounced", value: report.bounced, icon: Clock, color: "text-slate-500" },
        ].map(({ label, value, icon: Icon, color }) => (
          <Card key={label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">{label}</CardTitle>
              <Icon className={`w-4 h-4 ${color}`} />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{value.toLocaleString()}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Delivery Performance</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Delivery Rate</span>
                <span className="font-medium">{deliveryRate}%</span>
              </div>
              <Progress value={deliveryRate} className="h-2" />
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Failure Rate</span>
                <span className="font-medium text-red-600">{failureRate}%</span>
              </div>
              <Progress value={failureRate} className="h-2 [&>div]:bg-red-500" />
            </div>
            {report.bounceRate > 0 && (
              <div className="flex items-center gap-2 text-sm text-amber-600">
                <RotateCcw className="w-4 h-4" />
                <span>{report.bounceRate.toFixed(1)}% bounce rate</span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Engagement</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Open Rate</span>
                <span className="font-medium">{openRate}%</span>
              </div>
              <Progress value={openRate} className="h-2 [&>div]:bg-indigo-500" />
              <p className="text-xs text-muted-foreground mt-1">{report.opened} opens out of {report.delivered} delivered</p>
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Click Rate</span>
                <span className="font-medium">{clickRate}%</span>
              </div>
              <Progress value={clickRate} className="h-2 [&>div]:bg-violet-500" />
              <p className="text-xs text-muted-foreground mt-1">{report.clicked} clicks out of {report.delivered} delivered</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Additional Stats</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 text-sm">
          <div><span className="text-muted-foreground">Spam Complaints:</span> <span className="font-medium ml-2">{report.spamComplaints}</span></div>
          <div><span className="text-muted-foreground">Bounce Rate:</span> <span className="font-medium ml-2">{report.bounceRate.toFixed(1)}%</span></div>
          <div><span className="text-muted-foreground">Open Rate:</span> <span className="font-medium ml-2">{report.openRate.toFixed(1)}%</span></div>
          <div><span className="text-muted-foreground">Click Rate:</span> <span className="font-medium ml-2">{report.clickRate.toFixed(1)}%</span></div>
        </CardContent>
      </Card>
    </div>
  );
}
