import { useEffect, useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import {
  archiveRoutineAssignmentForWeek,
  getAllRoutines,
  getAllUsers,
  addRoutine,
  updateRoutine,
  deleteRoutine,
} from "@/lib/firestore-utils";
import { deepClone, DAY_KEYS, DAY_LABELS, formatDate, type DayKey } from "@/lib/utils-fitflow";
import { VideoPickerModal } from "@/components/VideoPickerModal";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Trash2, Edit, Copy, ChevronUp, ChevronDown, Video, ArrowLeft } from "lucide-react";

interface ExerciseRow {
  name: string;
  sets: number;
  reps: string;
  restSeconds: number;
  suggestedWeight: string;
  notes: string;
  videoUrl: string;
}

interface Block {
  blockName: string;
  description: string;
  exercises: ExerciseRow[];
}

interface Routine {
  id: string;
  name: string;
  createdBy: string;
  assignedTo: string[];
  days: Record<DayKey, { blocks: Block[] }>;
}

interface Client {
  id: string;
  name: string;
  email: string;
  role?: string;
  assignedRoutine?: string | null;
}

function getWeekStart(date = new Date()): string {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return formatDate(monday);
}

function getAssignedRoutineId(client: Client, routines: Routine[]): string | null {
  if (typeof client.assignedRoutine === "string") return client.assignedRoutine;
  if (client.assignedRoutine === null) return null;
  return routines.find((routine) => routine.assignedTo?.includes(client.id))?.id ?? null;
}

async function archiveAssignmentsBeforeChange(
  weekStart: string,
  clientIds: string[],
  routines: Routine[],
  clients: Client[],
): Promise<void> {
  const routinesById = new Map(routines.map((routine) => [routine.id, routine]));
  const clientsById = new Map(clients.map((client) => [client.id, client]));
  await Promise.all(clientIds.map(async (clientId) => {
    const client = clientsById.get(clientId);
    if (!client) return;
    const routineId = getAssignedRoutineId(client, routines);
    const routine = routineId ? routinesById.get(routineId) : undefined;
    if (!routine || !routineId) return;

    await archiveRoutineAssignmentForWeek(weekStart, {
      routineId,
      routineName: routine.name || "Rutina sin nombre",
      clientId: client.id,
      clientName: client.name || client.email || "Cliente sin nombre",
      clientEmail: client.email || "",
      routineSnapshot: routine as unknown as Record<string, unknown>,
    });
  }));
}

function emptyRoutine(): Omit<Routine, "id"> {
  const days = {} as Record<DayKey, { blocks: Block[] }>;
  DAY_KEYS.forEach((d) => { days[d] = { blocks: [] }; });
  return { name: "", createdBy: "", assignedTo: [], days };
}

function emptyExercise(): ExerciseRow {
  return { name: "", sets: 4, reps: "12", restSeconds: 90, suggestedWeight: "", notes: "", videoUrl: "" };
}

export default function AdminRutinas() {
  const { user } = useAuth();
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Routine | null>(null);
  const [activeDay, setActiveDay] = useState<DayKey>("monday");
  const [deleteTarget, setDeleteTarget] = useState<Routine | null>(null);
  const [vidPickerTarget, setVidPickerTarget] = useState<{ block: number; ex: number } | null>(null);
  const [copyBlockModal, setCopyBlockModal] = useState<{ blockIdx: number } | null>(null);
  const [copyDayModal, setCopyDayModal] = useState(false);
  const [copyDayMode, setCopyDayMode] = useState<"replace" | "append">("append");
  const [copyTargetDays, setCopyTargetDays] = useState<DayKey[]>([]);
  const [saving, setSaving] = useState(false);

  // Quick-add exercise modal state
  const [addExModal, setAddExModal] = useState<{ blockIdx: number } | null>(null);
  const [newEx, setNewEx] = useState<ExerciseRow>(emptyExercise());
  const [newExVidPicker, setNewExVidPicker] = useState(false);

  const load = async () => {
    setLoading(true);
    const [rList, allUsers] = await Promise.all([getAllRoutines(), getAllUsers()]);
    setRoutines(rList as Routine[]);
    setClients(
      (allUsers as unknown as Client[]).filter((client) => client.role === "client")
    );
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => {
    const r = emptyRoutine();
    r.createdBy = user?.uid ?? "";
    setEditing({ ...r, id: "" });
    setActiveDay("monday");
  };

  const openEdit = (r: Routine) => { setEditing(deepClone(r)); setActiveDay("monday"); };

  const openDuplicate = (r: Routine) => {
    const copy = deepClone(r);
    copy.id = "";
    copy.name = `${r.name} (copia)`;
    copy.createdBy = user?.uid ?? r.createdBy;
    // A copied week must never inherit the original clients by accident.
    copy.assignedTo = [];
    setEditing(copy);
    setActiveDay("monday");
    toast.success("Semana copiada. Puedes editarla antes de guardarla.");
  };

  // ─── SAVE ────────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!editing) return;
    if (!editing.name) { toast.error("El nombre es obligatorio"); return; }
    setSaving(true);
    try {
      const { id, ...data } = editing;
      const weekStart = getWeekStart();
      const [latestRoutineData, latestUserData] = await Promise.all([getAllRoutines(), getAllUsers()]);
      const latestRoutines = latestRoutineData as Routine[];
      const latestClients = (latestUserData as unknown as Client[]).filter((client) => client.role === "client");
      const existingAssignedClientIds = latestClients
        .filter((client) => getAssignedRoutineId(client, latestRoutines) !== null)
        .map((client) => client.id);

      if (id) {
        const prev = latestRoutines.find((r) => r.id === id) ?? routines.find((r) => r.id === id);
        const prevAssigned = [...new Set([
          ...(prev?.assignedTo ?? []),
          ...latestClients
            .filter((client) => client.assignedRoutine === id)
            .map((client) => client.id),
        ])];
        const added = editing.assignedTo.filter((uid) => !prevAssigned.includes(uid));
        const removed = prevAssigned.filter((uid) => !editing.assignedTo.includes(uid));

        await archiveAssignmentsBeforeChange(
          weekStart,
          [...new Set([...existingAssignedClientIds, ...prevAssigned, ...editing.assignedTo])],
          latestRoutines,
          latestClients,
        );
        await updateRoutine(id, data);

        await Promise.all([
          ...added.map((uid) => updateDoc(doc(db, "users", uid), { assignedRoutine: id })),
          ...removed
            .filter((uid) => {
              const client = latestClients.find((entry) => entry.id === uid);
              return client && getAssignedRoutineId(client, latestRoutines) === id;
            })
            .map((uid) => updateDoc(doc(db, "users", uid), { assignedRoutine: null })),
        ]);

        toast.success("Rutina guardada");
      } else {
        await archiveAssignmentsBeforeChange(
          weekStart,
          [...new Set([...existingAssignedClientIds, ...editing.assignedTo])],
          latestRoutines,
          latestClients,
        );
        const ref = await addRoutine(data);
        await Promise.all(
          editing.assignedTo.map((uid) => updateDoc(doc(db, "users", uid), { assignedRoutine: ref.id }))
        );
        toast.success("Rutina creada");
      }

      setEditing(null);
      load();
    } catch (err) {
      console.error("Error guardando rutina:", err);
      toast.error("Error al guardar la rutina");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const [latestRoutineData, latestUserData] = await Promise.all([getAllRoutines(), getAllUsers()]);
      const latestRoutines = latestRoutineData as Routine[];
      const latestClients = (latestUserData as unknown as Client[]).filter((client) => client.role === "client");
      const routine = latestRoutines.find((entry) => entry.id === deleteTarget.id) ?? deleteTarget;
      const routinesForArchive = latestRoutines.some((entry) => entry.id === routine.id)
        ? latestRoutines
        : [...latestRoutines, routine];
      const assignedClientIds = [...new Set([
        ...latestClients
          .filter((client) => getAssignedRoutineId(client, routinesForArchive) !== null)
          .map((client) => client.id),
        ...(routine.assignedTo ?? []),
        ...latestClients
          .filter((client) => client.assignedRoutine === routine.id)
          .map((client) => client.id),
      ])];
      await archiveAssignmentsBeforeChange(getWeekStart(), assignedClientIds, routinesForArchive, latestClients);
      await deleteRoutine(deleteTarget.id);
      await Promise.all(
        assignedClientIds
          .filter((uid) => {
            const client = latestClients.find((entry) => entry.id === uid);
            return client && getAssignedRoutineId(client, latestRoutines) === routine.id;
          })
          .map((uid) => updateDoc(doc(db, "users", uid), { assignedRoutine: null }))
      );
      toast.success("Rutina eliminada");
      setDeleteTarget(null);
      load();
    } catch {
      toast.error("Error al eliminar");
    }
  };

  // ─── DAY / BLOCK HELPERS ─────────────────────────────────────────────────────
  const dayBlocks = editing ? (editing.days[activeDay]?.blocks ?? []) : [];

  const setDayBlocks = (blocks: Block[]) => {
    if (!editing) return;
    setEditing({ ...editing, days: { ...editing.days, [activeDay]: { blocks } } });
  };

  const addBlock = () => {
    const idx = dayBlocks.length + 1;
    setDayBlocks([...dayBlocks, { blockName: `Bloque ${String.fromCharCode(64 + idx)}`, description: "", exercises: [] }]);
  };

  const updateBlock = (i: number, patch: Partial<Block>) => {
    const blocks = [...dayBlocks];
    blocks[i] = { ...blocks[i], ...patch };
    setDayBlocks(blocks);
  };

  const deleteBlock = (i: number) => setDayBlocks(dayBlocks.filter((_, idx) => idx !== i));

  const moveBlock = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= dayBlocks.length) return;
    const blocks = [...dayBlocks];
    [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
    setDayBlocks(blocks);
  };

  // ─── EXERCISE HELPERS ────────────────────────────────────────────────────────
  const openAddEx = (blockIdx: number) => {
    setNewEx(emptyExercise());
    setAddExModal({ blockIdx });
  };

  const confirmAddEx = () => {
    if (!addExModal || !newEx.name.trim()) { toast.error("El nombre del ejercicio es obligatorio"); return; }
    const blocks = [...dayBlocks];
    blocks[addExModal.blockIdx] = {
      ...blocks[addExModal.blockIdx],
      exercises: [...blocks[addExModal.blockIdx].exercises, { ...newEx }],
    };
    setDayBlocks(blocks);
    setAddExModal(null);
    setNewEx(emptyExercise());
  };

  const updateExRow = (blockIdx: number, exIdx: number, patch: Partial<ExerciseRow>) => {
    const blocks = [...dayBlocks];
    const block = { ...blocks[blockIdx] };
    const exercises = [...block.exercises];
    exercises[exIdx] = { ...exercises[exIdx], ...patch };
    block.exercises = exercises;
    blocks[blockIdx] = block;
    setDayBlocks(blocks);
  };

  const deleteExRow = (blockIdx: number, exIdx: number) => {
    const blocks = [...dayBlocks];
    blocks[blockIdx] = { ...blocks[blockIdx], exercises: blocks[blockIdx].exercises.filter((_, i) => i !== exIdx) };
    setDayBlocks(blocks);
  };

  // ─── COPY HELPERS ────────────────────────────────────────────────────────────
  const doCopyBlock = (targetDay: DayKey | "same") => {
    if (copyBlockModal === null) return;
    const block = deepClone(dayBlocks[copyBlockModal.blockIdx]);
    if (targetDay === "same") {
      setDayBlocks([...dayBlocks, block]);
    } else {
      const targetBlocks = [...(editing!.days[targetDay]?.blocks ?? []), block];
      setEditing({ ...editing!, days: { ...editing!.days, [targetDay]: { blocks: targetBlocks } } });
    }
    setCopyBlockModal(null);
  };

  const doCopyDay = () => {
    if (!editing) return;
    const srcBlocks = deepClone(editing.days[activeDay]?.blocks ?? []);
    const newDays = { ...editing.days };
    copyTargetDays.forEach((targetDay) => {
      newDays[targetDay] = copyDayMode === "replace"
        ? { blocks: srcBlocks }
        : { blocks: [...(newDays[targetDay]?.blocks ?? []), ...deepClone(srcBlocks)] };
    });
    setEditing({ ...editing, days: newDays });
    setCopyDayModal(false);
    setCopyTargetDays([]);
    toast.success("Día copiado");
  };

  // ─── EDITOR VIEW ─────────────────────────────────────────────────────────────
  if (editing) {
    return (
      <div className="p-6 space-y-4">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setEditing(null)} data-testid="button-back">
            <ArrowLeft size={18} />
          </Button>
          <Input
            value={editing.name}
            onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            placeholder="Nombre de la rutina"
            className="text-xl font-bold bg-transparent border-0 border-b border-card-border rounded-none px-0 focus-visible:ring-0 text-foreground w-64"
            data-testid="input-routine-name"
          />
          <Button onClick={handleSave} disabled={saving} className="ml-auto" data-testid="button-save-routine">
            {saving ? "Guardando..." : "Guardar rutina"}
          </Button>
        </div>

        {/* Day tabs */}
        <div className="flex gap-1 overflow-x-auto pb-1">
          {DAY_KEYS.map((d) => (
            <Button key={d} variant={activeDay === d ? "default" : "ghost"} size="sm"
              onClick={() => setActiveDay(d)} className="shrink-0" data-testid={`tab-${d}`}>
              {DAY_LABELS[d]}
            </Button>
          ))}
          <Button variant="outline" size="sm" className="shrink-0 ml-2"
            onClick={() => { setCopyTargetDays([]); setCopyDayMode("append"); setCopyDayModal(true); }}
            data-testid="button-copy-day">
            <Copy size={14} className="mr-1" /> Copiar día
          </Button>
        </div>

        {/* Blocks */}
        <div className="space-y-4">
          {dayBlocks.map((block, bi) => {
            const completedLabel = `${block.exercises.length} ejercicio${block.exercises.length !== 1 ? "s" : ""}`;
            return (
              <div key={bi} className="bg-card border border-card-border rounded-xl overflow-hidden" data-testid={`block-${bi}`}>
                {/* Block header */}
                <div className="flex items-center gap-2 px-4 py-3 border-b border-card-border bg-secondary/30">
                  <Input
                    value={block.blockName}
                    onChange={(e) => updateBlock(bi, { blockName: e.target.value })}
                    className="font-semibold bg-transparent border-0 p-0 focus-visible:ring-0 text-foreground flex-1"
                    data-testid={`input-block-name-${bi}`}
                  />
                  <span className="text-xs text-muted-foreground shrink-0">{completedLabel}</span>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => moveBlock(bi, -1)}><ChevronUp size={14} /></Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => moveBlock(bi, 1)}><ChevronDown size={14} /></Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setCopyBlockModal({ blockIdx: bi })} data-testid={`button-copy-block-${bi}`}><Copy size={14} /></Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => deleteBlock(bi)} data-testid={`button-delete-block-${bi}`}><Trash2 size={14} /></Button>
                </div>

                <div className="p-4 space-y-3">
                  <Input
                    value={block.description}
                    onChange={(e) => updateBlock(bi, { description: e.target.value })}
                    placeholder="Descripción del bloque (opcional)"
                    className="bg-background text-sm"
                    data-testid={`input-block-desc-${bi}`}
                  />

                  {/* Exercises table */}
                  {block.exercises.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-card-border text-muted-foreground">
                            <th className="text-left py-1.5 pr-2 font-medium min-w-32">Ejercicio</th>
                            <th className="text-left py-1.5 pr-2 font-medium w-14">Series</th>
                            <th className="text-left py-1.5 pr-2 font-medium w-20">Reps</th>
                            <th className="text-left py-1.5 pr-2 font-medium w-16">Desc.(s)</th>
                            <th className="text-left py-1.5 pr-2 font-medium w-28">Peso sugerido</th>
                            <th className="text-left py-1.5 pr-2 font-medium min-w-28">Notas</th>
                            <th className="text-left py-1.5 pr-2 font-medium w-40">Video</th>
                            <th className="w-8" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-card-border">
                          {block.exercises.map((ex, ei) => (
                            <tr key={ei} data-testid={`ex-row-${bi}-${ei}`}>
                              <td className="py-1.5 pr-2">
                                <Input value={ex.name} onChange={(e) => updateExRow(bi, ei, { name: e.target.value })} className="bg-background h-7 text-xs" />
                              </td>
                              <td className="py-1.5 pr-2">
                                <Input type="number" value={ex.sets} onChange={(e) => updateExRow(bi, ei, { sets: Number(e.target.value) })} className="bg-background h-7 text-xs w-14" />
                              </td>
                              <td className="py-1.5 pr-2">
                                <Input value={ex.reps} onChange={(e) => updateExRow(bi, ei, { reps: e.target.value })} className="bg-background h-7 text-xs w-20" />
                              </td>
                              <td className="py-1.5 pr-2">
                                <Input type="number" value={ex.restSeconds} onChange={(e) => updateExRow(bi, ei, { restSeconds: Number(e.target.value) })} className="bg-background h-7 text-xs w-16" />
                              </td>
                              <td className="py-1.5 pr-2">
                                <Input value={ex.suggestedWeight} onChange={(e) => updateExRow(bi, ei, { suggestedWeight: e.target.value })} className="bg-background h-7 text-xs w-28" />
                              </td>
                              <td className="py-1.5 pr-2">
                                <Input value={ex.notes} onChange={(e) => updateExRow(bi, ei, { notes: e.target.value })} className="bg-background h-7 text-xs" />
                              </td>
                              <td className="py-1.5 pr-2">
                                <div className="flex gap-1 items-center">
                                  <Input
                                    value={ex.videoUrl}
                                    onChange={(e) => updateExRow(bi, ei, { videoUrl: e.target.value })}
                                    placeholder="URL YouTube..."
                                    className="bg-background h-7 text-xs"
                                  />
                                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0"
                                    onClick={() => setVidPickerTarget({ block: bi, ex: ei })}>
                                    <Video size={12} />
                                  </Button>
                                </div>
                              </td>
                              <td className="py-1.5">
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive"
                                  onClick={() => deleteExRow(bi, ei)}>
                                  <Trash2 size={12} />
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <Button variant="outline" size="sm" onClick={() => openAddEx(bi)} data-testid={`button-add-ex-${bi}`}>
                    <Plus size={14} className="mr-1" /> Añadir ejercicio
                  </Button>
                </div>
              </div>
            );
          })}

          <Button variant="outline" onClick={addBlock} data-testid="button-add-block">
            <Plus size={16} className="mr-2" /> Añadir bloque
          </Button>
        </div>

        {/* Client assignment */}
        <div className="bg-card border border-card-border rounded-xl p-4">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Asignar a clientes</h3>
          <div className="space-y-2">
            {clients.map((c) => (
              <label key={c.id} className="flex items-center gap-3 cursor-pointer" data-testid={`assign-client-${c.id}`}>
                <Checkbox
                  checked={editing.assignedTo.includes(c.id)}
                  onCheckedChange={(checked) => setEditing({
                    ...editing,
                    assignedTo: checked
                      ? [...editing.assignedTo, c.id]
                      : editing.assignedTo.filter((uid) => uid !== c.id),
                  })}
                />
                <span className="text-sm text-foreground">{c.name}</span>
                <span className="text-xs text-muted-foreground">{c.email}</span>
              </label>
            ))}
            {clients.length === 0 && <p className="text-sm text-muted-foreground">No hay clientes registrados</p>}
          </div>
        </div>

        {/* ─── Add Exercise Modal ─────────────────────────────────────────── */}
        <Dialog open={addExModal !== null} onOpenChange={() => setAddExModal(null)}>
          <DialogContent className="max-w-lg bg-card border-card-border max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Añadir ejercicio</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Nombre del ejercicio *</Label>
                <Input
                  value={newEx.name}
                  onChange={(e) => setNewEx({ ...newEx, name: e.target.value })}
                  placeholder="Ej: Sentadilla, Press Banca..."
                  className="bg-background"
                  autoFocus
                  data-testid="input-new-ex-name"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label>Series</Label>
                  <Input
                    type="number"
                    min="1"
                    value={newEx.sets}
                    onChange={(e) => setNewEx({ ...newEx, sets: Number(e.target.value) })}
                    className="bg-background"
                    data-testid="input-new-ex-sets"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Reps</Label>
                  <Input
                    value={newEx.reps}
                    onChange={(e) => setNewEx({ ...newEx, reps: e.target.value })}
                    placeholder="12 ó 8-12"
                    className="bg-background"
                    data-testid="input-new-ex-reps"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Descanso (s)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={newEx.restSeconds}
                    onChange={(e) => setNewEx({ ...newEx, restSeconds: Number(e.target.value) })}
                    className="bg-background"
                    data-testid="input-new-ex-rest"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Peso sugerido</Label>
                <Input
                  value={newEx.suggestedWeight}
                  onChange={(e) => setNewEx({ ...newEx, suggestedWeight: e.target.value })}
                  placeholder="Ej: 60kg, Peso corporal, Ajustar..."
                  className="bg-background"
                  data-testid="input-new-ex-weight"
                />
              </div>
              <div className="space-y-1">
                <Label>Video (URL YouTube)</Label>
                <div className="flex gap-2">
                  <Input
                    value={newEx.videoUrl}
                    onChange={(e) => setNewEx({ ...newEx, videoUrl: e.target.value })}
                    placeholder="https://youtube.com/..."
                    className="bg-background flex-1"
                    data-testid="input-new-ex-video"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setNewExVidPicker(true)}
                    title="Elegir de la biblioteca"
                    data-testid="button-new-ex-pick-video"
                  >
                    <Video size={16} />
                  </Button>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Notas</Label>
                <Textarea
                  value={newEx.notes}
                  onChange={(e) => setNewEx({ ...newEx, notes: e.target.value })}
                  placeholder="Indicaciones técnicas, variantes..."
                  className="bg-background"
                  rows={2}
                  data-testid="input-new-ex-notes"
                />
              </div>
              <div className="flex gap-2 justify-end pt-1">
                <Button variant="ghost" onClick={() => setAddExModal(null)}>Cancelar</Button>
                <Button onClick={confirmAddEx} data-testid="button-confirm-add-ex">
                  Añadir ejercicio
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Video picker for exercise rows */}
        <VideoPickerModal
          open={vidPickerTarget !== null}
          onClose={() => setVidPickerTarget(null)}
          onSelect={(url) => {
            if (vidPickerTarget) updateExRow(vidPickerTarget.block, vidPickerTarget.ex, { videoUrl: url });
            setVidPickerTarget(null);
          }}
        />

        {/* Video picker for new exercise modal */}
        <VideoPickerModal
          open={newExVidPicker}
          onClose={() => setNewExVidPicker(false)}
          onSelect={(url) => { setNewEx({ ...newEx, videoUrl: url }); setNewExVidPicker(false); }}
        />

        {/* Copy block modal */}
        <Dialog open={copyBlockModal !== null} onOpenChange={() => setCopyBlockModal(null)}>
          <DialogContent className="max-w-sm bg-card border-card-border">
            <DialogHeader><DialogTitle>Copiar bloque a...</DialogTitle></DialogHeader>
            <div className="space-y-2">
              <Button variant="outline" className="w-full" onClick={() => doCopyBlock("same")} data-testid="copy-block-same">
                Este mismo día
              </Button>
              <p className="text-xs text-muted-foreground text-center">o a otro día:</p>
              {DAY_KEYS.filter((d) => d !== activeDay).map((d) => (
                <Button key={d} variant="ghost" className="w-full justify-start" onClick={() => doCopyBlock(d)} data-testid={`copy-block-to-${d}`}>
                  {DAY_LABELS[d]}
                </Button>
              ))}
            </div>
          </DialogContent>
        </Dialog>

        {/* Copy day modal */}
        <Dialog open={copyDayModal} onOpenChange={setCopyDayModal}>
          <DialogContent className="max-w-sm bg-card border-card-border">
            <DialogHeader><DialogTitle>Copiar {DAY_LABELS[activeDay]} a...</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div className="flex gap-2">
                <Button variant={copyDayMode === "append" ? "default" : "outline"} size="sm" onClick={() => setCopyDayMode("append")} data-testid="copy-day-append">Añadir</Button>
                <Button variant={copyDayMode === "replace" ? "default" : "outline"} size="sm" onClick={() => setCopyDayMode("replace")} className={copyDayMode === "replace" ? "bg-destructive hover:bg-destructive/90" : ""} data-testid="copy-day-replace">Reemplazar</Button>
              </div>
              {copyDayMode === "replace" && <p className="text-xs text-destructive">Se perderán los bloques actuales de los días seleccionados</p>}
              <div className="space-y-1.5">
                {DAY_KEYS.filter((d) => d !== activeDay).map((d) => (
                  <label key={d} className="flex items-center gap-2 cursor-pointer">
                    <Checkbox
                      checked={copyTargetDays.includes(d)}
                      onCheckedChange={(checked) => setCopyTargetDays(checked ? [...copyTargetDays, d] : copyTargetDays.filter((x) => x !== d))}
                    />
                    <span className="text-sm">{DAY_LABELS[d]}</span>
                  </label>
                ))}
              </div>
              <div className="flex gap-2 justify-end">
                <Button variant="ghost" onClick={() => setCopyDayModal(false)}>Cancelar</Button>
                <Button onClick={doCopyDay} disabled={copyTargetDays.length === 0} data-testid="button-confirm-copy-day">Copiar</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // ─── LIST VIEW ───────────────────────────────────────────────────────────────
  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Rutinas</h1>
        <Button onClick={openCreate} data-testid="button-create-routine">
          <Plus size={16} className="mr-2" /> Nueva rutina
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {routines.map((r) => (
            <div key={r.id} className="bg-card border border-card-border rounded-xl p-5" data-testid={`card-routine-${r.id}`}>
              <p className="font-semibold text-foreground">{r.name}</p>
              <p className="text-xs text-muted-foreground mt-1">{r.assignedTo?.length ?? 0} cliente(s) asignados</p>
              <div className="flex gap-2 mt-4">
                <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(r)} data-testid={`button-edit-routine-${r.id}`}>
                  <Edit size={14} className="mr-1" /> Editar
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => openDuplicate(r)}
                  title="Duplicar semana"
                  aria-label={`Duplicar semana ${r.name}`}
                  data-testid={`button-duplicate-routine-${r.id}`}
                >
                  <Copy size={15} />
                </Button>
                <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(r)} data-testid={`button-delete-routine-${r.id}`}>
                  <Trash2 size={16} />
                </Button>
              </div>
            </div>
          ))}
          {routines.length === 0 && (
            <p className="col-span-full text-center text-muted-foreground py-10">No hay rutinas creadas</p>
          )}
        </div>
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent className="bg-card border-card-border">
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar rutina</AlertDialogTitle>
            <AlertDialogDescription>¿Eliminar "{deleteTarget?.name}"? Se desasignará de todos los clientes.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
