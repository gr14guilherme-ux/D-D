import { useEffect, useState } from "react";
import { getAllAccessLogs, getAllWorkoutLogs, getAllNutritionLogs } from "@/lib/firestore-utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { DAY_LABELS, DAY_KEYS, formatDate } from "@/lib/utils-fitflow";
import { CalendarDays, ChevronLeft, ChevronRight, ChevronsUpDown, Dumbbell } from "lucide-react";

const DAY_KEY_SET = new Set(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]);
const WEEKDAY_SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

interface Client { id: string; name: string; }
interface Props { client: Client; open: boolean; onClose: () => void; }

type RawLog = { date: string; [key: string]: unknown };
type AccessLog = { date: string };
type NutritionLog = { date: string; totals?: { calories?: number; protein?: number; carbs?: number; fat?: number } };

/**
 * Handles both log formats:
 * - New: { monday: { "Bloque A": { exercises: { "Sentadilla": { loggedWeight } } } } }
 * - Old: { "Bloque A": { exercises: { "Sentadilla": { loggedWeight } } } }
 */
function extractWeightsFromDoc(rawLog: RawLog): { exName: string; weight: number }[] {
  const results: { exName: string; weight: number }[] = [];

  Object.entries(rawLog).forEach(([key, value]) => {
    if (key === "date" || !value || typeof value !== "object") return;
    const obj = value as Record<string, unknown>;

    if (DAY_KEY_SET.has(key)) {
      Object.values(obj).forEach((blockVal) => {
        if (!blockVal || typeof blockVal !== "object") return;
        const block = blockVal as { exercises?: Record<string, { loggedWeight?: string }> };
        Object.entries(block.exercises ?? {}).forEach(([exName, data]) => {
          const w = parseFloat(data.loggedWeight ?? "");
          if (!isNaN(w) && w > 0) results.push({ exName, weight: w });
        });
      });
    } else {
      const block = obj as { exercises?: Record<string, { loggedWeight?: string }> };
      Object.entries(block.exercises ?? {}).forEach(([exName, data]) => {
        const w = parseFloat(data.loggedWeight ?? "");
        if (!isNaN(w) && w > 0) results.push({ exName, weight: w });
      });
    }
  });

  return results;
}

function hasCompletedWorkout(rawLog: RawLog): boolean {
  return Object.entries(rawLog).some(([key, value]) => {
    if (key === "date" || !value || typeof value !== "object") return false;
    const dayOrBlock = value as Record<string, unknown>;
    const blocks = DAY_KEY_SET.has(key) ? Object.values(dayOrBlock) : [dayOrBlock];
    return blocks.some((blockValue) => {
      if (!blockValue || typeof blockValue !== "object") return false;
      const block = blockValue as { exercises?: Record<string, { completed?: boolean }> };
      return Object.values(block.exercises ?? {}).some((exercise) => exercise?.completed === true);
    });
  });
}

export default function ClientProgressViewer({ client, open, onClose }: Props) {
  const [workoutLogs, setWorkoutLogs] = useState<RawLog[]>([]);
  const [nutritionLogs, setNutritionLogs] = useState<NutritionLog[]>([]);
  const [accessLogs, setAccessLogs] = useState<AccessLog[]>([]);
  const [selectedExercise, setSelectedExercise] = useState<string>("");
  const [exerciseSearch, setExerciseSearch] = useState("");
  const [exercisePickerOpen, setExercisePickerOpen] = useState(false);
  const [filter, setFilter] = useState<"7" | "30" | "all">("30");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    Promise.all([
      getAllWorkoutLogs(client.id),
      getAllNutritionLogs(client.id),
      getAllAccessLogs(client.id),
    ]).then(([wLogs, nLogs, aLogs]) => {
      if (cancelled) return;
      setWorkoutLogs(wLogs as RawLog[]);
      setNutritionLogs(nLogs as NutritionLog[]);
      setAccessLogs(aLogs as AccessLog[]);
    }).catch((error) => {
      if (cancelled) return;
      console.error("No se pudo cargar el progreso del cliente", error);
      setLoadError(true);
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => { cancelled = true; };
  }, [open, client.id, reloadKey]);

  const now = Date.now();
  const filterDays = filter === "7" ? 7 : filter === "30" ? 30 : 9999;
  const cutoff = new Date(now - filterDays * 86400000);

  const filteredWorkouts = workoutLogs
    .filter((l) => new Date(l.date) >= cutoff)
    .sort((a, b) => a.date.localeCompare(b.date));
  const filteredNutrition = nutritionLogs
    .filter((l) => new Date(l.date) >= cutoff)
    .sort((a, b) => a.date.localeCompare(b.date));

  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const monthStart = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingEmptyDays = (monthStart.getDay() + 6) % 7;
  const calendarCellCount = Math.ceil((leadingEmptyDays + daysInMonth) / 7) * 7;
  const calendarDays = Array.from({ length: calendarCellCount }, (_, index) => {
    const day = index - leadingEmptyDays + 1;
    if (day < 1 || day > daysInMonth) return null;
    const date = formatDate(new Date(year, month, day));
    return {
      date,
      day,
      hasAccess: accessLogs.some((log) => log.date === date),
      hasWorkout: workoutLogs.some((log) => log.date === date && hasCompletedWorkout(log)),
    };
  });
  const accessDaysThisMonth = calendarDays.filter((day) => day?.hasAccess).length;
  const workoutDaysThisMonth = calendarDays.filter((day) => day?.hasWorkout).length;

  // Build exercise -> history map
  const exerciseMap = new Map<string, { date: string; weight: number }[]>();
  filteredWorkouts.forEach((dayLog) => {
    extractWeightsFromDoc(dayLog).forEach(({ exName, weight }) => {
      if (!exerciseMap.has(exName)) exerciseMap.set(exName, []);
      exerciseMap.get(exName)!.push({ date: dayLog.date.slice(5), weight });
    });
  });
  const exercises = Array.from(exerciseMap.keys()).sort();
  const filteredExercises = exercises.filter((exercise) =>
    exercise.toLocaleLowerCase("es").includes(exerciseSearch.trim().toLocaleLowerCase("es")),
  );

  const weightData = (exerciseMap.get(selectedExercise) ?? []).map((d) => ({
    date: d.date.replace("-", "/"),
    weight: d.weight,
  }));
  const maxWeight = weightData.length > 0 ? Math.max(...weightData.map((d) => d.weight)) : 0;

  const nutritionChartData = filteredNutrition.map((l) => ({
    date: l.date.slice(5).replace("-", "/"),
    calories: l.totals?.calories ?? 0,
  }));

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl bg-card border-card-border max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Progreso de {client.name}</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-8">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : loadError ? (
          <div className="space-y-3 py-8 text-center">
            <p className="text-destructive">
              No se pudieron cargar los registros de este cliente.
            </p>
            <Button variant="outline" size="sm" onClick={() => setReloadKey((key) => key + 1)} data-testid="button-retry-progress">
              Reintentar
            </Button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Filter */}
            <div className="flex justify-end">
              <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
                <SelectTrigger className="w-40 bg-background" data-testid="select-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card border-card-border">
                  <SelectItem value="7">Últimos 7 días</SelectItem>
                  <SelectItem value="30">Últimos 30 días</SelectItem>
                  <SelectItem value="all">Todo</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Monthly access and workout calendar */}
            <div className="space-y-3 rounded-xl border border-card-border bg-background/40 p-3 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarDays size={17} className="text-primary" />
                  <h3 className="text-sm font-semibold text-foreground">Actividad del cliente</h3>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setCalendarMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}
                    aria-label="Mes anterior"
                    data-testid="button-calendar-previous-month"
                  >
                    <ChevronLeft size={17} />
                  </Button>
                  <span className="min-w-28 text-center text-sm font-semibold capitalize" data-testid="text-calendar-month">
                    {calendarMonth.toLocaleDateString("es-ES", { month: "long", year: "numeric" })}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setCalendarMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}
                    aria-label="Mes siguiente"
                    data-testid="button-calendar-next-month"
                  >
                    <ChevronRight size={17} />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAY_SHORT.map((day, index) => (
                  <span key={day} title={DAY_LABELS[DAY_KEYS[index]]} className="py-1 text-[10px] font-medium text-muted-foreground sm:text-xs">
                    {day}
                  </span>
                ))}
                {calendarDays.map((calendarDay, index) => calendarDay ? (
                  <div
                    key={calendarDay.date}
                    title={`${calendarDay.date}${calendarDay.hasAccess ? " · Acceso" : ""}${calendarDay.hasWorkout ? " · Entrenamiento" : ""}`}
                    aria-label={`${calendarDay.date}${calendarDay.hasAccess ? ", acceso a la app" : ""}${calendarDay.hasWorkout ? ", entrenamiento registrado" : ""}`}
                    data-testid={`calendar-day-${calendarDay.date}`}
                    className={`flex min-h-11 flex-col items-center justify-center rounded-md border text-xs ${
                      calendarDay.date === formatDate(new Date())
                        ? "border-primary/60 bg-primary/5"
                        : "border-transparent bg-card"
                    }`}
                  >
                    <span className="tabular-nums">{calendarDay.day}</span>
                    <span className="mt-1 flex h-1.5 items-center gap-1" aria-hidden="true">
                      {calendarDay.hasAccess && <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />}
                      {calendarDay.hasWorkout && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                    </span>
                  </div>
                ) : (
                  <div key={`empty-${index}`} aria-hidden="true" className="min-h-11" />
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-card-border pt-3 text-xs text-muted-foreground">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-sky-400" /> Acceso a la app
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-primary" /> Entrenamiento completado
                  </span>
                </div>
                <span>{accessDaysThisMonth} accesos · {workoutDaysThisMonth} entrenamientos</span>
              </div>
            </div>

            {/* Exercise weight chart */}
            {exercises.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  Progreso de peso
                </h3>
                <Popover open={exercisePickerOpen} onOpenChange={setExercisePickerOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={exercisePickerOpen}
                      className="w-full justify-between bg-background font-normal"
                      data-testid="button-search-exercise"
                    >
                      <span className="truncate">{selectedExercise || "Buscar ejercicio..."}</span>
                      <ChevronsUpDown size={15} className="ml-2 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
                    <Command shouldFilter={false}>
                      <CommandInput
                        placeholder="Escribe el nombre del ejercicio..."
                        value={exerciseSearch}
                        onValueChange={setExerciseSearch}
                        data-testid="input-search-progress-exercise"
                      />
                      <CommandList>
                        {filteredExercises.length === 0 ? (
                          <CommandEmpty>No hay ejercicios con ese nombre.</CommandEmpty>
                        ) : filteredExercises.map((exercise) => (
                          <CommandItem
                            key={exercise}
                            value={exercise}
                            onSelect={() => {
                              setSelectedExercise(exercise);
                              setExerciseSearch("");
                              setExercisePickerOpen(false);
                            }}
                            data-testid={`option-progress-exercise-${exercise}`}
                          >
                            <Dumbbell size={14} className="text-muted-foreground" />
                            {exercise}
                          </CommandItem>
                        ))}
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                {selectedExercise && (
                  weightData.length > 0 ? (
                    <>
                      <p className="text-xs text-muted-foreground">
                        Récord personal: <span className="text-primary font-bold">{maxWeight} kg</span>
                      </p>
                      <ResponsiveContainer width="100%" height={160}>
                        <LineChart data={weightData} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(0 0% 16%)" vertical={false} />
                          <XAxis dataKey="date" tick={{ fill: "hsl(0 0% 63%)", fontSize: 11 }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fill: "hsl(0 0% 63%)", fontSize: 11 }} axisLine={false} tickLine={false} unit=" kg" />
                          <Tooltip contentStyle={{ background: "hsl(0 0% 10%)", border: "1px solid hsl(0 0% 16%)", borderRadius: 8, fontSize: 12 }} />
                          <Line type="monotone" dataKey="weight" stroke="hsl(354 79% 56%)" strokeWidth={2} dot={{ fill: "hsl(354 79% 56%)" }} name="Peso (kg)" />
                        </LineChart>
                      </ResponsiveContainer>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-4">Sin datos registrados para este ejercicio</p>
                  )
                )}
              </div>
            )}

            {/* Nutrition chart */}
            {nutritionChartData.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  Calorías registradas
                </h3>
                <ResponsiveContainer width="100%" height={150}>
                  <BarChart data={nutritionChartData} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(0 0% 16%)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: "hsl(0 0% 63%)", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "hsl(0 0% 63%)", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: "hsl(0 0% 10%)", border: "1px solid hsl(0 0% 16%)", borderRadius: 8, fontSize: 12 }} />
                    <Bar dataKey="calories" fill="hsl(217 91% 60%)" radius={[3, 3, 0, 0]} name="Calorías" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {workoutLogs.length === 0 && nutritionLogs.length === 0 && accessLogs.length === 0 && (
              <p className="text-center text-muted-foreground py-6">
                Este cliente aún no ha registrado entrenamientos ni nutrición
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
