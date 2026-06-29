import { useState } from "react";
import { Link } from "wouter";
import {
  useListTemplates,
  useDeleteTemplate,
  useDuplicateTemplate,
  getListTemplatesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Copy, Trash2, Pencil, FileText } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export default function Templates() {
  const queryClient = useQueryClient();
  const { data: templates, isLoading } = useListTemplates();
  const deleteMut = useDeleteTemplate();
  const dupMut = useDuplicateTemplate();
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListTemplatesQueryKey() });

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteMut.mutateAsync({ id: deleteId });
      toast.success("Template deleted");
      setDeleteId(null);
      invalidate();
    } catch {
      toast.error("Failed to delete template");
    }
  };

  const handleDuplicate = async (id: number) => {
    try {
      await dupMut.mutateAsync({ id });
      toast.success("Template duplicated");
      invalidate();
    } catch {
      toast.error("Failed to duplicate template");
    }
  };

  const typeColor: Record<string, string> = {
    richtext: "bg-indigo-100 text-indigo-700",
    html: "bg-amber-100 text-amber-700",
    plaintext: "bg-gray-100 text-gray-700",
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Templates</h1>
          <p className="text-sm text-muted-foreground mt-1">Create and manage email templates</p>
        </div>
        <Button asChild>
          <Link href="/templates/new"><Plus className="w-4 h-4 mr-2" /> New Template</Link>
        </Button>
      </div>

      {isLoading ? (
        <div className="text-muted-foreground">Loading templates...</div>
      ) : !templates?.length ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <FileText className="w-12 h-12 text-muted-foreground mb-4" />
          <p className="text-lg font-medium">No templates yet</p>
          <p className="text-sm text-muted-foreground mt-1">Create your first email template</p>
          <Button className="mt-4" asChild>
            <Link href="/templates/new"><Plus className="w-4 h-4 mr-2" /> Create Template</Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((t) => (
            <Card key={t.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base leading-tight">{t.name}</CardTitle>
                  <span className={`px-2 py-0.5 rounded text-xs font-medium shrink-0 ${typeColor[t.bodyType] ?? "bg-gray-100 text-gray-700"}`}>
                    {t.bodyType}
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                {t.subject && <p className="text-sm text-muted-foreground mb-3 truncate">Subject: {t.subject}</p>}
                <div className="flex gap-1 mt-2">
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={`/templates/${t.id}/edit`}><Pencil className="w-3.5 h-3.5 mr-1" /> Edit</Link>
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleDuplicate(t.id)} disabled={dupMut.isPending}>
                    <Copy className="w-3.5 h-3.5 mr-1" /> Copy
                  </Button>
                  <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive ml-auto" onClick={() => setDeleteId(t.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Template</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">This template will be permanently deleted.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleteMut.isPending}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
