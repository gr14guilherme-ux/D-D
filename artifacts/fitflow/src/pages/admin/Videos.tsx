import { useEffect, useState } from "react";
import { getAllVideos, addVideo, updateVideo, deleteVideo } from "@/lib/firestore-utils";
import { getYouTubeThumbnail } from "@/lib/utils-fitflow";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Plus, Edit, Trash2, Play, Search } from "lucide-react";

interface Video { id: string; title: string; url: string; category: string; description?: string; }
const emptyForm = { title: "", url: "", category: "", description: "" };

export default function AdminVideos() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editVideo, setEditVideo] = useState<Video | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<Video | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const vids = await getAllVideos();
    setVideos(vids as Video[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = videos.filter(
    (v) => v.title.toLowerCase().includes(search.toLowerCase()) || v.category.toLowerCase().includes(search.toLowerCase()),
  );

  const openCreate = () => { setEditVideo(null); setForm(emptyForm); setModalOpen(true); };
  const openEdit = (v: Video) => { setEditVideo(v); setForm({ title: v.title, url: v.url, category: v.category, description: v.description ?? "" }); setModalOpen(true); };

  const handleSave = async () => {
    if (!form.title || !form.url) { toast.error("Título y URL son obligatorios"); return; }
    setSaving(true);
    try {
      if (editVideo) {
        await updateVideo(editVideo.id, form);
        toast.success("Video actualizado");
      } else {
        await addVideo(form);
        toast.success("Video añadido");
      }
      setModalOpen(false);
      load();
    } catch { toast.error("Error al guardar"); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try { await deleteVideo(deleteTarget.id); toast.success("Video eliminado"); setDeleteTarget(null); load(); }
    catch { toast.error("Error al eliminar"); }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Biblioteca de Videos</h1>
        <Button onClick={openCreate} data-testid="button-create-video">
          <Plus size={16} className="mr-2" /> Añadir video
        </Button>
      </div>

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Buscar por título o categoría..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 bg-card border-card-border" data-testid="input-search-videos" />
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((v) => {
            const thumb = getYouTubeThumbnail(v.url);
            return (
              <div key={v.id} className="bg-card border border-card-border rounded-xl overflow-hidden" data-testid={`card-video-${v.id}`}>
                {thumb ? (
                  <img src={thumb} alt={v.title} className="w-full h-36 object-cover" />
                ) : (
                  <div className="w-full h-36 bg-secondary flex items-center justify-center">
                    <Play size={32} className="text-muted-foreground" />
                  </div>
                )}
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-foreground truncate">{v.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{v.category}</p>
                      {v.description && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{v.description}</p>}
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(v)} data-testid={`button-edit-video-${v.id}`}><Edit size={14} /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteTarget(v)} data-testid={`button-delete-video-${v.id}`}><Trash2 size={14} /></Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && <p className="col-span-full text-center text-muted-foreground py-10">No se encontraron videos</p>}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md bg-card border-card-border">
          <DialogHeader><DialogTitle>{editVideo ? "Editar video" : "Añadir video"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1"><Label>Título *</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="bg-background" data-testid="input-video-title" /></div>
            <div className="space-y-1"><Label>URL *</Label><Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://youtube.com/..." className="bg-background" data-testid="input-video-url" /></div>
             <div className="space-y-1">
               <Label>Categoría</Label>
               <Input
                 value={form.category}
                 onChange={(e) => setForm({ ...form, category: e.target.value })}
                 placeholder="Ej: Técnica, Movilidad, Piernas..."
                 className="bg-background"
                 data-testid="input-video-category"
               />
             </div>
            <div className="space-y-1"><Label>Descripción</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="bg-background" data-testid="input-video-description" /></div>
            <div className="flex gap-2 justify-end pt-2">
              <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancelar</Button>
              <Button onClick={handleSave} disabled={saving} data-testid="button-save-video">{saving ? "Guardando..." : "Guardar"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent className="bg-card border-card-border">
          <AlertDialogHeader><AlertDialogTitle>Eliminar video</AlertDialogTitle><AlertDialogDescription>¿Eliminar "{deleteTarget?.title}"?</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={handleDelete}>Eliminar</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
