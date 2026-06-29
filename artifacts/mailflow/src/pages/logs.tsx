import { useState } from "react";
import {
  useListLogs,
  useListEmailAccounts,
  useListCampaigns,
} from "@workspace/api-client-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Activity } from "lucide-react";

const STATUS_OPTIONS = ["", "pending", "sending", "delivered", "failed", "retried"] as const;

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    pending: "bg-slate-100 text-slate-600",
    sending: "bg-emerald-100 text-emerald-700",
    delivered: "bg-green-100 text-green-700",
    failed: "bg-red-100 text-red-700",
    retried: "bg-orange-100 text-orange-700",
  };
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-medium ${colors[status] ?? "bg-gray-100 text-gray-700"}`}>
      {status}
    </span>
  );
}

export default function Logs() {
  const [campaignId, setCampaignId] = useState<number | undefined>(undefined);
  const [status, setStatus] = useState<string>("");
  const [page, setPage] = useState(1);
  const limit = 50;

  const { data: logs, isLoading } = useListLogs({ campaignId, status: status || undefined, page, limit });
  const { data: campaigns } = useListCampaigns();

  const totalPages = Math.ceil((logs?.total ?? 0) / limit);

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Sending Logs</h1>
          <p className="text-sm text-muted-foreground mt-1">{logs?.total ?? 0} total records</p>
        </div>
      </div>

      <div className="flex gap-3 flex-wrap">
        <Select value={campaignId?.toString() ?? ""} onValueChange={v => { setCampaignId(v ? parseInt(v) : undefined); setPage(1); }}>
          <SelectTrigger className="w-52">
            <SelectValue placeholder="All campaigns" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All campaigns</SelectItem>
            {campaigns?.campaigns?.map((c: any) => (
              <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={status} onValueChange={v => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All statuses</SelectItem>
            {STATUS_OPTIONS.filter(Boolean).map(s => (
              <SelectItem key={s} value={s}>{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="text-muted-foreground">Loading logs...</div>
      ) : !logs?.logs?.length ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Activity className="w-12 h-12 text-muted-foreground mb-4" />
          <p className="text-lg font-medium">No logs found</p>
          <p className="text-sm text-muted-foreground">Logs appear here once you start sending campaigns</p>
        </div>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Recipient</TableHead>
                <TableHead>Sender</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>SMTP Response</TableHead>
                <TableHead>Retries</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.logs.map((log: any) => (
                <TableRow key={log.id}>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {log.sentAt ? new Date(log.sentAt).toLocaleString() : "-"}
                  </TableCell>
                  <TableCell className="text-sm">{log.recipientEmail}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{log.senderEmail}</TableCell>
                  <TableCell><StatusBadge status={log.status} /></TableCell>
                  <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">{log.smtpResponse ?? "-"}</TableCell>
                  <TableCell className="text-sm">{log.retryCount ?? 0}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Previous</Button>
          <span className="py-1 px-3 text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          <Button variant="outline" size="sm" onClick={() => setPage(p => p + 1)} disabled={page >= totalPages}>Next</Button>
        </div>
      )}
    </div>
  );
}
