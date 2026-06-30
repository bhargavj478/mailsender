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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Plus, Trash2, Wifi, Server, Star, Send, CheckCircle, XCircle, Loader2 } from "lucide-react";

interface SmtpTestResult {
  success: boolean;
  connectionSuccess: boolean;
  authSuccess: boolean;
  emailSent?: boolean;
  message: string;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  recipient?: string;
  messageId?: string;
  response?: string;
  responseCode?: string;
  accepted?: string[];
  rejected?: string[];
  latencyMs: number | null;
}

export default function EmailAccounts() {
  const queryClient = useQueryClient();
  const { data: accounts, isLoading } = useListEmailAccounts();
  const deleteMut = useDeleteEmailAccount();
  const testMut = useTestEmailAccount();
  const toggleMut = useToggleEmailAccount();

  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [testingId, setTestingId] = useState<number | null>(null);

  const [sendTestAccountId, setSendTestAccountId] = useState<number | null>(null);
  const [sendTestEmail, setSendTestEmail] = useState("");
  const [sendTestResult, setSendTestResult] = useState<SmtpTestResult | null>(null);
  const [sendTestLoading, setSendTestLoading] = useState(false);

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
      const result = await testMut.mutateAsync({ id }) as any;
      if (result.success) {
        toast.success(`Connected — ${result.latencyMs}ms`);
      } else {
        toast.error(result.message ?? "Connection failed");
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

  const openSendTest = (id: number) => {
    setSendTestAccountId(id);
    setSendTestEmail("");
    setSendTestResult(null);
  };

  const handleSendTest = async () => {
    if (!sendTestAccountId || !sendTestEmail) return;
    setSendTestLoading(true);
    setSendTestResult(null);
    try {
      const token = localStorage.getItem("mf_access_token");
      const resp = await fetch(`/api/email-accounts/${sendTestAccountId}/test`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ to: sendTestEmail }),
      });
      const result: SmtpTestResult = await resp.json();
      if (!resp.ok) throw new Error((result as any).error ?? "Request failed");
      setSendTestResult(result);
    } catch (err: any) {
      setSendTestResult({
        success: false,
        connectionSuccess: false,
        authSuccess: false,
        message: err?.message ?? "Request failed",
        host: "",
        port: 0,
        secure: false,
        username: "",
        latencyMs: null,
      });
    } finally {
      setSendTestLoading(false);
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
                  <div className="text-xs text-muted-foreground font-mono">
                    {acc.smtpHost}:{acc.smtpPort} {acc.smtpPort === 465 ? "(SSL)" : "(TLS)"}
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
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleTest(acc.id)}
                      disabled={testingId === acc.id}
                    >
                      {testingId === acc.id
                        ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                        : <Wifi className="w-3.5 h-3.5 mr-1" />}
                      {testingId === acc.id ? "Testing..." : "Test Connection"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openSendTest(acc.id)}
                    >
                      <Send className="w-3.5 h-3.5 mr-1" />
                      Test Email
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive ml-auto"
                      onClick={() => setDeleteId(acc.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={sendTestAccountId !== null} onOpenChange={() => setSendTestAccountId(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Send Test Email</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="test-email">Recipient email address</Label>
              <Input
                id="test-email"
                type="email"
                placeholder="you@example.com"
                value={sendTestEmail}
                onChange={e => setSendTestEmail(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleSendTest()}
              />
            </div>
            <Button
              className="w-full"
              onClick={handleSendTest}
              disabled={sendTestLoading || !sendTestEmail}
            >
              {sendTestLoading
                ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Sending...</>
                : <><Send className="w-4 h-4 mr-2" /> Send Test</>}
            </Button>

            {sendTestResult && (
              <div className={`rounded-lg border p-4 space-y-3 text-sm ${sendTestResult.success ? "border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/30" : "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30"}`}>
                <div className="flex items-center gap-2 font-semibold">
                  {sendTestResult.success
                    ? <CheckCircle className="w-4 h-4 text-green-600" />
                    : <XCircle className="w-4 h-4 text-red-600" />}
                  <span className={sendTestResult.success ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"}>
                    {sendTestResult.success ? "Email sent successfully" : "Failed"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                  <Row label="SMTP Host" value={sendTestResult.host} />
                  <Row label="Port" value={String(sendTestResult.port)} />
                  <Row label="TLS/SSL" value={sendTestResult.secure ? "SSL (465)" : "STARTTLS"} />
                  <Row label="Username" value={sendTestResult.username} mono />
                  <Row label="Connection" value={sendTestResult.connectionSuccess ? "✓ Success" : "✗ Failed"} ok={sendTestResult.connectionSuccess} />
                  <Row label="Auth" value={sendTestResult.authSuccess ? "✓ Success" : "✗ Failed"} ok={sendTestResult.authSuccess} />
                  {sendTestResult.recipient && <Row label="Recipient" value={sendTestResult.recipient} />}
                  {sendTestResult.latencyMs != null && <Row label="Latency" value={`${sendTestResult.latencyMs}ms`} />}
                  {sendTestResult.messageId && <Row label="Message ID" value={sendTestResult.messageId} mono className="col-span-2" />}
                  {sendTestResult.responseCode && <Row label="SMTP Code" value={sendTestResult.responseCode} />}
                  {sendTestResult.response && <Row label="SMTP Response" value={sendTestResult.response} mono className="col-span-2" />}
                  {!sendTestResult.success && sendTestResult.message && (
                    <Row label="Error" value={sendTestResult.message} className="col-span-2 text-red-700 dark:text-red-400" />
                  )}
                </div>

                {sendTestResult.accepted && sendTestResult.accepted.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    <span className="text-xs text-muted-foreground">Accepted:</span>
                    {sendTestResult.accepted.map(a => <Badge key={a} variant="outline" className="text-[10px]">{a}</Badge>)}
                  </div>
                )}
                {sendTestResult.rejected && sendTestResult.rejected.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    <span className="text-xs text-muted-foreground">Rejected:</span>
                    {sendTestResult.rejected.map(r => <Badge key={r} variant="destructive" className="text-[10px]">{r}</Badge>)}
                  </div>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSendTestAccountId(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

function Row({
  label, value, mono, ok, className,
}: {
  label: string; value: string; mono?: boolean; ok?: boolean; className?: string;
}) {
  return (
    <>
      <span className={`text-muted-foreground ${className ?? ""}`}>{label}</span>
      <span className={`${mono ? "font-mono truncate" : ""} ${ok === true ? "text-green-700 dark:text-green-400" : ok === false ? "text-red-700 dark:text-red-400" : ""} ${className ?? ""}`}>
        {value}
      </span>
    </>
  );
}
