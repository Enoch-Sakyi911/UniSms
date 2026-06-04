import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listMessages } from "@/lib/messages.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Clock, CheckCircle2, XCircle } from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";

export const Route = createFileRoute("/_authenticated/history")({
  component: HistoryPage,
});

function HistoryPage() {
  const fn = useServerFn(listMessages);
  const { data, isLoading } = useQuery({ queryKey: ["messages"], queryFn: () => fn() });

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-display font-bold">Message History</h1>
        <p className="text-muted-foreground">All sent, scheduled, and emergency messages</p>
      </div>
      {isLoading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : !data || data.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">No messages yet</Card>
      ) : (
        <div className="space-y-3">
          {data.map((m) => (
            <Card key={m.id} className={`p-4 ${m.is_emergency ? "border-l-4 border-l-destructive bg-destructive/5" : ""}`}>
              <div className="flex items-start justify-between gap-4 mb-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {m.is_emergency && <Badge variant="destructive" className="gap-1"><AlertTriangle className="w-3 h-3" /> URGENT</Badge>}
                  <StatusBadge status={m.status} />
                  <span className="text-sm text-muted-foreground">{m.recipient_count} recipients</span>
                </div>
                <div className="text-xs text-muted-foreground text-right shrink-0">
                  {m.scheduled_for ? (
                    <span title={m.scheduled_for}>scheduled {format(new Date(m.scheduled_for), "MMM d, p")}</span>
                  ) : (
                    <span title={m.created_at}>{formatDistanceToNow(new Date(m.created_at))} ago</span>
                  )}
                </div>
              </div>
              <p className="text-sm whitespace-pre-wrap">{m.body}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { v: "default" | "secondary" | "destructive" | "outline"; icon: any; label: string }> = {
    sent: { v: "default", icon: CheckCircle2, label: "Sent" },
    scheduled: { v: "secondary", icon: Clock, label: "Scheduled" },
    pending: { v: "outline", icon: Clock, label: "Pending" },
    failed: { v: "destructive", icon: XCircle, label: "Failed" },
  };
  const c = map[status] ?? map.pending;
  return <Badge variant={c.v} className="gap-1"><c.icon className="w-3 h-3" />{c.label}</Badge>;
}