import { useEffect, useState } from "react";
import { getAllExercises, addExercise, updateExercise, deleteExercise } from "@/lib/firestore-utils";
import { MUSCLE_GROUPS } from "@/lib/utils-fitflow";
import { VideoPickerModal } from "@/components/VideoPickerModal";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Plus, Edit, Trash2, Search, Video } from "lucide-react";

interface Exercise {
  id: string;
  name: string;
  muscleGroup: string;
  defaultSets: number;
  defaultReps: string;
  defaultRest: number;
  suggestedWeight: string;
  notes?: string;
  videoUrl?: string;
}

const SEED_EXERCISES = [
  { name: "Sentadilla", muscleGroup: "Cuádriceps" },
  { name: "Press Banca", muscleGroup: "Pecho" },
  { name: "Peso Muerto", muscleGroup: "Fullbody" },
  { name: "Dominadas", muscleGroup: "Espalda" },
  { name: "Press Militar", muscleGroup: "Hombros" },
  { name: "Curl Bíceps", muscleGroup: "Bíceps" },
  { name: "Tríceps Polea", muscleGroup: "Tríceps" },
  { name: "Plancha", muscleGroup: "Core" },
  { name: "Hip Thrust", muscleGroup: "Glúteos" },
  { name: "Leg Press", muscleGroup: "Cuádriceps" },
  { name: "Remo con Barra", muscleGroup: "Espalda" },
  { name: "Aperturas", muscleGroup: "Pecho" },
  { name: "Elevaciones Laterales", muscleGroup: "Hombros" },
  { name: "Curl Martillo", muscleGroup: "Bíceps" },
  { name: "Press Francés", muscleGroup: "Tríceps" },
  { name: "Crunch Abdominal", muscleGroup: "Core" },
  { name: "Patada de Glúteo", muscleGroup: "Glúteos" },
  { name: "Femoral Tumbado", muscleGroup: "Isquiotibiales" },
  { name: "Gemelo de Pie", muscleGroup: "Pantorrillas" },
  { name: "Burpees", muscleGroup: "Fullbody" },
].map((e) => ({ ...e, defaultSets: 4, defaultReps: "12", defaultRest: 90, suggestedWeight: "Peso corporal", notes: "", videoUrl: "" }));

const emptyForm = { name: "", muscleGroup: "Pecho", defaultSets: "4", defaultReps: "12", defaultRest: "90", suggestedWeight: "Peso corporal", notes: "", videoUrl: "" };

export default function AdminEjercicios() {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [seeded, setSeeded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editEx, setEditEx] = useState<Exercise | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<Exercise | null>(null);
  const [videoPickerOpen, setVideoPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const exs = await getAllExercises();
    const typed = exs as Exercise[];
    setExercises(typed);
    if (typed.length === 0 && !seeded) {
      setSeeded(true);
      await Promise.all(SEED_EXERCISES.map((ex) => addExercise(ex)));
      const reloaded = await getAllExercises();
      setExercises(reloaded as Exercise[]);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const normalizedSearch = search.trim().toLocaleLowerCase("es");
  const filtered = exercises.filter((e) =>
    e.name.toLocaleLowerCase("es").includes(normalizedSearch) ||
    e.muscleGroup.toLocaleLowerCase("es").includes(normalizedSearch),
  );

  const openCreate = () => { setEditEx(null); setForm(emptyForm); setModalOpen(true); };
  const openEdit = (e: Exercise) => {
    setEditEx(e);
    setForm({ name: e.name, muscleGroup: e.muscleGroup, defaultSets: String(e.defaultSets), defaultReps: String(e.defaultReps), defaultRest: String(e.defaultRest), suggestedWeight: e.suggestedWeight, notes: e.notes ?? "", videoUrl: e.videoUrl ?? "" });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name) { toast.error("El nombre es obligatorio"); return; }
    setSaving(true);
    try {
      const data = { name: form.name, muscleGroup: form.muscleGroup, defaultSets: Number(form.defaultSets), defaultReps: form.defaultReps, defaultRest: Number(form.defaultRest), suggestedWeight: form.suggestedWeight, notes: form.notes, videoUrl: form.videoUrl };
      if (editEx) { await updateExercise(editEx.id, data); toast.success("Ejercicio actualizado"); }
      else { await addExercise(data); toast.success("Ejercicio añadido"); }
      setModalOpen(false);
      load();
    } catch { toast.error("Error al guardar"); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try { await deleteExercise(deleteTarget.id); toast.success("Ejercicio eliminado"); setDeleteTarget(null); load(); }
    catch { toast.error("Error al eliminar"); }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Biblioteca de Ejercicios</h1>
        <Button onClick={openCreate} data-testid="button-create-exercise"><Plus size={16} className="mr-2" />Añadir ejercicio</Button>
      </div>
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Buscar ejercicio..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 bg-card border-card-border" data-testid="input-search-exercises" />
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <div className="bg-card border border-card-border rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-card-border">
              <th className="text-left px-5 py-3 text-muted-foreground font-medium">Nombre</th>
               <th className="text-left px-5 py-3 text-muted-foreground font-medium hidden sm:table-cell">Grupo muscular</th>
              <th className="text-left px-5 py-3 text-muted-foreground font-medium hidden md:table-cell">Series × Reps</th>
              <th className="text-left px-5 py-3 text-muted-foreground font-medium hidden lg:table-cell">Descanso</th>
              <th className="px-5 py-3" />
            </tr></thead>
            <tbody className="divide-y divide-card-border">
              {filtered.map((ex) => (
                <tr key={ex.id} className="hover:bg-secondary/30 transition-colors" data-testid={`row-exercise-${ex.id}`}>
                  <td className="px-5 py-3 font-medium text-foreground">{ex.name}</td>
                  <td className="px-5 py-3 hidden sm:table-cell"><Badge variant="secondary">{ex.muscleGroup}</Badge></td>
                  <td className="px-5 py-3 hidden md:table-cell text-muted-foreground">{ex.defaultSets}×{ex.defaultReps}</td>
                  <td className="px-5 py-3 hidden lg:table-cell text-muted-foreground">{ex.defaultRest}s</td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(ex)} data-testid={`button-edit-ex-${ex.id}`}><Edit size={14} /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteTarget(ex)} data-testid={`button-delete-ex-${ex.id}`}><Trash2 size={14} /></Button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={5} className="px-5 py-8 text-center text-muted-foreground">No se encontraron ejercicios</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg bg-card border-card-border max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editEx ? "Editar ejercicio" : "Añadir ejercicio"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1"><Label>Nombre *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="bg-background" data-testid="input-ex-name" /></div>
            <div className="space-y-1">
              <Label>Grupo muscular</Label>
              <Select value={form.muscleGroup} onValueChange={(v) => setForm({ ...form, muscleGroup: v })}>
                <SelectTrigger className="bg-background" data-testid="select-ex-muscle"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-card border-card-border">{MUSCLE_GROUPS.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1"><Label>Series</Label><Input type="number" value={form.defaultSets} onChange={(e) => setForm({ ...form, defaultSets: e.target.value })} className="bg-background" data-testid="input-ex-sets" /></div>
              <div className="space-y-1"><Label>Reps</Label><Input value={form.defaultReps} onChange={(e) => setForm({ ...form, defaultReps: e.target.value })} className="bg-background" data-testid="input-ex-reps" /></div>
              <div className="space-y-1"><Label>Descanso (s)</Label><Input type="number" value={form.defaultRest} onChange={(e) => setForm({ ...form, defaultRest: e.target.value })} className="bg-background" data-testid="input-ex-rest" /></div>
            </div>
            <div className="space-y-1"><Label>Peso sugerido</Label><Input value={form.suggestedWeight} onChange={(e) => setForm({ ...form, suggestedWeight: e.target.value })} className="bg-background" data-testid="input-ex-weight" /></div>
            <div className="space-y-1"><Label>Notas</Label><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="bg-background" rows={2} data-testid="input-ex-notes" /></div>
            <div className="space-y-1">
              <Label>Video URL</Label>
              <div className="flex gap-2">
                <Input value={form.videoUrl} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} placeholder="https://youtube.com/..." className="bg-background flex-1" data-testid="input-ex-video" />
                <Button type="button" variant="outline" size="icon" onClick={() => setVideoPickerOpen(true)} data-testid="button-pick-video"><Video size={16} /></Button>
              </div>
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancelar</Button>
              <Button onClick={handleSave} disabled={saving} data-testid="button-save-exercise">{saving ? "Guardando..." : "Guardar"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent className="bg-card border-card-border">
          <AlertDialogHeader><AlertDialogTitle>Eliminar ejercicio</AlertDialogTitle><AlertDialogDescription>¿Eliminar "{deleteTarget?.name}"?</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDelete}>Eliminar</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <VideoPickerModal open={videoPickerOpen} onClose={() => setVideoPickerOpen(false)} onSelect={(url) => setForm({ ...form, videoUrl: url })} />
    </div>
  );
}
