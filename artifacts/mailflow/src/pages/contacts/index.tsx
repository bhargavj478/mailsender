import { useState } from "react";
import { Link } from "wouter";
import {
  useListContactLists,
  useCreateContactList,
  useUpdateContactList,
  useDeleteContactList,
  getListContactListsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Plus, Pencil, Trash2, ArrowRight } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ListFormState {
  name: string;
  description: string;
}

export default function Contacts() {
  const queryClient = useQueryClient();
  const { data: lists, isLoading } = useListContactLists();
  const createMut = useCreateContactList();
  const updateMut = useUpdateContactList();
  const deleteMut = useDeleteContactList();

  const [createOpen, setCreateOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState<ListFormState>({ name: "", description: "" });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListContactListsQueryKey() });

  const handleCreate = async () => {
    if (!form.name.trim()) return;
    try {
      await createMut.mutateAsync({ data: form });
      toast.success("List created");
      setCreateOpen(false);
      setForm({ name: "", description: "" });
      invalidate();
    } catch {
      toast.error("Failed to create list");
    }
  };

  const handleEdit = async () => {
    if (!editId || !form.name.trim()) return;
    try {
      await updateMut.mutateAsync({ id: editId, data: form });
      toast.success("List updated");
      setEditId(null);
      setForm({ name: "", description: "" });
      invalidate();
    } catch {
      toast.error("Failed to update list");
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteMut.mutateAsync({ id: deleteId });
      toast.success("List deleted");
      setDeleteId(null);
      invalidate();
    } catch {
      toast.error("Failed to delete list");
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Contacts</h1>
          <p className="text-sm text-muted-foreground mt-1">Manage your contact lists</p>
        </div>
        <Button onClick={() => { setForm({ name: "", description: "" }); setCreateOpen(true); }}>
          <Plus className="w-4 h-4 mr-2" /> New List
        </Button>
      </div>

      {isLoading ? (
        <div className="text-muted-foreground">Loading lists...</div>
      ) : !lists?.length ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Users className="w-12 h-12 text-muted-foreground mb-4" />
          <p className="text-lg font-medium">No contact lists yet</p>
          <p className="text-sm text-muted-foreground mt-1">Create your first list to get started</p>
          <Button className="mt-4" onClick={() => { setForm({ name: "", description: "" }); setCreateOpen(true); }}>
            <Plus className="w-4 h-4 mr-2" /> Create List
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {lists.map((list) => (
            <Card key={list.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <CardTitle className="text-base">{list.name}</CardTitle>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => {
                      setEditId(list.id);
                      setForm({ name: list.name, description: list.description ?? "" });
                    }}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteId(list.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {list.description && <p className="text-sm text-muted-foreground mb-3">{list.description}</p>}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> {list.contactCount ?? 0} contacts
                  </span>
                  <Button variant="ghost" size="sm" asChild className="text-primary">
                    <Link href={`/contacts/${list.id}`}>
                      View <ArrowRight className="w-3.5 h-3.5 ml-1" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Contact List</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Name *</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Newsletter subscribers" />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Optional description" rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={createMut.isPending}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editId !== null} onOpenChange={() => setEditId(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Contact List</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Name *</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditId(null)}>Cancel</Button>
            <Button onClick={handleEdit} disabled={updateMut.isPending}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete List</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">This will delete the list and all its members. This action cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleteMut.isPending}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
