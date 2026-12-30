import { useState, useEffect, useRef } from "react";
import { useSearchFood } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Search } from "lucide-react";
import { type FoodItem, type FoodEntry, calcMacros } from "@/lib/utils-fitflow";

interface FoodSearchModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (entry: FoodEntry) => void;
}

export function FoodSearchModal({ open, onClose, onAdd }: FoodSearchModalProps) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [quantity, setQuantity] = useState("100");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedQuery(query);
    }, 400);
  }, [query]);

  const { data: results = [], isLoading, isError } = useSearchFood(
    { q: debouncedQuery },
    { query: { enabled: debouncedQuery.length > 2, queryKey: ["searchFood", debouncedQuery] } },
  );

  const handleAdd = () => {
    if (!selectedFood) return;
    const qty = parseFloat(quantity) || 100;
    const macros = calcMacros(selectedFood, qty);
    onAdd({ name: selectedFood.name, quantity: qty, ...macros });
    setQuery("");
    setDebouncedQuery("");
    setSelectedFood(null);
    setQuantity("100");
    onClose();
  };

  const handleClose = () => {
    setQuery("");
    setDebouncedQuery("");
    setSelectedFood(null);
    setQuantity("100");
    onClose();
  };

  const qty = parseFloat(quantity) || 0;
  const preview = selectedFood && qty > 0 ? calcMacros(selectedFood, qty) : null;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg bg-card border-card-border">
        <DialogHeader>
          <DialogTitle>Añadir alimento</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar alimento..."
              value={query}
              onChange={(e) => { setQuery(e.target.value); setSelectedFood(null); }}
              className="pl-9 bg-background"
              data-testid="input-food-search"
            />
          </div>

          {isLoading && (
            <p className="text-muted-foreground text-sm text-center py-2">Buscando...</p>
          )}

          {isError && (
            <p className="text-destructive text-sm text-center py-2">
              No se pudo conectar con Open Food Facts. Inténtalo de nuevo en unos segundos.
            </p>
          )}

          {!selectedFood && results.length > 0 && (
            <div className="max-h-48 overflow-y-auto border border-border rounded-lg divide-y divide-border">
              {results.map((item) => (
                <button
                  key={item.id}
                  className="w-full text-left px-3 py-2.5 hover:bg-secondary transition-colors"
                  onClick={() => setSelectedFood(item as FoodItem)}
                  data-testid={`food-option-${item.id}`}
                >
                  <p className="text-sm font-medium text-foreground truncate">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.brand && `${item.brand} · `}
                    {item.kcal_100g} kcal · P {item.protein_100g}g · C {item.carbs_100g}g · G {item.fat_100g}g /100g
                  </p>
                </button>
              ))}
            </div>
          )}

          {selectedFood && (
            <div className="bg-secondary/50 rounded-lg p-3 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-foreground">{selectedFood.name}</p>
                <button
                  className="text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => setSelectedFood(null)}
                >
                  Cambiar
                </button>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="quantity" className="text-xs text-muted-foreground">Cantidad (g)</Label>
                <Input
                  id="quantity"
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="bg-background"
                  data-testid="input-food-quantity"
                />
              </div>
              {preview && (
                <div className="grid grid-cols-4 gap-2 text-center">
                  {[
                    { label: "Calorías", value: `${preview.calories} kcal` },
                    { label: "Proteína", value: `${preview.protein}g` },
                    { label: "Carbos", value: `${preview.carbs}g` },
                    { label: "Grasa", value: `${preview.fat}g` },
                  ].map((m) => (
                    <div key={m.label} className="bg-background rounded p-1.5">
                      <p className="text-xs text-primary font-semibold">{m.value}</p>
                      <p className="text-xs text-muted-foreground">{m.label}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2 justify-end">
            <Button variant="ghost" onClick={handleClose}>Cancelar</Button>
            <Button
              onClick={handleAdd}
              disabled={!selectedFood || !quantity}
              data-testid="button-add-food"
            >
              Añadir
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
