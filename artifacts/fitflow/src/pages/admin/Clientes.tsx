import { useEffect, useState } from "react";
import { collection, getDocs, updateDoc, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useRegisterUser, useDeleteUser } from "@workspace/api-client-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Plus, Trash2, Edit, Eye } from "lucide-react";
import ClientProgressViewer from "./ClientProgressViewer";

interface Client {
  id: string;
  name: string;
  email: string;
  age?: number | null;
  weight?: number | null;
  height?: number | null;
  goal?: string | null;
  assignedRoutine?: string | null;
  assignedDiet?: string | null;
  lastActive?: { seconds: number } | null;
}

const emptyForm = { name: "", email: "", password: "", age: "", weight: "", height: "", goal: "" };

export default function AdminClientes() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editClient, setEditClient] = useState<Client | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const [progressClient, setProgressClient] = useState<Client | null>(null);

  const registerUser = useRegisterUser();
  const deleteUser = useDeleteUser();

  const loadClients = async () => {
    const snap = await getDocs(collection(db, "users"));
    const all = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Client[];
    setClients(all.filter((u) => (u as unknown as { role: string }).role === "client"));
    setLoading(false);
  };

  useEffect(() => { loadClients(); }, []);

  const openCreate = () => { setEditClient(null); setForm(emptyForm); setModalOpen(true); };
  const openEdit = (c: Client) => {
    setEditClient(c);
    setForm({
      name: c.name,
      email: c.email,
      password: "",
      age: String(c.age ?? ""),
      weight: String(c.weight ?? ""),
      height: String(c.height ?? ""),
      goal: c.goal ?? "",
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.email) { toast.error("Nombre y email son obligatorios"); return; }
    try {
      if (editClient) {
        await updateDoc(doc(db, "users", editClient.id), {
          name: form.name,
          age: form.age ? Number(form.age) : null,
          weight: form.weight ? Number(form.weight) : null,
          height: form.height ? Number(form.height) : null,
          goal: form.goal || null,
        });
        toast.success("Cliente actualizado");
      } else {
        if (!form.password) { toast.error("La contraseña es obligatoria"); return; }
        await registerUser.mutateAsync({
          data: {
            name: form.name,
            email: form.email,
            password: form.password,
            age: form.age ? Number(form.age) : null,
            weight: form.weight ? Number(form.weight) : null,
            height: form.height ? Number(form.height) : null,
            goal: form.goal || null,
          },
        });
        toast.success("Cliente creado");
      }
      setModalOpen(false);
      loadClients();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error al guardar";
      toast.error(message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteUser.mutateAsync({ data: { uid: deleteTarget.id } });
      toast.success("Cliente eliminado");
      setDeleteTarget(null);
      loadClients();
    } catch {
      toast.error("Error al eliminar el cliente");
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Clientes</h1>
        <Button onClick={openCreate} data-testid="button-create-client">
          <Plus size={16} className="mr-2" />
          Nuevo cliente
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="bg-card border border-card-border rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-card-border">
                <th className="text-left px-5 py-3 text-muted-foreground font-medium">Nombre</th>
                <th className="text-left px-5 py-3 text-muted-foreground font-medium hidden sm:table-cell">Email</th>
                <th className="text-left px-5 py-3 text-muted-foreground font-medium hidden md:table-cell">Último acceso</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {clients.map((c) => (
                <tr key={c.id} className="hover:bg-secondary/30 transition-colors">
                  <td className="px-5 py-3">
                    <p className="font-medium text-foreground">{c.name}</p>
                  </td>
                  <td className="px-5 py-3 hidden sm:table-cell text-muted-foreground">{c.email}</td>
                  <td className="px-5 py-3 hidden md:table-cell text-muted-foreground">
                    {c.lastActive?.seconds
                      ? new Date(c.lastActive.seconds * 1000).toLocaleDateString("es-ES")
                      : "—"}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <Button variant="ghost" size="icon" onClick={() => setProgressClient(c)} data-testid={`button-view-${c.id}`}>
                        <Eye size={16} />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => openEdit(c)} data-testid={`button-edit-${c.id}`}>
                        <Edit size={16} />
                      </Button>
                      <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(c)} data-testid={`button-delete-${c.id}`}>
                        <Trash2 size={16} />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {clients.length === 0 && (
                <tr><td colSpan={4} className="px-5 py-8 text-center text-muted-foreground">No hay clientes</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Create/Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md bg-card border-card-border">
          <DialogHeader>
            <DialogTitle>{editClient ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {[
              { id: "name", label: "Nombre", type: "text", required: true },
              { id: "email", label: "Email", type: "email", required: !editClient },
              ...(!editClient ? [{ id: "password", label: "Contraseña", type: "password", required: true }] : []),
              { id: "age", label: "Edad", type: "number" },
              { id: "weight", label: "Peso (kg)", type: "number" },
              { id: "height", label: "Altura (cm)", type: "number" },
              { id: "goal", label: "Objetivo", type: "text" },
            ].map(({ id, label, type }) => (
              <div key={id} className="space-y-1">
                <Label htmlFor={id} className="text-sm">{label}</Label>
                <Input
                  id={id}
                  type={type}
                  value={form[id as keyof typeof form]}
                  onChange={(e) => setForm({ ...form, [id]: e.target.value })}
                  className="bg-background"
                  disabled={editClient !== null && id === "email"}
                  data-testid={`input-${id}`}
                />
              </div>
            ))}
            <div className="flex gap-2 justify-end pt-2">
              <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancelar</Button>
              <Button onClick={handleSave} disabled={registerUser.isPending} data-testid="button-save-client">
                {registerUser.isPending ? "Guardando..." : "Guardar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent className="bg-card border-card-border">
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar cliente</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Estás seguro de que quieres eliminar a <strong>{deleteTarget?.name}</strong>? Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDelete} data-testid="button-confirm-delete">
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Progress viewer */}
      {progressClient && (
        <ClientProgressViewer
          client={progressClient}
          open={!!progressClient}
          onClose={() => setProgressClient(null)}
        />
      )}
    </div>
  );
}
