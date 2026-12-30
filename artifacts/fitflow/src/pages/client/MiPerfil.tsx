import { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { updateUser, getRoutine, getDiet } from "@/lib/firestore-utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { User } from "lucide-react";

export default function MiPerfil() {
  const { user, userDoc } = useAuth();
  const [form, setForm] = useState({ name: "", weight: "", height: "", goal: "" });
  const [routineName, setRoutineName] = useState<string | null>(null);
  const [dietName, setDietName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!userDoc) return;
    setForm({
      name: userDoc.name ?? "",
      weight: String(userDoc.weight ?? ""),
      height: String(userDoc.height ?? ""),
      goal: userDoc.goal ?? "",
    });
    if (userDoc.assignedRoutine) {
      getRoutine(userDoc.assignedRoutine).then((r) => {
        if (r && "name" in r) setRoutineName(r.name as string);
      });
    }
    if (userDoc.assignedDiet) {
      getDiet(userDoc.assignedDiet).then((d) => {
        if (d && "name" in d) setDietName(d.name as string);
      });
    }
  }, [userDoc]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await updateUser(user.uid, {
        name: form.name,
        weight: form.weight ? Number(form.weight) : null,
        height: form.height ? Number(form.height) : null,
        goal: form.goal || null,
      });
      toast.success("Perfil actualizado");
    } catch {
      toast.error("Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6 pb-24 md:pb-6 max-w-md">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
          <User size={24} className="text-primary" />
        </div>
        <div>
          <h1 className="text-xl font-bold">{userDoc?.name ?? "Mi Perfil"}</h1>
          <p className="text-xs text-muted-foreground">{userDoc?.email}</p>
        </div>
      </div>

      <div className="bg-card border border-card-border rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Datos personales</h2>
        {[
          { id: "name", label: "Nombre", type: "text" },
          { id: "weight", label: "Peso (kg)", type: "number" },
          { id: "height", label: "Altura (cm)", type: "number" },
          { id: "goal", label: "Objetivo", type: "text" },
        ].map(({ id, label, type }) => (
          <div key={id} className="space-y-1.5">
            <Label htmlFor={id} className="text-sm text-muted-foreground">{label}</Label>
            <Input
              id={id}
              type={type}
              value={form[id as keyof typeof form]}
              onChange={(e) => setForm({ ...form, [id]: e.target.value })}
              className="bg-background"
              data-testid={`input-profile-${id}`}
            />
          </div>
        ))}
        <Button onClick={handleSave} disabled={saving} className="w-full" data-testid="button-save-profile">
          {saving ? "Guardando..." : "Guardar cambios"}
        </Button>
      </div>

      <div className="bg-card border border-card-border rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Asignaciones</h2>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Rutina activa</span>
            <span className="text-sm font-medium text-foreground">{routineName ?? "—"}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Dieta activa</span>
            <span className="text-sm font-medium text-foreground">{dietName ?? "—"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
