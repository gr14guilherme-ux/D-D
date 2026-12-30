import { DAY_KEYS, type DayKey } from "@/lib/utils-fitflow";

export interface RoutineAssignmentSource {
  id: string;
  assignedTo?: string[];
}

export interface ClientAssignmentSource {
  id: string;
  name: string;
  assignedRoutine?: string | null;
}

export type WorkoutLog = Record<string, unknown> & { date: string };

export interface WorkoutDayData {
  hasRecord: boolean;
  blocks: Record<string, unknown>;
}

const weekdayKeySet = new Set<string>(DAY_KEYS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getAssignedClients<T extends ClientAssignmentSource>(
  routine: RoutineAssignmentSource | undefined,
  clients: T[],
): T[] {
  if (!routine) return [];
  const assignedIds = Array.isArray(routine.assignedTo)
    ? new Set(routine.assignedTo.filter((id): id is string => typeof id === "string"))
    : new Set(clients.filter((client) => client.assignedRoutine === routine.id).map((client) => client.id));
  return clients
    .filter((client) => {
      if (typeof client.assignedRoutine === "string") return client.assignedRoutine === routine.id;
      if (client.assignedRoutine === null) return false;
      return assignedIds.has(client.id);
    })
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

function getLegacyDayLog(log: WorkoutLog | undefined): WorkoutDayData {
  if (!log) return { hasRecord: false, blocks: {} };
  const legacyBlocks = Object.fromEntries(
    Object.entries(log).filter(([key, value]) =>
      key !== "date" && !weekdayKeySet.has(key) && isRecord(value) && isRecord(value.exercises),
    ),
  );
  return { hasRecord: Object.keys(legacyBlocks).length > 0, blocks: legacyBlocks };
}

export function getDayLog(
  logsByDate: Map<string, WorkoutLog>,
  weekLogs: WorkoutLog[],
  dateKey: string,
  dayKey: DayKey,
): WorkoutDayData {
  const sameDateLog = logsByDate.get(dateKey);
  // Clients can choose another weekday tab while logging. Prefer the latest
  // matching weekday stored anywhere within this calendar week, including the
  // document whose date matches the weekday.
  const matchingWeekdayLog = [...weekLogs]
    .sort((a, b) => b.date.localeCompare(a.date))
    .find((log) => isRecord(log[dayKey]));
  if (matchingWeekdayLog) {
    return { hasRecord: true, blocks: matchingWeekdayLog[dayKey] as Record<string, unknown> };
  }

  // Older workout documents stored a day's blocks directly at the document root.
  return getLegacyDayLog(sameDateLog);
}

export function isExerciseComplete(dayData: WorkoutDayData, blockName: string, exerciseName: string): boolean {
  const block = dayData.blocks[blockName];
  if (!isRecord(block) || !isRecord(block.exercises)) return false;
  const exercise = block.exercises[exerciseName];
  return isRecord(exercise) && exercise.completed === true;
}
