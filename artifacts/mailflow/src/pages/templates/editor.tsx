import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import {
  useGetTemplate,
  useCreateTemplate,
  useUpdateTemplate,
} from "@workspace/api-client-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Save } from "lucide-react";
import { Link } from "wouter";

const VARIABLES = [
  { label: "{{First Name}}", value: "{{firstName}}" },
  { label: "{{Last Name}}", value: "{{lastName}}" },
  { label: "{{Email}}", value: "{{email}}" },
  { label: "{{Unsubscribe}}", value: "{{unsubscribeUrl}}" },
];

const BODY_TYPES = ["richtext", "html", "plaintext"] as const;
type BodyType = typeof BODY_TYPES[number];

export default function TemplateEditor() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const [, setLocation] = useLocation();

  const { data: existing, isLoading } = useGetTemplate(parseInt(id ?? "0"), { query: { enabled: !isNew } as any });
  const createMut = useCreateTemplate();
  const updateMut = useUpdateTemplate();

  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [bodyType, setBodyType] = useState<BodyType>("richtext");
  const [body, setBody] = useState("");
  const [plainText, setPlainText] = useState("");

  useEffect(() => {
    if (existing) {
      setName(existing.name);
      setSubject(existing.subject ?? "");
      setBodyType((existing.bodyType as BodyType) ?? "richtext");
      setBody(existing.body ?? "");
      setPlainText(existing.plainText ?? "");
    }
  }, [existing]);

  const insertVariable = (val: string) => {
    setBody(b => b + val);
  };

  const handleSave = async () => {
    if (!name.trim()) { toast.error("Name is required"); return; }
    const data = { name, subject, bodyType, body, plainText };
    try {
      if (isNew) {
        const created = await createMut.mutateAsync({ data });
        toast.success("Template created");
        setLocation(`/templates/${(created as any).id}/edit`);
      } else {
        await updateMut.mutateAsync({ id: parseInt(id!), data });
        toast.success("Template saved");
      }
    } catch {
      toast.error("Failed to save template");
    }
  };

  if (!isNew && isLoading) {
    return <div className="p-8 text-muted-foreground">Loading template...</div>;
  }

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/templates"><ArrowLeft className="w-4 h-4" /></Link>
        </Button>
        <h1 className="text-2xl font-bold tracking-tight">{isNew ? "New Template" : "Edit Template"}</h1>
        <Button className="ml-auto" onClick={handleSave} disabled={createMut.isPending || updateMut.isPending}>
          <Save className="w-4 h-4 mr-2" /> Save
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div>
            <Label>Template Name *</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Welcome Email" />
          </div>
          <div>
            <Label>Subject Line</Label>
            <Input value={subject} onChange={e => setSubject(e.target.value)} placeholder="e.g. Welcome to {{companyName}}!" />
          </div>
          <div>
            <Label>Body Type</Label>
            <div className="flex gap-2 mt-1">
              {BODY_TYPES.map(t => (
                <Button key={t} variant={bodyType === t ? "default" : "outline"} size="sm" onClick={() => setBodyType(t)}>
                  {t}
                </Button>
              ))}
            </div>
          </div>

          <Tabs defaultValue="edit">
            <TabsList>
              <TabsTrigger value="edit">Edit</TabsTrigger>
              <TabsTrigger value="preview">Preview</TabsTrigger>
            </TabsList>
            <TabsContent value="edit" className="space-y-4">
              <div>
                <Label>Body</Label>
                <Textarea
                  value={body}
                  onChange={e => setBody(e.target.value)}
                  placeholder={bodyType === "html" ? "<html><body>...</body></html>" : "Write your email content here..."}
                  rows={12}
                  className="font-mono text-sm"
                />
              </div>
              <div>
                <Label>Plain Text Version</Label>
                <Textarea
                  value={plainText}
                  onChange={e => setPlainText(e.target.value)}
                  placeholder="Plain text version of the email (optional)"
                  rows={5}
                  className="font-mono text-sm"
                />
              </div>
            </TabsContent>
            <TabsContent value="preview">
              <div className="border rounded-lg p-4 min-h-[300px] bg-white">
                {bodyType === "html" ? (
                  <iframe srcDoc={body} className="w-full h-[500px] border-0" title="Preview" />
                ) : (
                  <pre className="whitespace-pre-wrap text-sm font-sans">{body || "Nothing to preview"}</pre>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Insert Variables</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-xs text-muted-foreground mb-3">Click to insert at cursor position in body</p>
              {VARIABLES.map(v => (
                <Button key={v.value} variant="outline" size="sm" className="w-full justify-start text-xs" onClick={() => insertVariable(v.value)}>
                  {v.label}
                </Button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Tips</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2">
              <p>Use <code className="bg-muted px-1 rounded">{"{{firstName}}"}</code> for personalization.</p>
              <p>The plain text version is sent as a fallback for email clients that do not support HTML.</p>
              <p>Use HTML type for full styling control.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
