import { useState } from "react";
import { Link } from "wouter";
import { useListCampaigns, useSendCampaign, usePauseCampaign, useResumeCampaign, useCancelCampaign, useCloneCampaign, useDeleteCampaign, getListCampaignsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Search, Plus, MoreHorizontal, Play, Pause, XCircle, Copy, Trash2, BarChart2 } from "lucide-react";
import { toast } from "sonner";

export const getStatusColor = (status: string) => {
  switch (status.toLowerCase()) {
    case 'draft': return 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300';
    case 'queued': return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300';
    case 'sending': return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300';
    case 'paused': return 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-300';
    case 'completed': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
    case 'cancelled': return 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300';
    case 'failed': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300';
    case 'pending': return 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300';
    case 'delivered': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
    case 'retried': return 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300';
    default: return 'bg-secondary text-secondary-foreground';
  }
};

export default function Campaigns() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>("");
  const queryClient = useQueryClient();
  
  const { data, isLoading } = useListCampaigns({ status: status || undefined, page, limit: 20 });
  
  const sendMut = useSendCampaign();
  const pauseMut = usePauseCampaign();
  const resumeMut = useResumeCampaign();
  const cancelMut = useCancelCampaign();
  const cloneMut = useCloneCampaign();
  const deleteMut = useDeleteCampaign();

  const handleAction = async (action: any, id: number, successMsg: string) => {
    try {
      await action.mutateAsync({ id });
      toast.success(successMsg);
      queryClient.invalidateQueries({ queryKey: getListCampaignsQueryKey() });
    } catch (e: any) {
      toast.error(e.message || "Action failed");
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Campaigns</h1>
        <Link href="/campaigns/new">
          <Button>
            <Plus className="w-4 h-4 mr-2" />
            Create Campaign
          </Button>
        </Link>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search campaigns..." className="pl-8" />
        </div>
        <select 
          className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 max-w-[200px]"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="sending">Sending</option>
          <option value="paused">Paused</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      <div className="border rounded-md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Progress</TableHead>
              <TableHead>Open Rate</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8">Loading...</TableCell></TableRow>
            ) : data?.campaigns.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8">No campaigns found</TableCell></TableRow>
            ) : (
              data?.campaigns.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">
                    <Link href={`/campaigns/${c.id}`} className="hover:underline">{c.name}</Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={`capitalize ${getStatusColor(c.status)} border-transparent`}>
                      {c.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="text-sm">{c.sentCount ?? 0} / {c.totalContacts ?? 0}</div>
                      <div className="w-24 h-2 bg-secondary rounded-full overflow-hidden">
                        <div className="h-full bg-primary" style={{ width: `${c.totalContacts ? ((c.sentCount ?? 0) / c.totalContacts) * 100 : 0}%` }} />
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>{c.sentCount ? (((c.openCount ?? 0) / c.sentCount) * 100).toFixed(1) : "0.0"}%</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <Link href={`/campaigns/${c.id}`}>
                          <DropdownMenuItem><BarChart2 className="w-4 h-4 mr-2" /> View Details</DropdownMenuItem>
                        </Link>
                        {c.status === 'draft' && <DropdownMenuItem onClick={() => handleAction(sendMut, c.id, "Campaign started")}><Play className="w-4 h-4 mr-2" /> Send</DropdownMenuItem>}
                        {c.status === 'sending' && <DropdownMenuItem onClick={() => handleAction(pauseMut, c.id, "Campaign paused")}><Pause className="w-4 h-4 mr-2" /> Pause</DropdownMenuItem>}
                        {c.status === 'paused' && <DropdownMenuItem onClick={() => handleAction(resumeMut, c.id, "Campaign resumed")}><Play className="w-4 h-4 mr-2" /> Resume</DropdownMenuItem>}
                        {(c.status === 'sending' || c.status === 'paused' || c.status === 'queued') && 
                          <DropdownMenuItem onClick={() => handleAction(cancelMut, c.id, "Campaign cancelled")}><XCircle className="w-4 h-4 mr-2" /> Cancel</DropdownMenuItem>}
                        <DropdownMenuItem onClick={() => handleAction(cloneMut, c.id, "Campaign cloned")}><Copy className="w-4 h-4 mr-2" /> Clone</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleAction(deleteMut, c.id, "Campaign deleted")} className="text-destructive"><Trash2 className="w-4 h-4 mr-2" /> Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      
      {data && data.total > 20 && (
        <div className="flex justify-between items-center">
          <div className="text-sm text-muted-foreground">Showing {((page - 1) * 20) + 1} to {Math.min(page * 20, data.total)} of {data.total}</div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Previous</Button>
            <Button variant="outline" size="sm" onClick={() => setPage(p => p + 1)} disabled={page * 20 >= data.total}>Next</Button>
          </div>
        </div>
      )}
    </div>
  );
}
