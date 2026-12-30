import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { getAllWorkoutLogs, getAllNutritionLogs, getDiet } from "@/lib/firestore-utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, ReferenceLine,
} from "recharts";
import { Trophy, TrendingUp, TrendingDown, Minus } from "lucide-react";

type FilterType = "7" | "30" | "all";

const DAY_KEY_SET = new Set(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]);

interface RawLog { date: string; [key: string]: unknown; }
interface NutritionLog { date: string; totals?: { calories?: number }; }

interface ExEntry { date: string; weight: number; }
interface ExerciseHistory {
  name: string;
  data: ExEntry[];
  pr: number;
  last: number;
  first: number;
  sessions: number;
}

/**
 * Handles both storage formats:
 *  - New: { monday: { "Bloque A": { exercises: { "Sentadilla": { loggedWeight } } } } }
 *  - Old: { "Bloque A": { exercises: { "Sentadilla": { loggedWeight } } } }
 */
function extractWeightsFromDoc(rawLog: RawLog): { exName: string; weight: number }[] {
  const results: { exName: string; weight: number }[] = [];

  Object.entries(rawLog).forEach(([key, value]) => {
    if (key === "date" || !value || typeof value !== "object") return;
    const obj = value as Record<string, unknown>;

    if (DAY_KEY_SET.has(key)) {
      // New format — iterate blocks within this day
      Object.values(obj).forEach((blockVal) => {
        if (!blockVal || typeof blockVal !== "object") return;
        const block = blockVal as { exercises?: Record<string, { loggedWeight?: string }> };
        Object.entries(block.exercises ?? {}).forEach(([exName, data]) => {
          const w = parseFloat(data.loggedWeight ?? "");
          if (!isNaN(w) && w > 0) results.push({ exName, weight: w });
        });
      });
    } else {
      // Old format — key is a block name
      const block = obj as { exercises?: Record<string, { loggedWeight?: string }> };
      Object.entries(block.exercises ?? {}).forEach(([exName, data]) => {
        const w = parseFloat(data.loggedWeight ?? "");
        if (!isNaN(w) && w > 0) results.push({ exName, weight: w });
      });
    }
  });

  return results;
}

function buildExerciseHistories(logs: RawLog[]): ExerciseHistory[] {
  const map = new Map<string, ExEntry[]>();

  logs.forEach((dayLog) => {
    const entries = extractWeightsFromDoc(dayLog);
    entries.forEach(({ exName, weight }) => {
      if (!map.has(exName)) map.set(exName, []);
      map.get(exName)!.push({ date: dayLog.date, weight });
    });
  });

  const result: ExerciseHistory[] = [];
  map.forEach((entries, name) => {
    const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
    const weights = sorted.map((e) => e.weight);
    result.push({
      name,
      data: sorted,
      pr: Math.max(...weights),
      last: weights[weights.length - 1],
      first: weights[0],
      sessions: sorted.length,
    });
  });

  return result.sort((a, b) => b.sessions - a.sessions);
}

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-card-border rounded-lg px-3 py-2 text-xs shadow-lg">
      <p className="text-muted-foreground">{label}</p>
      <p className="text-primary font-bold">{payload[0].value} kg</p>
    </div>
  );
}

export default function MiProgreso() {
  const { user, userDoc } = useAuth();
  const [workoutLogs, setWorkoutLogs] = useState<RawLog[]>([]);
  const [nutritionLogs, setNutritionLogs] = useState<NutritionLog[]>([]);
  const [dailyCalorieGoal, setDailyCalorieGoal] = useState(2000);
  const [filter, setFilter] = useState<FilterType>("30");
  const [selectedExercise, setSelectedExercise] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      getAllWorkoutLogs(user.uid),
      getAllNutritionLogs(user.uid),
    ]).then(([wLogs, nLogs]) => {
      setWorkoutLogs(wLogs as RawLog[]);
      setNutritionLogs(nLogs as NutritionLog[]);
      setLoading(false);
    });
    if (userDoc?.assignedDiet) {
      getDiet(userDoc.assignedDiet).then((d) => {
        if (d && "dailyCalories" in d) setDailyCalorieGoal((d.dailyCalories as number) ?? 2000);
      });
    }
  }, [user, userDoc?.assignedDiet]);

  const now = Date.now();
  const filterDays = filter === "7" ? 7 : filter === "30" ? 30 : 9999;
  const cutoff = new Date(now - filterDays * 86400000);

  const filteredWorkouts = workoutLogs
    .filter((l) => new Date(l.date) >= cutoff)
    .sort((a, b) => a.date.localeCompare(b.date));

  const filteredNutrition = nutritionLogs
    .filter((l) => new Date(l.date) >= cutoff)
    .sort((a, b) => a.date.localeCompare(b.date));

  const exerciseHistories = buildExerciseHistories(filteredWorkouts);
  const selected = selectedExercise
    ? exerciseHistories.find((e) => e.name === selectedExercise) ?? null
    : null;

  const detailData = selected
    ? selected.data.slice(-20).map((d) => ({
        date: d.date.slice(5).replace("-", "/"),
        weight: d.weight,
      }))
    : [];

  const nutritionChartData = filteredNutrition.map((l) => ({
    date: l.date.slice(5).replace("-", "/"),
    calories: l.totals?.calories ?? 0,
    goal: dailyCalorieGoal,
  }));

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const hasData = workoutLogs.length > 0 || nutritionLogs.length > 0;

  return (
    <div className="p-4 md:p-6 space-y-6 pb-24 md:pb-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Mi Progreso</h1>
        <Select value={filter} onValueChange={(v) => setFilter(v as FilterType)}>
          <SelectTrigger className="w-40 bg-card border-card-border" data-testid="select-filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-card border-card-border">
            <SelectItem value="7">Últimos 7 días</SelectItem>
            <SelectItem value="30">Últimos 30 días</SelectItem>
            <SelectItem value="all">Todo el tiempo</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* ─── Exercise progress ─────────────────────────────────────────────── */}
      {exerciseHistories.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Progreso por ejercicio
          </h2>

          {/* Card grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {exerciseHistories.map((ex) => {
              const diff = ex.last - ex.first;
              const pct = ex.first > 0 ? ((diff / ex.first) * 100).toFixed(1) : "0";
              const isUp = diff > 0;
              const isFlat = diff === 0;
              const isSelected = selectedExercise === ex.name;
              const sparkData = ex.data.slice(-8).map((d) => ({ w: d.weight }));

              return (
                <button
                  key={ex.name}
                  onClick={() => setSelectedExercise(isSelected ? null : ex.name)}
                  className={`text-left bg-card border rounded-xl p-4 space-y-3 transition-all hover:border-primary/50
                    ${isSelected ? "border-primary ring-1 ring-primary/30" : "border-card-border"}`}
                  data-testid={`ex-card-${ex.name}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-foreground text-sm leading-tight">{ex.name}</p>
                    <span className={`flex items-center gap-0.5 text-xs font-semibold shrink-0 ${
                      isFlat ? "text-muted-foreground" : isUp ? "text-green-400" : "text-red-400"
                    }`}>
                      {isFlat ? <Minus size={12} /> : isUp ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                      {isFlat ? "—" : `${isUp ? "+" : ""}${diff.toFixed(1)} kg`}
                    </span>
                  </div>

                  {sparkData.length >= 2 ? (
                    <ResponsiveContainer width="100%" height={44}>
                      <LineChart data={sparkData} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
                        <Line
                          type="monotone"
                          dataKey="w"
                          stroke={isUp ? "hsl(142 71% 45%)" : isFlat ? "hsl(0 0% 50%)" : "hsl(354 79% 56%)"}
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-11 flex items-center justify-center">
                      <span className="text-xs text-muted-foreground">1 sesión registrada</span>
                    </div>
                  )}

                  <div className="flex justify-between text-xs">
                    <div>
                      <p className="text-muted-foreground">Récord</p>
                      <p className="text-yellow-400 font-bold flex items-center gap-0.5">
                        <Trophy size={10} /> {ex.pr} kg
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-muted-foreground">Último</p>
                      <p className="text-foreground font-semibold">{ex.last} kg</p>
                    </div>
                    <div className="text-right">
                      <p className="text-muted-foreground">Sesiones</p>
                      <p className="text-foreground font-semibold">{ex.sessions}</p>
                    </div>
                    {ex.sessions >= 2 && (
                      <div className="text-right">
                        <p className="text-muted-foreground">Total</p>
                        <p className={`font-semibold ${isUp ? "text-green-400" : isFlat ? "text-muted-foreground" : "text-red-400"}`}>
                          {isUp ? "+" : ""}{pct}%
                        </p>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Expanded detail chart */}
          {selected && detailData.length > 0 && (
            <div className="bg-card border border-primary/30 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-foreground">{selected.name}</h3>
                <div className="flex items-center gap-1.5 text-sm">
                  <Trophy size={14} className="text-yellow-400" />
                  <span className="text-muted-foreground">Récord:</span>
                  <span className="text-primary font-bold">{selected.pr} kg</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-secondary/50 rounded-lg p-2.5">
                  <p className="text-xs text-muted-foreground">Inicio</p>
                  <p className="text-base font-bold text-foreground">{selected.first} kg</p>
                </div>
                <div className="bg-secondary/50 rounded-lg p-2.5">
                  <p className="text-xs text-muted-foreground">Ahora</p>
                  <p className="text-base font-bold text-primary">{selected.last} kg</p>
                </div>
                <div className="bg-secondary/50 rounded-lg p-2.5">
                  <p className="text-xs text-muted-foreground">Progreso</p>
                  <p className={`text-base font-bold ${selected.last >= selected.first ? "text-green-400" : "text-red-400"}`}>
                    {selected.last >= selected.first ? "+" : ""}{(selected.last - selected.first).toFixed(1)} kg
                  </p>
                </div>
              </div>

              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={detailData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(0 0% 14%)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: "hsl(0 0% 50%)", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "hsl(0 0% 50%)", fontSize: 10 }} axisLine={false} tickLine={false} domain={["auto", "auto"]} unit=" kg" />
                  <Tooltip content={<CustomTooltip />} />
                  <ReferenceLine
                    y={selected.pr}
                    stroke="hsl(38 92% 50%)"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    label={{ value: `PR ${selected.pr}kg`, fill: "hsl(38 92% 50%)", fontSize: 10, position: "insideTopRight" }}
                  />
                  <Line
                    type="monotone"
                    dataKey="weight"
                    stroke="hsl(354 79% 56%)"
                    strokeWidth={2.5}
                    dot={{ fill: "hsl(354 79% 56%)", r: 4 }}
                    activeDot={{ r: 6 }}
                    name="Peso (kg)"
                  />
                </LineChart>
              </ResponsiveContainer>

              <p className="text-xs text-muted-foreground text-center">
                Mostrando las últimas {detailData.length} sesiones con peso registrado
              </p>
            </div>
          )}
        </div>
      )}

      {/* ─── Calories chart ─────────────────────────────────────────────────── */}
      {nutritionChartData.length > 0 && (
        <div className="bg-card border border-card-border rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Calorías diarias</h2>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-blue-500 inline-block" /> Consumidas</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-primary/40 inline-block" /> Objetivo ({dailyCalorieGoal} kcal)</span>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={nutritionChartData} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(0 0% 14%)" vertical={false} />
              <XAxis dataKey="date" tick={{ fill: "hsl(0 0% 50%)", fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: "hsl(0 0% 50%)", fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: "hsl(0 0% 10%)", border: "1px solid hsl(0 0% 16%)", borderRadius: 8, fontSize: 12 }} />
              <Bar dataKey="calories" fill="hsl(217 91% 60%)" radius={[3, 3, 0, 0]} name="Calorías" />
              <Bar dataKey="goal" fill="hsl(354 79% 56%)" radius={[3, 3, 0, 0]} name="Objetivo" opacity={0.25} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* ─── Records table ──────────────────────────────────────────────────── */}
      {exerciseHistories.length > 0 && (
        <div className="bg-card border border-card-border rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-card-border flex items-center gap-2">
            <Trophy size={14} className="text-yellow-400" />
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Récords personales</h2>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-card-border">
                <th className="text-left px-5 py-2.5 text-muted-foreground font-medium">Ejercicio</th>
                <th className="text-right px-5 py-2.5 text-muted-foreground font-medium">Récord</th>
                <th className="text-right px-5 py-2.5 text-muted-foreground font-medium hidden sm:table-cell">Sesiones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {exerciseHistories
                .slice()
                .sort((a, b) => b.pr - a.pr)
                .map((ex) => (
                  <tr
                    key={ex.name}
                    className="hover:bg-secondary/30 transition-colors cursor-pointer"
                    onClick={() => setSelectedExercise(selectedExercise === ex.name ? null : ex.name)}
                    data-testid={`record-${ex.name}`}
                  >
                    <td className="px-5 py-2.5 text-foreground">{ex.name}</td>
                    <td className="px-5 py-2.5 text-right text-primary font-bold">{ex.pr} kg</td>
                    <td className="px-5 py-2.5 text-right text-muted-foreground hidden sm:table-cell">{ex.sessions}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {!hasData && (
        <div className="text-center text-muted-foreground py-16">
          <Trophy size={40} className="mx-auto mb-3 opacity-30" />
          <p>Empieza a entrenar y registrar tu alimentación para ver tu progreso aquí</p>
        </div>
      )}
    </div>
  );
}
