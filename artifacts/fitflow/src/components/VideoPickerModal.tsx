import { useState, useEffect } from "react";
import { getAllVideos } from "@/lib/firestore-utils";
import { getYouTubeThumbnail } from "@/lib/utils-fitflow";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Search, Play } from "lucide-react";

interface Video {
  id: string;
  title: string;
  url: string;
  category: string;
  description?: string;
}

interface VideoPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
}

export function VideoPickerModal({ open, onClose, onSelect }: VideoPickerModalProps) {
  const [videos, setVideos] = useState<Video[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (open) {
      getAllVideos().then((vids) => setVideos(vids as Video[]));
    }
  }, [open]);

  const filtered = videos.filter(
    (v) =>
      v.title.toLowerCase().includes(search.toLowerCase()) ||
      v.category.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg bg-card border-card-border">
        <DialogHeader>
          <DialogTitle>Seleccionar video de biblioteca</DialogTitle>
        </DialogHeader>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por título o categoría..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 bg-background"
            data-testid="input-video-search"
          />
        </div>
        <div className="max-h-80 overflow-y-auto space-y-1 mt-2">
          {filtered.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-6">No se encontraron videos</p>
          ) : (
            filtered.map((v) => {
              const thumb = getYouTubeThumbnail(v.url);
              return (
                <button
                  key={v.id}
                  className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-secondary transition-colors text-left"
                  onClick={() => { onSelect(v.url); onClose(); }}
                  data-testid={`video-option-${v.id}`}
                >
                  {thumb ? (
                    <img src={thumb} alt={v.title} className="w-16 h-10 object-cover rounded" />
                  ) : (
                    <div className="w-16 h-10 bg-secondary rounded flex items-center justify-center">
                      <Play size={16} className="text-muted-foreground" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{v.title}</p>
                    <p className="text-xs text-muted-foreground">{v.category}</p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
