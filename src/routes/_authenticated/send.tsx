import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listStudents } from "@/lib/students.functions";
import { sendMessage } from "@/lib/messages.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertTriangle, Send, Clock, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/send")({
  component: SendPage,
});

function SendPage() {
  const list = useServerFn(listStudents);
  const send = useServerFn(sendMessage);
  const qc = useQueryClient();
  const { data: students } = useQuery({ queryKey: ["students"], queryFn: () => list() });

  const [body, setBody] = useState("");
  const [emergency, setEmergency] = useState(false);
  const [scheduled, setScheduled] = useState(false);
  const [scheduleAt, setScheduleAt] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [sending, setSending] = useState(false);

  const filtered = useMemo(() => {
    if (!students) return [];
    const t = q.trim().toLowerCase();
    if (!t) return students;
    return students.filter((s) => s.index_number.toLowerCase().includes(t) || s.name.toLowerCase().includes(t));
  }, [students, q]);

  const toggle = (id: string) => {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  };
  const selectAllVisible = () => setSelected(new Set(filtered.map((s) => s.id)));
  const clear = () => setSelected(new Set());

  const submit = async () => {
    if (selected.size === 0) return toast.error("Pick at least one recipient");
    if (!body.trim()) return toast.error("Message body required");
    if (scheduled && !scheduleAt) return toast.error("Pick a schedule date/time");
    setSending(true);
    try {
      const res = await send({
        data: {
          body: body.trim(),
          is_emergency: emergency,
          scheduled_for: scheduled ? new Date(scheduleAt).toISOString() : null,
          recipient_ids: Array.from(selected),
        },
      });
      toast.success(`${scheduled ? "Scheduled" : "Sent"} to ${res.count} students`);
      setBody(""); setSelected(new Set()); setEmergency(false); setScheduled(false); setScheduleAt("");
      qc.invalidateQueries({ queryKey: ["messages"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err: any) {
      toast.error(err.message);
    } finally { setSending(false); }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-3xl font-display font-bold">Send Message</h1>
        <p className="text-muted-foreground">Compose an SMS for selected students</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card className={`p-5 space-y-4 ${emergency ? "border-destructive border-2" : ""}`}>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">Compose</h2>
            {emergency && <Badge variant="destructive" className="gap-1"><AlertTriangle className="w-3 h-3" /> URGENT</Badge>}
          </div>
          <div className="space-y-2">
            <Label>Message</Label>
            <Textarea rows={6} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Type your SMS message..." />
            <p className="text-xs text-muted-foreground text-right">{body.length}/1000</p>
          </div>
          <div className="flex items-center justify-between p-3 rounded-lg border bg-destructive/5">
            <div className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-destructive" /><Label htmlFor="em" className="cursor-pointer">Mark as Emergency</Label></div>
            <Switch id="em" checked={emergency} onCheckedChange={setEmergency} />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between p-3 rounded-lg border bg-warning/5">
              <div className="flex items-center gap-2"><Clock className="w-4 h-4 text-warning-foreground" /><Label htmlFor="sc" className="cursor-pointer">Schedule for later</Label></div>
              <Switch id="sc" checked={scheduled} onCheckedChange={setScheduled} />
            </div>
            {scheduled && (
              <Input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} min={new Date().toISOString().slice(0, 16)} />
            )}
          </div>
          <Button onClick={submit} disabled={sending} className="w-full" variant={emergency ? "destructive" : "default"} size="lg">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {scheduled ? "Schedule" : "Send now"} ({selected.size})
          </Button>
        </Card>

        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recipients <span className="text-muted-foreground text-sm font-normal">({selected.size} selected)</span></h2>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={selectAllVisible}>Select all</Button>
              <Button variant="ghost" size="sm" onClick={clear}>Clear</Button>
            </div>
          </div>
          <Input placeholder="Search by index or name..." value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="border rounded-lg max-h-[420px] overflow-auto divide-y">
            {filtered.map((s) => (
              <label key={s.id} className="flex items-center gap-3 p-3 hover:bg-muted/50 cursor-pointer">
                <Checkbox checked={selected.has(s.id)} onCheckedChange={() => toggle(s.id)} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-sm">{s.index_number}</span>
                    <span className="truncate">{s.name}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">{s.phone_number} · {s.course ?? s.department ?? "—"}</div>
                </div>
              </label>
            ))}
            {filtered.length === 0 && <div className="p-6 text-center text-muted-foreground text-sm">No students</div>}
          </div>
        </Card>
      </div>
    </div>
  );
}