import { useEffect, useState, useCallback, useRef } from "react";
import { onSnapshot, doc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { getRoutine, updateStreak } from "@/lib/firestore-utils";
import { getActiveStreak, getTodayDayKey, DAY_KEYS, DAY_LABELS, type DayKey, todayStr } from "@/lib/utils-fitflow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Play, ChevronDown, ChevronUp, Flame, Trophy } from "lucide-react";
import { toast } from "sonner";

interface ExerciseRow {
  name: string;
  sets: number;
  reps: string;
  restSeconds: number;
  suggestedWeight: string;
  notes: string;
  videoUrl: string;
}
interface Block { blockName: string; exercises: ExerciseRow[]; }
interface Routine { name: string; days: Record<DayKey, { blocks: Block[] }>; }
interface ExLog { completed: boolean; loggedWeight: string; }

type DayBlocks = Record<string, { exercises: Record<string, ExLog> }>;
type WorkoutDoc = Partial<Record<DayKey, DayBlocks>>;

// ─── Streak banner ──────────────────────────────────────────────────────────
function StreakBadge({ streak, record }: { streak: number; record: number }) {
  const isOnFire = streak >= 3;
  const isRecord = streak > 0 && streak === record && record >= 2;

  return (
    <div
      className="relative overflow-hidden rounded-2xl p-4 flex items-center gap-4"
      style={{
        background: streak === 0
          ? "linear-gradient(135deg, hsl(var(--card)) 0%, hsl(var(--secondary)) 100%)"
          : "linear-gradient(135deg, #7f1d1d 0%, #991b1b 40%, #dc2626 75%, #ef4444 100%)",
        boxShadow: streak > 0
          ? "0 0 32px rgba(239,68,68,0.35), 0 4px 16px rgba(0,0,0,0.4)"
          : "0 4px 16px rgba(0,0,0,0.25)",
      }}
    >
      {/* ambient glow pulser — only when active */}
      {streak > 0 && (
        <span
          className="absolute inset-0 rounded-2xl animate-pulse"
          style={{
            background: "radial-gradient(ellipse at 20% 50%, rgba(251,146,60,0.18) 0%, transparent 65%)",
            pointerEvents: "none",
          }}
        />
      )}

      {/* Flame icon */}
      <div
        className="relative shrink-0 flex items-center justify-center rounded-xl"
        style={{
          width: 64,
          height: 64,
          background: streak > 0
            ? "radial-gradient(circle, rgba(251,191,36,0.25) 0%, rgba(239,68,68,0.1) 100%)"
            : "rgba(255,255,255,0.05)",
        }}
      >
        <Flame
          size={40}
          strokeWidth={1.5}
          className={streak > 0 ? "drop-shadow-lg" : "text-muted-foreground"}
          style={streak > 0 ? { color: "#fbbf24", filter: "drop-shadow(0 0 10px rgba(251,191,36,0.6))" } : {}}
        />
      </div>

      {/* Numbers */}
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <span
            className="font-black leading-none tabular-nums"
            style={{
              fontSize: "clamp(2.5rem, 8vw, 3.5rem)",
              color: streak > 0 ? "#fef3c7" : "hsl(var(--muted-foreground))",
              textShadow: streak > 0 ? "0 2px 12px rgba(251,191,36,0.4)" : "none",
              letterSpacing: "-0.03em",
            }}
          >
            {streak}
          </span>
          <span
            className="font-semibold uppercase tracking-widest text-xs"
            style={{ color: streak > 0 ? "rgba(254,243,199,0.7)" : "hsl(var(--muted-foreground))" }}
          >
            {streak === 1 ? "día" : "días"}
          </span>
        </div>
        <p
          className="text-sm font-semibold mt-0.5 truncate"
          style={{ color: streak > 0 ? "rgba(254,243,199,0.9)" : "hsl(var(--muted-foreground))" }}
        >
          {streak === 0
            ? "Sin racha — ¡empieza hoy!"
            : isOnFire
              ? "🔥 ¡Estás en racha!"
              : "Racha activa"}
        </p>
        {record > 0 && (
          <div className="flex items-center gap-1 mt-1">
            <Trophy size={11} style={{ color: streak > 0 ? "rgba(254,243,199,0.55)" : "hsl(var(--muted-foreground))" }} />
            <span
              className="text-xs"
              style={{ color: streak > 0 ? "rgba(254,243,199,0.55)" : "hsl(var(--muted-foreground))" }}
            >
              Récord: {record} {record === 1 ? "día" : "días"}
            </span>
            {isRecord && (
              <span className="ml-1 text-xs font-bold" style={{ color: "#fbbf24" }}>
                ★ Nuevo récord
              </span>
            )}
          </div>
        )}
      </div>

      {/* Right decorative streak number watermark */}
      {streak > 0 && (
        <span
          className="absolute right-3 top-1/2 -translate-y-1/2 font-black select-none pointer-events-none"
          style={{
            fontSize: "clamp(4rem, 14vw, 7rem)",
            color: "rgba(255,255,255,0.04)",
            lineHeight: 1,
            letterSpacing: "-0.05em",
          }}
        >
          {streak}
        </span>
      )}
    </div>
  );
}

// ─── Main component ─────────────────────────────────────────────────────────
export default function MiRutina() {
  const { user, userDoc } = useAuth();
  const [routine, setRoutine] = useState<Routine | null>(null);
  const [activeDay, setActiveDay] = useState<DayKey>(getTodayDayKey());
  const [workoutDoc, setWorkoutDoc] = useState<WorkoutDoc>({});
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [dateStr, setDateStr] = useState(todayStr);
  const weightSaveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const streakUpdatedDateRef = useRef<string | null>(null);

  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = window.setTimeout(() => setDateStr(todayStr()), nextMidnight.getTime() - now.getTime() + 50);
    return () => window.clearTimeout(timer);
  }, [dateStr]);

  useEffect(() => {
    if (!user || !userDoc?.assignedRoutine) { setLoading(false); return; }
    getRoutine(userDoc.assignedRoutine).then((r) => setRoutine(r as Routine | null));
  }, [user, userDoc?.assignedRoutine]);

  // Real-time listener for today's workout doc
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, "logs", user.uid, "workouts", dateStr), (snap) => {
      setWorkoutDoc((snap.exists() ? snap.data() : {}) as WorkoutDoc);
      setLoading(false);
    });
    return unsub;
  }, [user, dateStr]);

  const saveDoc = useCallback(async (newDoc: WorkoutDoc) => {
    if (!user) return;
    await setDoc(doc(db, "logs", user.uid, "workouts", dateStr), newDoc, { merge: true });
  }, [user, dateStr]);

  // ─── Toggle exercise completion + streak trigger ─────────────────────────
  const toggleComplete = (blockName: string, exName: string, checked: boolean) => {
    const todayKey = getTodayDayKey();
    const prevDay = workoutDoc[activeDay] ?? {};
    const prevEx = prevDay[blockName]?.exercises ?? {};
    const newDoc: WorkoutDoc = {
      ...workoutDoc,
      [activeDay]: {
        ...prevDay,
        [blockName]: {
          exercises: {
            ...prevEx,
            [exName]: { completed: checked, loggedWeight: prevEx[exName]?.loggedWeight ?? "" },
          },
        },
      },
    };
    setWorkoutDoc(newDoc);
    saveDoc(newDoc).catch(() => toast.error("Error al guardar"));

    // Update streak on first completion of today
    if (checked && activeDay === todayKey && user && streakUpdatedDateRef.current !== dateStr) {
      streakUpdatedDateRef.current = dateStr;
      updateStreak(user.uid, dateStr).catch(() => {
        if (streakUpdatedDateRef.current === dateStr) streakUpdatedDateRef.current = null;
      });
    }
  };

  const updateWeight = (blockName: string, exName: string, weight: string) => {
    const prevDay = workoutDoc[activeDay] ?? {};
    const prevEx = prevDay[blockName]?.exercises ?? {};
    const newDoc: WorkoutDoc = {
      ...workoutDoc,
      [activeDay]: {
        ...prevDay,
        [blockName]: {
          exercises: {
            ...prevEx,
            [exName]: { completed: prevEx[exName]?.completed ?? false, loggedWeight: weight },
          },
        },
      },
    };
    setWorkoutDoc(newDoc);
    const key = `${activeDay}|${blockName}|${exName}`;
    if (weightSaveTimers.current[key]) clearTimeout(weightSaveTimers.current[key]);
    weightSaveTimers.current[key] = setTimeout(() => {
      saveDoc(newDoc).catch(() => toast.error("Error al guardar"));
    }, 1000);
  };

  const todayLabel = new Date().toLocaleDateString("es-ES", {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });

  const todayKey = getTodayDayKey();
  const dayBlocks = routine?.days[activeDay]?.blocks ?? [];
  const activeDayLog = workoutDoc[activeDay] ?? {};

  const streak = getActiveStreak(userDoc?.streak ?? 0, userDoc?.lastWorkoutDate, dateStr);
  const streakRecord = userDoc?.streakRecord ?? 0;

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!userDoc?.assignedRoutine) {
    return (
      <div className="p-6 text-center text-muted-foreground py-20">
        No tienes una rutina asignada todavía
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-4 pb-24 md:pb-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">Mi Rutina</h1>
        <p className="text-sm text-muted-foreground capitalize">{todayLabel}</p>
        {routine && <p className="text-xs text-primary font-semibold mt-0.5">{routine.name}</p>}
      </div>

      {/* ── Streak banner ── */}
      <StreakBadge streak={streak} record={streakRecord} />

      {/* Day tabs */}
      <div className="flex gap-1 overflow-x-auto pb-1">
        {DAY_KEYS.map((d) => (
          <Button
            key={d}
            variant={activeDay === d ? "default" : "ghost"}
            size="sm"
            onClick={() => setActiveDay(d)}
            className="shrink-0 relative"
          >
            {DAY_LABELS[d]}
            {d === todayKey && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-green-400 border border-background" />
            )}
          </Button>
        ))}
      </div>

      {dayBlocks.length === 0 ? (
        <p className="text-muted-foreground text-center py-10">
          Descanso — sin entrenamientos para este día
        </p>
      ) : (
        <div className="space-y-4">
          {dayBlocks.map((block) => {
            const blockLog = activeDayLog[block.blockName] ?? { exercises: {} };
            const completedCount = block.exercises.filter(
              (ex) => blockLog.exercises?.[ex.name]?.completed
            ).length;

            return (
              <div key={block.blockName} className="bg-card border border-card-border rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-card-border bg-secondary/30">
                  <h3 className="font-semibibold text-foreground">{block.blockName}</h3>
                  <span className="text-xs text-muted-foreground">
                    {completedCount}/{block.exercises.length}
                  </span>
                </div>

                <div className="divide-y divide-card-border">
                  {block.exercises.map((ex) => {
                    const exLog = blockLog.exercises?.[ex.name];
                    const completed = exLog?.completed ?? false;
                    const weight = exLog?.loggedWeight ?? "";
                    const noteKey = `${activeDay}|${block.blockName}|${ex.name}`;
                    const noteExpanded = expandedNotes[noteKey];

                    return (
                      <div
                        key={ex.name}
                        className={`p-4 transition-colors ${completed ? "opacity-60" : ""}`}
                      >
                        <div className="flex items-start gap-3">
                          <Checkbox
                            checked={completed}
                            onCheckedChange={(c) => toggleComplete(block.blockName, ex.name, !!c)}
                            className="mt-0.5 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className={`font-semibold text-foreground ${completed ? "line-through" : ""}`}>
                              {ex.name}
                            </p>
                            <p className="text-sm text-muted-foreground mt-0.5">
                              {ex.sets}×{ex.reps}
                              {ex.restSeconds > 0 && ` · Desc: ${ex.restSeconds}s`}
                              {ex.suggestedWeight && ` · ${ex.suggestedWeight}`}
                            </p>
                            {ex.notes && (
                              <div className="mt-1">
                                <button
                                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                                  onClick={() =>
                                    setExpandedNotes((prev) => ({ ...prev, [noteKey]: !noteExpanded }))
                                  }
                                >
                                  {noteExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                  Notas
                                </button>
                                {noteExpanded && (
                                  <p className="text-xs text-muted-foreground mt-1 bg-secondary/50 rounded p-2">
                                    {ex.notes}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {ex.videoUrl && (
                              <a href={ex.videoUrl} target="_blank" rel="noopener noreferrer">
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-primary">
                                  <Play size={14} />
                                </Button>
                              </a>
                            )}
                            <Input
                              placeholder="kg"
                              value={weight}
                              onChange={(e) => updateWeight(block.blockName, ex.name, e.target.value)}
                              className="w-20 h-7 text-xs bg-background"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
