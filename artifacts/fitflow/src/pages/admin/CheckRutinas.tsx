import { useEffect, useMemo, useState } from "react";
import {
  getAllRoutines,
  getAllUsers,
  getRoutineAssignmentHistory,
  getWorkoutLogsForDateRange,
  type RoutineAssignmentHistoryRecord,
} from "@/lib/firestore-utils";
import { DAY_LABELS, formatDate, type DayKey } from "@/lib/utils-fitflow";
import { CheckRutinasView, type CheckRutinasViewProps } from "@/components/admin/CheckRutinasView";
import { getAssignedClients, getDayLog, isExerciseComplete, type WorkoutLog } from "@/lib/check-rutinas-utils";

interface RoutineExercise {
  name?: string;
}

interface RoutineBlock {
  blockName?: string;
  exercises?: RoutineExercise[];
}

interface RoutineDay {
  blocks?: RoutineBlock[];
}

interface RoutineRecord {
  id: string;
  name?: string;
  assignedTo?: string[];
  days?: Partial<Record<DayKey, RoutineDay>>;
  [key: string]: unknown;
}

interface ClientRecord {
  id: string;
  name: string;
  email: string;
  role?: string;
  assignedRoutine?: string | null;
}

const weekdayKeys: DayKey[] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function dateFromKey(dateKey: string): Date {
  return new Date(`${dateKey}T12:00:00`);
}

function getMonday(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const daysSinceMonday = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - daysSinceMonday);
  return monday;
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  result.setDate(result.getDate() + days);
  return result;
}

export default function AdminCheckRutinas() {
  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [weekAssignments, setWeekAssignments] = useState<RoutineAssignmentHistoryRecord[]>([]);
  const [historyLoadedKey, setHistoryLoadedKey] = useState<string | null>(null);
  const [selectedRoutineId, setSelectedRoutineId] = useState("");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [weekStart, setWeekStart] = useState(() => formatDate(getMonday(new Date())));
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [logsLoading, setLogsLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<{ queryKey: string; message: string } | null>(null);
  const [logsError, setLogsError] = useState<{ queryKey: string; message: string } | null>(null);
  const [logsLoadedKey, setLogsLoadedKey] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const currentLogQueryKey = `${selectedClientId}|${weekStart}|${retryKey}`;
  const currentHistoryQueryKey = `${weekStart}|${retryKey}`;

  useEffect(() => {
    let cancelled = false;
    setWeekAssignments([]);
    setHistoryLoadedKey(null);
    setHistoryError(null);
    getRoutineAssignmentHistory(weekStart)
      .then((history) => {
        if (cancelled) return;
        setWeekAssignments(history);
        setHistoryLoadedKey(currentHistoryQueryKey);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("No se pudo cargar el historial semanal de rutinas", error);
        setHistoryLoadedKey(currentHistoryQueryKey);
        setHistoryError({
          queryKey: currentHistoryQueryKey,
          message: "No se pudo cargar el historial de asignaciones. Inténtalo de nuevo.",
        });
      });

    return () => { cancelled = true; };
  }, [weekStart, retryKey]);

  useEffect(() => {
    let cancelled = false;
    setCatalogLoading(true);
    setCatalogError(null);

    Promise.all([getAllRoutines(), getAllUsers()])
      .then(([routineData, userData]) => {
        if (cancelled) return;
        const nextRoutines = (routineData as unknown as RoutineRecord[])
          .filter((routine) => typeof routine.id === "string")
          .map((routine) => ({ ...routine, name: typeof routine.name === "string" ? routine.name : "Rutina sin nombre" }));
        const nextClients = (userData as unknown as ClientRecord[])
          .filter((client) => client.role === "client" && typeof client.id === "string")
          .map((client) => ({
            ...client,
            name: typeof client.name === "string" && client.name.trim()
              ? client.name.trim()
              : typeof client.email === "string" && client.email.trim()
                ? client.email.trim()
                : "Cliente sin nombre",
            email: typeof client.email === "string" ? client.email : "",
          }));

        setRoutines(nextRoutines);
        setClients(nextClients);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("No se pudieron cargar las rutinas asignadas", error);
        setCatalogError("No se pudieron cargar las rutinas y clientes. Comprueba la conexión e inténtalo de nuevo.");
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });

    return () => { cancelled = true; };
  }, [retryKey]);

  const selectedRoutine = routines.find((routine) => routine.id === selectedRoutineId);
  const historyReady = historyLoadedKey === currentHistoryQueryKey;
  const historicalAssignments = historyReady ? weekAssignments : [];
  const hasHistoricalAssignments = historicalAssignments.length > 0;
  const selectedHistoricalAssignment = historicalAssignments.find(
    (assignment) => assignment.routineId === selectedRoutineId,
  );
  const selectedRoutineSnapshot = selectedHistoricalAssignment?.routineSnapshot as RoutineRecord | undefined;
  const displayedRoutine = hasHistoricalAssignments
    ? selectedRoutineSnapshot
    : selectedRoutine;
  const assignmentContext: CheckRutinasViewProps["assignmentContext"] = hasHistoricalAssignments
    ? "historical"
    : weekStart === formatDate(getMonday(new Date()))
      ? "current"
      : "no-history";

  const routineOptions = useMemo(
    () => {
      const weekHistory = historyLoadedKey === currentHistoryQueryKey ? weekAssignments : [];
      if (weekHistory.length > 0) {
        const counts = new Map<string, { name: string; count: number }>();
        weekHistory.forEach((assignment) => {
          const current = counts.get(assignment.routineId);
          counts.set(assignment.routineId, {
            name: assignment.routineName || "Rutina sin nombre",
            count: (current?.count ?? 0) + 1,
          });
        });
        return [...counts.entries()]
          .map(([id, value]) => ({ id, name: value.name, assignedClientCount: value.count }))
          .sort((a, b) => a.name.localeCompare(b.name, "es"));
      }
      return routines
        .map((routine) => ({
          id: routine.id,
          name: routine.name ?? "Rutina sin nombre",
          assignedClientCount: getAssignedClients(routine, clients).length,
        }))
        .filter((routine) => routine.assignedClientCount > 0)
        .sort((a, b) => a.name.localeCompare(b.name, "es"));
    },
    [routines, clients, weekAssignments, historyLoadedKey, currentHistoryQueryKey],
  );
  const assignedClients = useMemo(() => {
    if (hasHistoricalAssignments) {
      return historicalAssignments
        .filter((assignment) => assignment.routineId === selectedRoutineId)
        .map((assignment) => ({
          id: assignment.clientId,
          name: assignment.clientName || "Cliente sin nombre",
          email: assignment.clientEmail || "",
          role: "client",
          assignedRoutine: assignment.routineId,
        }));
    }
    return getAssignedClients(selectedRoutine, clients);
  }, [hasHistoricalAssignments, historicalAssignments, selectedRoutineId, selectedRoutine, clients]);

  useEffect(() => {
    if (!historyReady) return;
    if (routineOptions.length === 0) {
      setSelectedRoutineId("");
      setSelectedClientId("");
      return;
    }

    const nextRoutineId = routineOptions.some((routine) => routine.id === selectedRoutineId)
      ? selectedRoutineId
      : routineOptions[0].id;
    const nextClients = hasHistoricalAssignments
      ? historicalAssignments.filter((assignment) => assignment.routineId === nextRoutineId)
      : getAssignedClients(routines.find((routine) => routine.id === nextRoutineId), clients);
    const nextClientId = nextClients.some((client) => client.id === selectedClientId)
      ? selectedClientId
      : nextClients[0]?.id ?? "";
    if (selectedRoutineId !== nextRoutineId) setSelectedRoutineId(nextRoutineId);
    if (selectedClientId !== nextClientId) setSelectedClientId(nextClientId);
  }, [
    historyReady,
    routineOptions,
    hasHistoricalAssignments,
    historicalAssignments,
    routines,
    clients,
    selectedRoutineId,
    selectedClientId,
  ]);

  useEffect(() => {
    let cancelled = false;
    setWorkoutLogs([]);
    setLogsError(null);
    setLogsLoadedKey(null);

    if (!selectedClientId) {
      setLogsLoading(false);
      return () => { cancelled = true; };
    }

    const startDate = weekStart;
    const endDate = formatDate(addDays(dateFromKey(weekStart), 6));
    const queryKey = `${selectedClientId}|${weekStart}|${retryKey}`;
    setLogsLoading(true);
    getWorkoutLogsForDateRange(selectedClientId, startDate, endDate)
      .then((logs) => {
        if (cancelled) return;
        setWorkoutLogs(logs as WorkoutLog[]);
        setLogsLoadedKey(queryKey);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("No se pudo cargar el registro semanal de la rutina", error);
        setLogsError({ queryKey, message: "No se pudo cargar el registro de esta semana. Inténtalo de nuevo." });
      })
      .finally(() => {
        if (!cancelled) setLogsLoading(false);
      });

    return () => { cancelled = true; };
  }, [selectedClientId, weekStart, retryKey]);

  const weekDates = useMemo(() => {
    const start = dateFromKey(weekStart);
    return Array.from({ length: 7 }, (_, index) => {
      const date = addDays(start, index);
      return { date, dateKey: formatDate(date), dayKey: weekdayKeys[date.getDay()] };
    });
  }, [weekStart]);

  const weekLabel = useMemo(() => {
    const first = weekDates[0]?.date;
    const last = weekDates[6]?.date;
    if (!first || !last) return "";
    const startLabel = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(first);
    const endLabel = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" }).format(last);
    return `${startLabel} – ${endLabel}`;
  }, [weekDates]);

  const logsByDate = useMemo(
    () => new Map(workoutLogs.map((log) => [log.date, log])),
    [workoutLogs],
  );

  const days: CheckRutinasViewProps["days"] = displayedRoutine
    ? weekDates.map(({ dateKey, dayKey }) => {
      const routineBlocks = Array.isArray(displayedRoutine.days?.[dayKey]?.blocks)
        ? (displayedRoutine.days?.[dayKey]?.blocks ?? []).filter(
          (block): block is RoutineBlock => Boolean(block) && typeof block === "object",
        )
        : [];
      const dayData = getDayLog(logsByDate, workoutLogs, dateKey, dayKey);
      const blocks = routineBlocks.map((block, blockIndex) => {
        const blockName = typeof block.blockName === "string" && block.blockName.trim()
          ? block.blockName
          : `Bloque ${blockIndex + 1}`;
        const exercises = (Array.isArray(block.exercises) ? block.exercises : [])
          .filter((exercise): exercise is RoutineExercise =>
            Boolean(exercise) && typeof exercise === "object" && typeof exercise.name === "string" && exercise.name.trim().length > 0,
          )
          .map((exercise) => {
            const name = exercise.name!.trim();
            const completed = isExerciseComplete(dayData, blockName, name);
            return {
              name,
              status: completed ? "completed" as const : dayData.hasRecord ? "pending" as const : "no-record" as const,
            };
          });
        return { blockName, exercises };
      });
      const plannedExerciseCount = blocks.reduce((total, block) => total + block.exercises.length, 0);
      const completedExerciseCount = blocks.reduce(
        (total, block) => total + block.exercises.filter((exercise) => exercise.status === "completed").length,
        0,
      );

      return {
        key: dayKey,
        label: DAY_LABELS[dayKey],
        date: dateKey,
        hasRecord: dayData.hasRecord,
        completedExerciseCount,
        plannedExerciseCount,
        blocks,
      };
    })
    : [];

  const shiftWeek = (amount: number) => {
    setWeekStart((current) => formatDate(addDays(dateFromKey(current), amount * 7)));
  };

  const handleRoutineChange = (routineId: string) => {
    const routine = routines.find((entry) => entry.id === routineId);
    setSelectedRoutineId(routineId);
    if (hasHistoricalAssignments) {
      setSelectedClientId(historicalAssignments.find((assignment) => assignment.routineId === routineId)?.clientId ?? "");
    } else {
      setSelectedClientId(getAssignedClients(routine, clients)[0]?.id ?? "");
    }
  };

  const handleClientChange = (clientId: string) => setSelectedClientId(clientId);
  const handleRetry = () => setRetryKey((current) => current + 1);
  const visibleLogsError = logsError?.queryKey === currentLogQueryKey ? logsError.message : null;
  const visibleHistoryError = historyError?.queryKey === currentHistoryQueryKey ? historyError.message : null;

  return (
    <CheckRutinasView
      routineOptions={routineOptions}
      clients={assignedClients.map((client) => ({
        id: client.id,
        name: client.name ?? "Cliente sin nombre",
        email: client.email ?? "",
      }))}
      selectedRoutineId={selectedRoutineId}
      assignmentContext={assignmentContext}
      onRoutineChange={handleRoutineChange}
      selectedClientId={selectedClientId}
      onClientChange={handleClientChange}
      weekLabel={weekLabel}
      onPreviousWeek={() => shiftWeek(-1)}
      onNextWeek={() => shiftWeek(1)}
      onCurrentWeek={() => setWeekStart(formatDate(getMonday(new Date())))}
      days={days}
      loading={catalogLoading || !historyReady || logsLoading || Boolean(selectedClientId && logsLoadedKey !== currentLogQueryKey && !visibleLogsError)}
      error={catalogError ?? visibleHistoryError ?? visibleLogsError}
      onRetry={handleRetry}
    />
  );
}
