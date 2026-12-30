import { useEffect, useState } from "react";
import { collection, getDocs, doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { getAllDiets, addDiet, updateDiet, deleteDiet } from "@/lib/firestore-utils";
import { MEAL_KEYS, MEAL_LABELS, type MealKey, type FoodEntry } from "@/lib/utils-fitflow";
import { FoodSearchModal } from "@/components/FoodSearchModal";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Trash2, Edit, ArrowLeft } from "lucide-react";

interface Diet {
  id: string;
  name: string;
  dailyCalories: number;
  assignedTo: string[];
  macros: { protein: number; carbs: number; fat: number };
  meals: Record<MealKey, FoodEntry[]>;
}

interface Client { id: string; name: string; email: string; }

function emptyDiet(): Omit<Diet, "id"> {
  const meals = {} as Record<MealKey, FoodEntry[]>;
  MEAL_KEYS.forEach((k) => { meals[k] = []; });
  return { name: "", dailyCalories: 2000, assignedTo: [], macros: { protein: 150, carbs: 200, fat: 60 }, meals };
}

export default function AdminDietas() {
  useAuth();
  const [diets, setDiets] = useState<Diet[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Diet | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Diet | null>(null);
  const [foodModal, setFoodModal] = useState<MealKey | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const [dList, snap] = await Promise.all([getAllDiets(), getDocs(collection(db, "users"))]);
    setDiets(dList as Diet[]);
    setClients(
      snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as Client & { role: string }))
        .filter((u) => (u as unknown as { role: string }).role === "client") as Client[]
    );
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => setEditing({ ...emptyDiet(), id: "" });
  const openEdit = (d: Diet) => setEditing({ ...d });

  // ─── SAVE ────────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!editing) return;
    if (!editing.name) { toast.error("El nombre es obligatorio"); return; }
    setSaving(true);
    try {
      const { id, ...data } = editing;
      const prevDiet = diets.find((d) => d.id === id);
      const prevAssigned = prevDiet?.assignedTo ?? [];

      if (id) {
        await updateDiet(id, data);
        const added = editing.assignedTo.filter((uid) => !prevAssigned.includes(uid));
        const removed = prevAssigned.filter((uid) => !editing.assignedTo.includes(uid));
        await Promise.all([
          ...added.map((uid) => updateDoc(doc(db, "users", uid), { assignedDiet: id })),
          ...removed.map((uid) => updateDoc(doc(db, "users", uid), { assignedDiet: null })),
        ]);
        toast.success("Dieta guardada");
      } else {
        const ref = await addDiet(data);
        await Promise.all(
          editing.assignedTo.map((uid) => updateDoc(doc(db, "users", uid), { assignedDiet: ref.id }))
        );
        toast.success("Dieta creada");
      }

      setEditing(null);
      load();
    } catch (err) {
      console.error("Error guardando dieta:", err);
      toast.error("Error al guardar la dieta");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDiet(deleteTarget.id);
      await Promise.all(
        (deleteTarget.assignedTo ?? []).map((uid) => updateDoc(doc(db, "users", uid), { assignedDiet: null }))
      );
      toast.success("Dieta eliminada");
      setDeleteTarget(null);
      load();
    } catch {
      toast.error("Error al eliminar");
    }
  };

  // ─── FOOD HELPERS ────────────────────────────────────────────────────────────
  const removeFood = (meal: MealKey, idx: number) => {
    if (!editing) return;
    const meals = { ...editing.meals };
    meals[meal] = meals[meal].filter((_, i) => i !== idx);
    setEditing({ ...editing, meals });
  };

  const onAddFood = (meal: MealKey, entry: FoodEntry) => {
    if (!editing) return;
    const meals = { ...editing.meals };
    meals[meal] = [...(meals[meal] ?? []), entry];
    setEditing({ ...editing, meals });
  };

  // ─── EDITOR VIEW ─────────────────────────────────────────────────────────────
  if (editing) {
    return (
      <div className="p-6 space-y-5">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setEditing(null)} data-testid="button-back">
            <ArrowLeft size={18} />
          </Button>
          <Input
            value={editing.name}
            onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            placeholder="Nombre de la dieta"
            className="text-xl font-bold bg-transparent border-0 border-b border-card-border rounded-none px-0 focus-visible:ring-0 text-foreground w-64"
            data-testid="input-diet-name"
          />
          <Button onClick={handleSave} disabled={saving} className="ml-auto" data-testid="button-save-diet">
            {saving ? "Guardando..." : "Guardar dieta"}
          </Button>
        </div>

        {/* Macro goals */}
        <div className="bg-card border border-card-border rounded-xl p-4">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Objetivos</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { id: "dailyCalories", label: "Calorías/día" },
              { id: "protein", label: "Proteína (g)" },
              { id: "carbs", label: "Carbos (g)" },
              { id: "fat", label: "Grasa (g)" },
            ].map(({ id, label }) => (
              <div key={id} className="space-y-1">
                <Label className="text-xs text-muted-foreground">{label}</Label>
                <Input
                  type="number"
                  value={id === "dailyCalories" ? editing.dailyCalories : editing.macros[id as keyof typeof editing.macros]}
                  onChange={(e) => {
                    if (id === "dailyCalories") setEditing({ ...editing, dailyCalories: Number(e.target.value) });
                    else setEditing({ ...editing, macros: { ...editing.macros, [id]: Number(e.target.value) } });
                  }}
                  className="bg-background"
                  data-testid={`input-goal-${id}`}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Meals */}
        {MEAL_KEYS.map((meal) => (
          <div key={meal} className="bg-card border border-card-border rounded-xl p-4" data-testid={`meal-section-${meal}`}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-foreground">{MEAL_LABELS[meal]}</h3>
              <Button variant="outline" size="sm" onClick={() => setFoodModal(meal)} data-testid={`button-add-food-${meal}`}>
                <Plus size={14} className="mr-1" /> Añadir alimento
              </Button>
            </div>
            {(editing.meals[meal] ?? []).length > 0 ? (
              <div className="space-y-0.5">
                {(editing.meals[meal] ?? []).map((food, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-sm py-1.5 border-b border-card-border last:border-0" data-testid={`food-row-${meal}-${idx}`}>
                    <span className="flex-1 text-foreground">{food.name}</span>
                    <span className="text-muted-foreground text-xs">{food.quantity}g</span>
                    <span className="text-primary text-xs font-semibold">{food.calories} kcal</span>
                    <span className="text-blue-400 text-xs hidden sm:block">P: {food.protein}g</span>
                    <span className="text-yellow-400 text-xs hidden sm:block">C: {food.carbs}g</span>
                    <span className="text-orange-400 text-xs hidden sm:block">G: {food.fat}g</span>
                    <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive" onClick={() => removeFood(meal, idx)}>
                      <Trash2 size={12} />
                    </Button>
                  </div>
                ))}
                <div className="flex justify-between text-xs text-muted-foreground pt-1">
                  <span>Total: {(editing.meals[meal] ?? []).reduce((s, f) => s + f.calories, 0)} kcal</span>
                  <span>
                    P: {(editing.meals[meal] ?? []).reduce((s, f) => s + f.protein, 0).toFixed(1)}g ·{" "}
                    C: {(editing.meals[meal] ?? []).reduce((s, f) => s + f.carbs, 0).toFixed(1)}g ·{" "}
                    G: {(editing.meals[meal] ?? []).reduce((s, f) => s + f.fat, 0).toFixed(1)}g
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Sin alimentos añadidos</p>
            )}
          </div>
        ))}

        {/* Client assignment */}
        <div className="bg-card border border-card-border rounded-xl p-4">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Asignar a clientes</h3>
          <div className="space-y-2">
            {clients.map((c) => (
              <label key={c.id} className="flex items-center gap-3 cursor-pointer" data-testid={`assign-client-diet-${c.id}`}>
                <Checkbox
                  checked={editing.assignedTo.includes(c.id)}
                  onCheckedChange={(checked) => setEditing({
                    ...editing,
                    assignedTo: checked ? [...editing.assignedTo, c.id] : editing.assignedTo.filter((uid) => uid !== c.id),
                  })}
                />
                <span className="text-sm text-foreground">{c.name}</span>
                <span className="text-xs text-muted-foreground">{c.email}</span>
              </label>
            ))}
            {clients.length === 0 && <p className="text-sm text-muted-foreground">No hay clientes</p>}
          </div>
        </div>

        <FoodSearchModal
          open={foodModal !== null}
          onClose={() => setFoodModal(null)}
          onAdd={(entry) => { if (foodModal) onAddFood(foodModal, entry); setFoodModal(null); }}
        />
      </div>
    );
  }

  // ─── LIST VIEW ───────────────────────────────────────────────────────────────
  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dietas</h1>
        <Button onClick={openCreate} data-testid="button-create-diet">
          <Plus size={16} className="mr-2" /> Nueva dieta
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {diets.map((d) => (
            <div key={d.id} className="bg-card border border-card-border rounded-xl p-5" data-testid={`card-diet-${d.id}`}>
              <p className="font-semibold text-foreground">{d.name}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {d.dailyCalories} kcal/día · {d.assignedTo?.length ?? 0} cliente(s)
              </p>
              <div className="flex gap-2 mt-4">
                <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(d)} data-testid={`button-edit-diet-${d.id}`}>
                  <Edit size={14} className="mr-1" /> Editar
                </Button>
                <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(d)} data-testid={`button-delete-diet-${d.id}`}>
                  <Trash2 size={16} />
                </Button>
              </div>
            </div>
          ))}
          {diets.length === 0 && (
            <p className="col-span-full text-center text-muted-foreground py-10">No hay dietas creadas</p>
          )}
        </div>
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent className="bg-card border-card-border">
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar dieta</AlertDialogTitle>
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
