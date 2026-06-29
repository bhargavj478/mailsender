import { useState } from "react";
import { Link } from "wouter";
import {
  useListEmailAccounts,
  useDeleteEmailAccount,
  useTestEmailAccount,
  useToggleEmailAccount,
  getListEmailAccountsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Plus, Trash2, Wifi, Server, Star } from "lucide-react";

export default function EmailAccounts() {
  const queryClient = useQueryClient();
  const { data: accounts, isLoading } = useListEmailAccounts();
  const deleteMut = useDeleteEmailAccount();
  const testMut = useTestEmailAccount();
  const toggleMut = useToggleEmailAccount();
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [testingId, setTestingId] = useState<number | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListEmailAccountsQueryKey() });

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteMut.mutateAsync({ id: deleteId });
      toast.success("Account deleted");
      setDeleteId(null);
      invalidate();
    } catch {
      toast.error("Failed to delete account");
    }
  };

  const handleTest = async (id: number) => {
    setTestingId(id);
    try {
      const result = await testMut.mutateAsync({ id });
      if ((result as any).success) {
        toast.success("Connection successful");
      } else {
        toast.error((result as any).error ?? "Connection failed");
      }
    } catch {
      toast.error("Connection test failed");
    } finally {
      setTestingId(null);
    }
  };

  const handleToggle = async (id: number) => {
    try {
      await toggleMut.mutateAsync({ id });
      invalidate();
    } catch {
      toast.error("Failed to toggle account");
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Email Accounts</h1>
          <p className="text-sm text-muted-foreground mt-1">Manage SMTP sending accounts</p>
        </div>
        <Button asChild>
          <Link href="/email-accounts/new"><Plus className="w-4 h-4 mr-2" /> Add Account</Link>
        </Button>
      </div>

      {isLoading ? (
        <div className="text-muted-foreground">Loading accounts...</div>
      ) : !accounts?.length ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Server className="w-12 h-12 text-muted-foreground mb-4" />
          <p className="text-lg font-medium">No email accounts yet</p>
          <p className="text-sm text-muted-foreground mt-1">Add an SMTP account to start sending</p>
          <Button className="mt-4" asChild>
            <Link href="/email-accounts/new"><Plus className="w-4 h-4 mr-2" /> Add Account</Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {accounts.map((acc) => {
            const sentPct = acc.dailyLimit > 0 ? Math.min(100, Math.round(((acc.sentToday ?? 0) / acc.dailyLimit) * 100)) : 0;
            return (
              <Card key={acc.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-base">{acc.name}</CardTitle>
                        {acc.isDefault && <Star className="w-4 h-4 text-amber-500 fill-amber-500" />}
                      </div>
                      <p className="text-sm text-muted-foreground mt-0.5">{acc.email}</p>
                    </div>
                    <Switch
                      checked={acc.isEnabled}
                      onCheckedChange={() => handleToggle(acc.id)}
                    />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="text-xs text-muted-foreground">
                    {acc.smtpHost}:{acc.smtpPort}
                  </div>
                  {acc.dailyLimit && (
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span>Daily limit</span>
                        <span>{acc.sentToday ?? 0} / {acc.dailyLimit}</span>
                      </div>
                      <Progress value={sentPct} className="h-1.5" />
                    </div>
                  )}
                  <div className="flex gap-2 pt-1">
                    <Button variant="outline" size="sm" onClick={() => handleTest(acc.id)} disabled={testingId === acc.id}>
                      <Wifi className="w-3.5 h-3.5 mr-1" />
                      {testingId === acc.id ? "Testing..." : "Test"}
                    </Button>
                    <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive ml-auto" onClick={() => setDeleteId(acc.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Email Account</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">This account will be permanently removed. Campaigns using it may fail.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleteMut.isPending}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
