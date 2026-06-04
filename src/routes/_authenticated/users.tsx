import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listUsers, createUserWithRole, deleteUser, getMyRoles } from "@/lib/users.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Trash2, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/users")({
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/login" });
  },
  component: UsersPage,
});

function UsersPage() {
  const list = useServerFn(listUsers);
  const create = useServerFn(createUserWithRole);
  const del = useServerFn(deleteUser);
  const mine = useServerFn(getMyRoles);
  const qc = useQueryClient();

  const { data: myRoles } = useQuery({ queryKey: ["my-roles"], queryFn: () => mine() });
  const isAdmin = !!myRoles?.some((r) => r.role === "admin");

  const { data: users, isLoading } = useQuery({
    queryKey: ["users"], queryFn: () => list(), enabled: isAdmin,
  });

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", full_name: "", role: "lecturer" as any, scope_department: "", scope_course: "" });

  if (myRoles && !isAdmin) {
    return <div className="max-w-2xl mx-auto"><Card className="p-8 text-center"><h2 className="text-xl font-semibold mb-2">Access Denied</h2><p className="text-muted-foreground">Only administrators can manage users.</p></Card></div>;
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await create({ data: {
        email: form.email, password: form.password, full_name: form.full_name, role: form.role,
        scope_department: form.scope_department || null, scope_course: form.scope_course || null,
      } });
      toast.success("User created");
      setOpen(false);
      setForm({ email: "", password: "", full_name: "", role: "lecturer", scope_department: "", scope_course: "" });
      qc.invalidateQueries({ queryKey: ["users"] });
    } catch (err: any) {
      toast.error(err.message);
    } finally { setSaving(false); }
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this user?")) return;
    try { await del({ data: { user_id: id } }); toast.success("Deleted"); qc.invalidateQueries({ queryKey: ["users"] }); }
    catch (err: any) { toast.error(err.message); }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div><h1 className="text-3xl font-display font-bold">Users & Roles</h1><p className="text-muted-foreground">Manage who can access the system</p></div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button><Plus className="w-4 h-4" /> Add user</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Create user</DialogTitle></DialogHeader>
            <form onSubmit={submit} className="space-y-3">
              <div className="space-y-1"><Label>Full name</Label><Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
              <div className="space-y-1"><Label>Email</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div className="space-y-1"><Label>Password (min 8)</Label><Input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
              <div className="space-y-1"><Label>Role</Label>
                <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="department_admin">Department Admin</SelectItem>
                    <SelectItem value="lecturer">Lecturer</SelectItem>
                    <SelectItem value="course_rep">Course Rep</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label>Department scope</Label><Input value={form.scope_department} onChange={(e) => setForm({ ...form, scope_department: e.target.value })} placeholder="optional" /></div>
                <div className="space-y-1"><Label>Course scope</Label><Input value={form.scope_course} onChange={(e) => setForm({ ...form, scope_course: e.target.value })} placeholder="optional" /></div>
              </div>
              <DialogFooter><Button type="submit" disabled={saving}>{saving && <Loader2 className="w-4 h-4 animate-spin" />} Create</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      <Card className="p-4">
        <Table>
          <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Roles</TableHead><TableHead>Scope</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
          <TableBody>
            {isLoading ? <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Loading…</TableCell></TableRow>
              : (users ?? []).map((u) => (
              <TableRow key={u.user_id}>
                <TableCell>{u.full_name ?? "—"}</TableCell>
                <TableCell className="text-sm">{u.email ?? "—"}</TableCell>
                <TableCell><div className="flex gap-1 flex-wrap">{u.roles.map((r, i) => <Badge key={i} variant="secondary">{r.role.replace("_", " ")}</Badge>)}</div></TableCell>
                <TableCell className="text-xs text-muted-foreground">{u.roles.map((r) => [r.scope_department, r.scope_course].filter(Boolean).join(" / ")).filter(Boolean).join(", ") || "—"}</TableCell>
                <TableCell className="text-right"><Button variant="ghost" size="icon" onClick={() => remove(u.user_id)}><Trash2 className="w-4 h-4 text-destructive" /></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}