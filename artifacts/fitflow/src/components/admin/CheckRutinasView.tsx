import { AlertTriangle, ArrowLeft, ArrowRight, CalendarDays, Check, CheckCircle2, CircleDashed, ClipboardList, Dumbbell, RotateCcw, UserRound, Users } from "lucide-react";
import { DAY_KEYS, DAY_LABELS, type DayKey } from "@/lib/utils-fitflow";

export interface CheckRutinasViewProps {
  routineOptions: { id: string; name: string; assignedClientCount: number }[];
  clients: { id: string; name: string; email: string }[];
  selectedRoutineId: string;
  assignmentContext: "current" | "historical" | "no-history";
  onRoutineChange: (id: string) => void;
  selectedClientId: string;
  onClientChange: (id: string) => void;
  weekLabel: string;
  onPreviousWeek: () => void;
  onNextWeek: () => void;
  onCurrentWeek: () => void;
  days: {
    key: DayKey;
    label: string;
    date: string;
    hasRecord: boolean;
    completedExerciseCount: number;
    plannedExerciseCount: number;
    blocks: {
      blockName: string;
      exercises: {
        name: string;
        status: "completed" | "pending" | "no-record";
      }[];
    }[];
  }[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const statusCopy = {
  completed: "Completado",
  pending: "Pendiente",
  "no-record": "Sin registro",
} as const;

function formatDate(value: string) {
  if (!value) return "";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(date);
}

export function CheckRutinasView({
  routineOptions,
  clients,
  selectedRoutineId,
  assignmentContext,
  onRoutineChange,
  selectedClientId,
  onClientChange,
  weekLabel,
  onPreviousWeek,
  onNextWeek,
  onCurrentWeek,
  days,
  loading,
  error,
  onRetry,
}: CheckRutinasViewProps) {
  const selectedRoutine = routineOptions.find((routine) => routine.id === selectedRoutineId);
  const selectedClient = clients.find((client) => client.id === selectedClientId);
  const weeklyCompleted = days.reduce((total, day) => total + day.completedExerciseCount, 0);
  const weeklyPlanned = days.reduce((total, day) => total + day.plannedExerciseCount, 0);
  const activeDays = days.filter((day) => day.hasRecord).length;

  const orderedDays = [...days].sort(
    (a, b) => DAY_KEYS.indexOf(a.key) - DAY_KEYS.indexOf(b.key),
  );

  return (
    <section className="min-h-[100dvh] bg-background px-4 py-6 text-foreground sm:px-6 lg:px-9 lg:py-9" data-testid="view-check-rutinas">
      <div className="mx-auto max-w-[1440px]">
        <header className="mb-7 border-b border-border pb-6 sm:mb-8 sm:pb-7">
          <div className="flex items-start gap-3">
            <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
              <ClipboardList size={20} strokeWidth={1.8} />
            </div>
            <div className="min-w-0">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Seguimiento semanal</p>
              <h1 className="text-2xl font-bold tracking-tight sm:text-[30px]">Check rutinas</h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
                Revisa el avance registrado por cada cliente. Los datos se muestran tal como fueron marcados.
              </p>
            </div>
          </div>
        </header>

        <div className="mb-6 grid gap-3 lg:grid-cols-[minmax(220px,1fr)_minmax(240px,1.15fr)_auto] lg:items-end">
          <label className="block" data-testid="field-routine-selector">
            <span className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Dumbbell size={14} /> Rutina de la semana
            </span>
            <select
              value={selectedRoutineId}
              onChange={(event) => onRoutineChange(event.target.value)}
              disabled={routineOptions.length === 0 || loading}
              data-testid="select-routine"
              className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-medium text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {routineOptions.length === 0 ? (
                <option value="">Sin rutinas asignadas</option>
              ) : (
                routineOptions.map((routine) => (
                  <option key={routine.id} value={routine.id}>
                    {routine.name} · {routine.assignedClientCount} {routine.assignedClientCount === 1 ? "cliente" : "clientes"}
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="block" data-testid="field-client-selector">
            <span className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <UserRound size={14} /> Cliente
            </span>
            <select
              value={selectedClientId}
              onChange={(event) => onClientChange(event.target.value)}
              disabled={!selectedRoutine || clients.length === 0 || loading}
              data-testid="select-client"
              className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-medium text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {clients.length === 0 ? (
                <option value="">Sin clientes asignados</option>
              ) : (
                clients.map((client) => (
                  <option key={client.id} value={client.id}>{client.name}</option>
                ))
              )}
            </select>
          </label>

          <div className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-card/70 px-3 py-2 lg:min-w-[270px]">
            <button
              type="button"
              onClick={onPreviousWeek}
              disabled={loading}
              aria-label="Semana anterior"
              data-testid="button-previous-week"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
            >
              <ArrowLeft size={17} />
            </button>
            <div className="min-w-0 text-center">
              <p className="flex items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                <CalendarDays size={12} /> Semana
              </p>
              <p className="truncate text-sm font-semibold" data-testid="text-week-label">{weekLabel}</p>
            </div>
            <button
              type="button"
              onClick={onNextWeek}
              disabled={loading}
              aria-label="Semana siguiente"
              data-testid="button-next-week"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
            >
              <ArrowRight size={17} />
            </button>
            <span className="h-6 w-px bg-border" />
            <button
              type="button"
              onClick={onCurrentWeek}
              disabled={loading}
              data-testid="button-current-week"
              className="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
            >
              <RotateCcw size={13} /> Actual
            </button>
          </div>
        </div>

        <div
          className={`mb-5 rounded-lg border px-4 py-3 text-sm ${
            assignmentContext === "historical"
              ? "border-primary/25 bg-primary/5 text-foreground"
              : "border-border bg-card/50 text-muted-foreground"
          }`}
          role="status"
          data-testid="text-assignment-context"
        >
          {assignmentContext === "historical"
            ? "Historial guardado: se muestra la rutina y el cliente que estaban asignados a esta semana antes del cambio."
            : assignmentContext === "current"
              ? "Esta semana muestra las asignaciones actuales."
              : "No hay un historial guardado para esta semana. Se muestra la asignación actual disponible; los registros de entrenamiento guardados siguen visibles."}
        </div>

        {selectedRoutine && (
          <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-card/60 px-4 py-3" data-testid="selection-summary">
            <div className="flex min-w-0 items-center gap-2">
              <Dumbbell className="shrink-0 text-primary" size={15} />
              <span className="truncate text-sm font-semibold" data-testid="text-selected-routine">{selectedRoutine.name}</span>
            </div>
            <span className="hidden h-4 w-px bg-border sm:block" />
            {selectedClient ? (
              <div className="flex min-w-0 items-center gap-2">
                <UserRound className="shrink-0 text-muted-foreground" size={15} />
                <span className="truncate text-sm text-foreground" data-testid="text-selected-client">{selectedClient.name}</span>
                <span className="hidden truncate text-xs text-muted-foreground sm:inline">{selectedClient.email}</span>
              </div>
            ) : (
              <span className="text-sm text-muted-foreground" data-testid="status-no-selected-client">Selecciona un cliente</span>
            )}
          </div>
        )}

        {loading ? (
          <div className="space-y-4" aria-label="Cargando actividad semanal" data-testid="state-loading">
            <div className="grid gap-3 sm:grid-cols-3">
              {[0, 1, 2].map((item) => <div key={item} className="h-[82px] animate-pulse rounded-xl border border-border bg-card" />)}
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((item) => <div key={item} className="h-56 animate-pulse rounded-xl border border-border bg-card" />)}
            </div>
          </div>
        ) : error ? (
          <div className="flex flex-col items-start gap-4 rounded-xl border border-destructive/30 bg-destructive/5 p-5 sm:flex-row sm:items-center sm:justify-between" role="alert" data-testid="state-error">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 shrink-0 text-destructive" size={19} />
              <div>
                <h2 className="font-semibold">No se pudo cargar la actividad</h2>
                <p className="mt-1 text-sm text-muted-foreground">{error}</p>
              </div>
            </div>
            <button type="button" onClick={onRetry} data-testid="button-retry" className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-secondary px-3 text-sm font-semibold transition hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <RotateCcw size={14} /> Reintentar
            </button>
          </div>
        ) : routineOptions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/40 px-5 py-12 text-center" data-testid="empty-no-routines">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground"><Dumbbell size={19} /></div>
            <h2 className="font-semibold">No hay rutinas asignadas</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Cuando haya rutinas asignadas, aquí podrás revisar el registro semanal de cada cliente.</p>
          </div>
        ) : clients.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/40 px-5 py-12 text-center" data-testid="empty-no-clients">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground"><Users size={19} /></div>
            <h2 className="font-semibold">Esta rutina no tiene clientes asignados</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">No hay actividad semanal que mostrar para esta selección.</p>
          </div>
        ) : !selectedClient ? (
          <div className="rounded-xl border border-dashed border-border bg-card/40 px-5 py-12 text-center" data-testid="empty-select-client">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground"><UserRound size={19} /></div>
            <h2 className="font-semibold">Selecciona un cliente</h2>
            <p className="mt-1 text-sm text-muted-foreground">Elige un cliente asignado para consultar su semana.</p>
          </div>
        ) : (
          <>
            <section className="mb-5 grid gap-3 sm:grid-cols-3" aria-label="Resumen semanal" data-testid="weekly-summary">
              <div className="relative overflow-hidden rounded-xl border border-border bg-card px-4 py-4">
                <div className="absolute inset-y-0 left-0 w-1 bg-primary" />
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ejercicios completados</p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight" data-testid="text-weekly-completed">{weeklyCompleted}<span className="ml-1.5 text-sm font-medium text-muted-foreground">/ {weeklyPlanned}</span></p>
              </div>
              <div className="rounded-xl border border-border bg-card px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Días con registro</p>
                <p className="mt-1.5 text-2xl font-bold tracking-tight" data-testid="text-days-with-record">{activeDays}<span className="ml-1.5 text-sm font-medium text-muted-foreground">/ {days.length} días</span></p>
              </div>
              <div className="rounded-xl border border-border bg-card px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Avance de la semana</p>
                <div className="mt-3 flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-label="Avance semanal" aria-valuenow={weeklyPlanned ? Math.round((weeklyCompleted / weeklyPlanned) * 100) : 0} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${weeklyPlanned ? Math.min(100, (weeklyCompleted / weeklyPlanned) * 100) : 0}%` }} />
                  </div>
                  <span className="text-sm font-bold tabular-nums" data-testid="text-weekly-progress">{weeklyPlanned ? Math.round((weeklyCompleted / weeklyPlanned) * 100) : 0}%</span>
                </div>
              </div>
            </section>

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold tracking-tight">Actividad por día</h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground" aria-label="Leyenda de estados">
                <span className="flex items-center gap-1.5"><CheckCircle2 size={13} className="text-emerald-400" /> Completado</span>
                <span className="flex items-center gap-1.5"><CircleDashed size={13} className="text-amber-400" /> Pendiente</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border border-muted-foreground/60" /> Sin registro</span>
              </div>
            </div>

            {days.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card/40 px-5 py-10 text-center" data-testid="empty-no-days">
                <CalendarDays className="mx-auto mb-3 text-muted-foreground" size={22} />
                <h3 className="font-semibold">No hay días para mostrar</h3>
                <p className="mt-1 text-sm text-muted-foreground">No se recibieron datos de actividad para esta semana.</p>
              </div>
            ) : (
              <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="list-week-days">
                {orderedDays.map((day) => {
                  const dayProgress = day.plannedExerciseCount > 0
                    ? Math.round((day.completedExerciseCount / day.plannedExerciseCount) * 100)
                    : 0;
                  return (
                    <article key={day.key} className="overflow-hidden rounded-xl border border-border bg-card" data-testid={`card-day-${day.key}`}>
                      <header className="flex items-center justify-between gap-3 border-b border-border bg-secondary/35 px-4 py-3">
                        <div className="min-w-0">
                          <h3 className="font-bold leading-5" data-testid={`text-day-label-${day.key}`}>{DAY_LABELS[day.key]}</h3>
                          <p className="mt-0.5 text-xs text-muted-foreground" data-testid={`text-day-date-${day.key}`}>{formatDate(day.date)}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-bold tabular-nums" data-testid={`text-day-total-${day.key}`}>
                            {day.completedExerciseCount}<span className="font-medium text-muted-foreground">/{day.plannedExerciseCount}</span>
                          </p>
                          <p className="text-[10px] text-muted-foreground">completados</p>
                        </div>
                      </header>
                      <div className="px-4 py-3">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-semibold ${day.hasRecord ? "bg-emerald-400/10 text-emerald-300" : "bg-secondary text-muted-foreground"}`} data-testid={`status-day-record-${day.key}`}>
                            {day.hasRecord ? <><Check size={12} /> Con registro</> : <><CircleDashed size={12} /> Sin registro</>}
                          </span>
                          <span className="text-[10px] font-medium text-muted-foreground">{dayProgress}% del plan</span>
                        </div>

                        {day.blocks.length === 0 ? (
                          <p className="rounded-lg border border-dashed border-border/80 px-3 py-4 text-center text-xs text-muted-foreground" data-testid={`empty-day-blocks-${day.key}`}>
                            {day.hasRecord ? "No hay bloques de ejercicios en este registro." : "Sin bloques de ejercicios para mostrar."}
                          </p>
                        ) : (
                          <div className="space-y-3" data-testid={`list-day-blocks-${day.key}`}>
                            {day.blocks.map((block, blockIndex) => (
                              <section key={`${block.blockName}-${blockIndex}`} data-testid={`block-${day.key}-${blockIndex}`}>
                                <h4 className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                  <span className="truncate">{block.blockName}</span>
                                  <span className="shrink-0 font-medium normal-case tracking-normal">{block.exercises.length} {block.exercises.length === 1 ? "ejercicio" : "ejercicios"}</span>
                                </h4>
                                <ul className="divide-y divide-border/70">
                                  {block.exercises.map((exercise, exerciseIndex) => (
                                    <li key={`${exercise.name}-${exerciseIndex}`} className="flex items-start justify-between gap-3 py-2" data-testid={`exercise-${day.key}-${blockIndex}-${exerciseIndex}`}>
                                      <span className={`min-w-0 text-[13px] leading-5 ${exercise.status === "completed" ? "text-foreground" : "text-muted-foreground"}`} data-testid={`text-exercise-name-${day.key}-${blockIndex}-${exerciseIndex}`}>{exercise.name}</span>
                                      <span className={`inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold ${exercise.status === "completed" ? "text-emerald-300" : exercise.status === "pending" ? "text-amber-300" : "text-muted-foreground"}`} data-testid={`status-exercise-${day.key}-${blockIndex}-${exerciseIndex}`}>
                                        {exercise.status === "completed" ? <CheckCircle2 size={13} /> : exercise.status === "pending" ? <CircleDashed size={13} /> : <span className="h-2.5 w-2.5 rounded-full border border-current" />}
                                        {statusCopy[exercise.status]}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </section>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
