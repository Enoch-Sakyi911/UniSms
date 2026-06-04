import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { dashboardStats } from "@/lib/messages.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Send, AlertTriangle, Clock } from "lucide-react";
import { useMyRoles } from "@/hooks/use-current-user";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const fn = useServerFn(dashboardStats);
  const { data, isLoading } = useQuery({ queryKey: ["dashboard"], queryFn: () => fn() });
  const { data: roles } = useMyRoles();

  const cards = [
    { label: "Students", value: data?.students ?? 0, icon: Users, color: "text-primary bg-primary/10" },
    { label: "Messages Sent", value: data?.messagesSent ?? 0, icon: Send, color: "text-success bg-success/10" },
    { label: "Emergencies", value: data?.emergencies ?? 0, icon: AlertTriangle, color: "text-destructive bg-destructive/10" },
    { label: "Scheduled", value: data?.scheduled ?? 0, icon: Clock, color: "text-warning bg-warning/15" },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-3xl font-display font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground mt-1">
          {roles && roles.length > 0
            ? `Signed in as ${roles.map((r) => r.role.replace("_", " ")).join(", ")}`
            : "Welcome back"}
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label} className="hover:shadow-lg transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{c.label}</CardTitle>
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${c.color}`}>
                <c.icon className="w-5 h-5" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-display font-bold">{isLoading ? "—" : c.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}