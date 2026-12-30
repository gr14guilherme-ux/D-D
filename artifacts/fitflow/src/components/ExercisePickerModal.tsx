import { useState, useEffect } from "react";
import { getAllExercises } from "@/lib/firestore-utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search } from "lucide-react";

export interface ExerciseDoc {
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

interface ExercisePickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (exercise: ExerciseDoc) => void;
}

export function ExercisePickerModal({ open, onClose, onSelect }: ExercisePickerModalProps) {
  const [exercises, setExercises] = useState<ExerciseDoc[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (open) {
      getAllExercises().then((exs) => setExercises(exs as ExerciseDoc[]));
    }
  }, [open]);

  const filtered = exercises.filter((e) =>
    e.name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg bg-card border-card-border">
        <DialogHeader>
          <DialogTitle>Seleccionar ejercicio</DialogTitle>
        </DialogHeader>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar ejercicio..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 bg-background"
            data-testid="input-exercise-search"
          />
        </div>
        <div className="max-h-80 overflow-y-auto space-y-1 mt-2">
          {filtered.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-6">No se encontraron ejercicios</p>
          ) : (
            filtered.map((ex) => (
              <button
                key={ex.id}
                className="w-full flex items-center justify-between p-2.5 rounded-lg hover:bg-secondary transition-colors text-left"
                onClick={() => { onSelect(ex); onClose(); }}
                data-testid={`exercise-option-${ex.id}`}
              >
                <span className="text-sm font-medium text-foreground">{ex.name}</span>
                <Badge variant="secondary" className="text-xs ml-2 shrink-0">{ex.muscleGroup}</Badge>
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
