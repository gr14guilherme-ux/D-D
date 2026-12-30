import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { exportCSV, formatDate } from "@/lib/utils-fitflow";
import { getAccessLogsForDateRange } from "@/lib/firestore-utils";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Users, Dumbbell, Salad, Activity, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface Client {
  id: string;
  name?: string | null;
  email?: string | null;
  assignedRoutine?: string | null;
  assignedDiet?: string | null;
  lastActive?: { seconds: number } | null;
  role: string;
}

interface ActivityDay {
  date: string;
  day: string;
  count: number;
  clients: { id: string; name: string }[];
}

export default function AdminDashboard() {
  const [clients, setClients] = useState<Client[]>([]);
  const [routineCount, setRoutineCount] = useState(0);
  const [dietCount, setDietCount] = useState(0);
  const [routineNames, setRoutineNames] = useState<Record<string, string>>({});
  const [dietNames, setDietNames] = useState<Record<string, string>>({});
  const [activityData, setActivityData] = useState<ActivityDay[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [usersSnap, routinesSnap, dietsSnap] = await Promise.all([
          getDocs(collection(db, "users")),
          getDocs(collection(db, "routines")),
          getDocs(collection(db, "diets")),
        ]);

        const allUsers = usersSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Client[];
        const clientUsers = allUsers.filter((u) => u.role === "client");
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const days: { date: string; day: string; dateLabel: string }[] = [];
        for (let i = 6; i >= 0; i--) {
          const date = new Date(today);
          date.setDate(today.getDate() - i);
          days.push({
            date: formatDate(date),
            day: date.toLocaleDateString("es-ES", { weekday: "short" }),
            dateLabel: date.toLocaleDateString("es-ES", { day: "2-digit", month: "short" }),
          });
        }

        const accessByDate = new Map<string, Map<string, string>>();
        const startDate = days[0].date;
        const endDate = days[days.length - 1].date;
        const batchSize = 20;
        for (let start = 0; start < clientUsers.length; start += batchSize) {
          const batch = clientUsers.slice(start, start + batchSize);
          const accessResults = await Promise.all(
            batch.map(async (client) => ({
              client,
              logs: await getAccessLogsForDateRange(client.id, startDate, endDate),
            })),
          );
          if (cancelled) return;
          for (const { client, logs } of accessResults) {
            const name = client.name?.trim() || client.email?.trim() || "Cliente sin nombre";
            for (const log of logs) {
              if (!accessByDate.has(log.date)) accessByDate.set(log.date, new Map());
              accessByDate.get(log.date)!.set(client.id, name);
            }
          }
        }

        // Older accounts only have lastActive; keep its single known date visible without inventing history.
        const weekDates = new Set(days.map((day) => day.date));
        for (const client of clientUsers) {
          const lastActiveSeconds = client.lastActive?.seconds;
          if (!lastActiveSeconds) continue;
          const lastActiveDate = formatDate(new Date(lastActiveSeconds * 1000));
          if (!weekDates.has(lastActiveDate)) continue;
          if (!accessByDate.has(lastActiveDate)) accessByDate.set(lastActiveDate, new Map());
          const namesForDay = accessByDate.get(lastActiveDate)!;
          if (!namesForDay.has(client.id)) {
            namesForDay.set(client.id, client.name?.trim() || client.email?.trim() || "Cliente sin nombre");
          }
        }

        const chartData = days.map(({ date, day, dateLabel }) => {
          const clientsForDay = accessByDate.get(date) ?? new Map<string, string>();
          const activeClients = Array.from(clientsForDay, ([id, name]) => ({ id, name }));
          return { date: dateLabel, day, count: activeClients.length, clients: activeClients };
        });

        if (cancelled) return;
        setClients(clientUsers);
        setRoutineCount(routinesSnap.size);
        setDietCount(dietsSnap.size);

        const rNames: Record<string, string> = {};
        routinesSnap.docs.forEach((d) => { rNames[d.id] = (d.data() as { name: string }).name; });
        setRoutineNames(rNames);

        const dNames: Record<string, string> = {};
        dietsSnap.docs.forEach((d) => { dNames[d.id] = (d.data() as { name: string }).name; });
        setDietNames(dNames);
        setActivityData(chartData);
      } catch {
        if (!cancelled) toast.error("Error cargando el dashboard");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  const activeThisWeek = new Set(activityData.flatMap((day) => day.clients.map((client) => client.id))).size;

  const handleExportCSV = () => {
    const headers = ["Nombre", "Email", "Rutina", "Dieta", "Último acceso"];
    const rows = clients.map((c) => [
      c.name?.trim() || "Sin nombre",
      c.email?.trim() || "—",
      c.assignedRoutine ? (routineNames[c.assignedRoutine] ?? c.assignedRoutine) : "—",
      c.assignedDiet ? (dietNames[c.assignedDiet] ?? c.assignedDiet) : "—",
      c.lastActive?.seconds
        ? new Date(c.lastActive.seconds * 1000).toLocaleDateString("es-ES")
        : "—",
    ]);
    exportCSV(headers, rows, "clientes-gr14.csv");
    toast.success("CSV exportado");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const stats = [
    { label: "Total clientes", value: clients.length, icon: Users, color: "text-blue-400" },
    { label: "Activos esta semana", value: activeThisWeek, icon: Activity, color: "text-green-400" },
    { label: "Total rutinas", value: routineCount, icon: Dumbbell, color: "text-primary" },
    { label: "Total dietas", value: dietCount, icon: Salad, color: "text-yellow-400" },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
        <Button variant="outline" size="sm" onClick={handleExportCSV} data-testid="button-export-csv">
          <Download size={16} className="mr-2" />
          Exportar CSV
        </Button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-card border border-card-border rounded-xl p-5">
            <div className="flex items-center gap-3 mb-2">
              <Icon size={20} className={color} />
              <span className="text-sm text-muted-foreground">{label}</span>
            </div>
            <p className="text-3xl font-bold text-foreground">{value}</p>
          </div>
        ))}
      </div>

      {/* Activity chart */}
      <div className="bg-card border border-card-border rounded-xl p-5">
        <h2 className="text-sm font-semibold text-muted-foreground mb-4 uppercase tracking-wider">
          Actividad últimos 7 días
        </h2>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={activityData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(0 0% 16%)" />
            <XAxis dataKey="day" tick={{ fill: "hsl(0 0% 63%)", fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: "hsl(0 0% 63%)", fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
            <Tooltip contentStyle={{ background: "hsl(0 0% 10%)", border: "1px solid hsl(0 0% 16%)", borderRadius: 8 }} />
            <Bar dataKey="count" fill="hsl(354 79% 56%)" radius={[4, 4, 0, 0]} name="Clientes activos" />
          </BarChart>
        </ResponsiveContainer>
        <div className="mt-4 space-y-2" data-testid="activity-client-list">
          {activityData.map((day) => (
            <div
              key={day.date}
              className="flex flex-col gap-2 rounded-lg bg-background/50 p-3 sm:flex-row sm:items-start"
              data-testid={`activity-day-${day.date}`}
            >
              <div className="flex shrink-0 items-center justify-between gap-3 sm:block sm:w-32">
                <p className="font-medium capitalize text-foreground">{day.day} {day.date}</p>
                <p className="text-xs text-muted-foreground">
                  {day.count} {day.count === 1 ? "cliente" : "clientes"}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {day.clients.length > 0 ? day.clients.map((client) => (
                  <span
                    key={client.id}
                    className="rounded-full border border-card-border bg-card px-2.5 py-1 text-xs text-foreground"
                    data-testid={`activity-client-${day.date}-${client.id}`}
                  >
                    {client.name}
                  </span>
                )) : (
                  <span className="text-xs text-muted-foreground">Sin accesos registrados</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Clients table */}
      <div className="bg-card border border-card-border rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-card-border">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Clientes</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-card-border">
                <th className="text-left px-5 py-3 text-muted-foreground font-medium">Nombre</th>
                <th className="text-left px-5 py-3 text-muted-foreground font-medium hidden sm:table-cell">Rutina</th>
                <th className="text-left px-5 py-3 text-muted-foreground font-medium hidden md:table-cell">Dieta</th>
                <th className="text-left px-5 py-3 text-muted-foreground font-medium hidden lg:table-cell">Último acceso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {clients.map((c) => (
                <tr key={c.id} className="hover:bg-secondary/30 transition-colors">
                  <td className="px-5 py-3">
                    <p className="font-medium text-foreground">{c.name?.trim() || "Sin nombre"}</p>
                    <p className="text-xs text-muted-foreground">{c.email?.trim() || "—"}</p>
                  </td>
                  <td className="px-5 py-3 hidden sm:table-cell text-muted-foreground">
                    {c.assignedRoutine ? (routineNames[c.assignedRoutine] ?? "—") : "—"}
                  </td>
                  <td className="px-5 py-3 hidden md:table-cell text-muted-foreground">
                    {c.assignedDiet ? (dietNames[c.assignedDiet] ?? "—") : "—"}
                  </td>
                  <td className="px-5 py-3 hidden lg:table-cell text-muted-foreground">
                    {c.lastActive?.seconds
                      ? new Date(c.lastActive.seconds * 1000).toLocaleDateString("es-ES")
                      : "—"}
                  </td>
                </tr>
              ))}
              {clients.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-muted-foreground">
                    No hay clientes registrados
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
