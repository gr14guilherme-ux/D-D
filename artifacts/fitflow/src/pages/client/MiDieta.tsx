import { useEffect, useState } from "react";
import { onSnapshot, doc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { getDiet } from "@/lib/firestore-utils";
import { MEAL_KEYS, MEAL_LABELS, type MealKey, type FoodEntry, todayStr } from "@/lib/utils-fitflow";
import { FoodSearchModal } from "@/components/FoodSearchModal";
import { Button } from "@/components/ui/button";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

interface Diet {
  name: string;
  dailyCalories: number;
  macros: { protein: number; carbs: number; fat: number };
  meals: Record<MealKey, FoodEntry[]>;
}

interface NutritionLog {
  meals: Record<MealKey, FoodEntry[]>;
  totals: { calories: number; protein: number; carbs: number; fat: number };
}

export default function MiDieta() {
  const { user, userDoc } = useAuth();
  const [diet, setDiet] = useState<Diet | null>(null);
  const [log, setLog] = useState<NutritionLog | null>(null);
  const [foodModal, setFoodModal] = useState<MealKey | null>(null);
  const [loading, setLoading] = useState(true);
  const dateStr = todayStr();

  useEffect(() => {
    if (!user || !userDoc?.assignedDiet) { setLoading(false); return; }
    getDiet(userDoc.assignedDiet).then((d) => { setDiet(d as Diet | null); setLoading(false); });
  }, [user, userDoc?.assignedDiet]);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, "logs", user.uid, "nutrition", dateStr), (snap) => {
      setLog(snap.exists() ? snap.data() as NutritionLog : null);
    });
    return unsub;
  }, [user, dateStr]);

  const loggedMeals = log?.meals ?? {} as Record<MealKey, FoodEntry[]>;
  const totals = {
    calories: MEAL_KEYS.reduce((s, m) => s + (loggedMeals[m] ?? []).reduce((a, f) => a + f.calories, 0), 0),
    protein: MEAL_KEYS.reduce((s, m) => s + (loggedMeals[m] ?? []).reduce((a, f) => a + f.protein, 0), 0),
    carbs: MEAL_KEYS.reduce((s, m) => s + (loggedMeals[m] ?? []).reduce((a, f) => a + f.carbs, 0), 0),
    fat: MEAL_KEYS.reduce((s, m) => s + (loggedMeals[m] ?? []).reduce((a, f) => a + f.fat, 0), 0),
  };

  const saveLog = async (meals: Record<MealKey, FoodEntry[]>) => {
    if (!user) return;
    const newTotals = {
      calories: MEAL_KEYS.reduce((s, m) => s + (meals[m] ?? []).reduce((a, f) => a + f.calories, 0), 0),
      protein: MEAL_KEYS.reduce((s, m) => s + (meals[m] ?? []).reduce((a, f) => a + f.protein, 0), 0),
      carbs: MEAL_KEYS.reduce((s, m) => s + (meals[m] ?? []).reduce((a, f) => a + f.carbs, 0), 0),
      fat: MEAL_KEYS.reduce((s, m) => s + (meals[m] ?? []).reduce((a, f) => a + f.fat, 0), 0),
    };
    await setDoc(doc(db, "logs", user.uid, "nutrition", dateStr), { meals, totals: newTotals }, { merge: true });
  };

  const addFood = async (meal: MealKey, entry: FoodEntry) => {
    const newMeals = { ...loggedMeals };
    newMeals[meal] = [...(newMeals[meal] ?? []), entry];
    await saveLog(newMeals).catch(() => toast.error("Error al guardar"));
  };

  const removeFood = async (meal: MealKey, idx: number) => {
    const newMeals = { ...loggedMeals };
    newMeals[meal] = (newMeals[meal] ?? []).filter((_, i) => i !== idx);
    await saveLog(newMeals).catch(() => toast.error("Error al guardar"));
  };

  const calPct = diet ? Math.min(100, Math.round((totals.calories / diet.dailyCalories) * 100)) : 0;

  const macroChartData = diet ? [
    { name: "Proteína", value: totals.protein, color: "#60a5fa", goal: diet.macros.protein },
    { name: "Carbos", value: totals.carbs, color: "#facc15", goal: diet.macros.carbs },
    { name: "Grasa", value: totals.fat, color: "#fb923c", goal: diet.macros.fat },
  ] : [];

  if (loading) return <div className="flex justify-center items-center h-64"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>;
  if (!userDoc?.assignedDiet) return <div className="p-6 text-center text-muted-foreground py-20">No tienes una dieta asignada todavía</div>;

  return (
    <div className="p-4 md:p-6 space-y-4 pb-24 md:pb-6">
      <div>
        <h1 className="text-2xl font-bold">Mi Dieta</h1>
        {diet && <p className="text-xs text-primary font-semibold mt-0.5">{diet.name}</p>}
      </div>

      {diet && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Calorie progress */}
          <div className="bg-card border border-card-border rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-semibold text-muted-foreground">Calorías hoy</p>
              <p className="text-sm font-bold text-foreground">{totals.calories} / {diet.dailyCalories} kcal</p>
            </div>
            <div className="h-2 bg-secondary rounded-full overflow-hidden">
              <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${calPct}%` }} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">{calPct}% del objetivo</p>
          </div>

          {/* Macro rings */}
          <div className="bg-card border border-card-border rounded-xl p-4">
            <p className="text-sm font-semibold text-muted-foreground mb-2">Macros</p>
            <div className="flex items-center gap-4">
              <ResponsiveContainer width={80} height={80}>
                <PieChart>
                  <Pie data={macroChartData} dataKey="value" innerRadius={25} outerRadius={38} startAngle={90} endAngle={-270} strokeWidth={0}>
                    {macroChartData.map((entry, index) => (
                      <Cell key={index} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "hsl(0 0% 10%)", border: "1px solid hsl(0 0% 16%)", borderRadius: 8, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1">
                {macroChartData.map((m) => (
                  <div key={m.name} className="flex items-center gap-2 text-xs">
                    <div className="w-2 h-2 rounded-full" style={{ background: m.color }} />
                    <span className="text-muted-foreground">{m.name}:</span>
                    <span className="font-semibold text-foreground">{m.value.toFixed(1)}g / {m.goal}g</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Meals */}
      {MEAL_KEYS.map((meal) => {
        const plannedFoods = diet?.meals?.[meal] ?? [];
        const loggedFoods = loggedMeals[meal] ?? [];
        const mealCals = loggedFoods.reduce((s, f) => s + f.calories, 0);
        return (
          <div key={meal} className="bg-card border border-card-border rounded-xl p-4" data-testid={`meal-${meal}`}>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="font-semibold text-foreground">{MEAL_LABELS[meal]}</h3>
                {mealCals > 0 && <p className="text-xs text-primary">{mealCals} kcal consumidas</p>}
              </div>
              <Button variant="outline" size="sm" onClick={() => setFoodModal(meal)} data-testid={`button-log-food-${meal}`}>
                <Plus size={14} className="mr-1" />
                Registrar
              </Button>
            </div>

            {/* Planned foods */}
            {plannedFoods.length > 0 && (
              <div className="mb-2 space-y-0.5">
                <p className="text-xs text-muted-foreground font-medium mb-1">Plan:</p>
                {plannedFoods.map((f, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="flex-1">{f.name}</span>
                    <span>{f.quantity}g · {f.calories} kcal</span>
                  </div>
                ))}
              </div>
            )}

            {/* Logged foods */}
            {loggedFoods.length > 0 && (
              <div className="space-y-0.5">
                <p className="text-xs text-muted-foreground font-medium mb-1">Consumido:</p>
                {loggedFoods.map((f, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-foreground py-1 border-b border-card-border last:border-0" data-testid={`logged-food-${meal}-${i}`}>
                    <span className="flex-1">{f.name}</span>
                    <span className="text-muted-foreground">{f.quantity}g</span>
                    <span className="text-primary font-semibold">{f.calories} kcal</span>
                    <Button variant="ghost" size="icon" className="h-5 w-5 text-destructive hover:text-destructive" onClick={() => removeFood(meal, i)}><Trash2 size={10} /></Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      <FoodSearchModal
        open={foodModal !== null}
        onClose={() => setFoodModal(null)}
        onAdd={(entry) => { if (foodModal) addFood(foodModal, entry); setFoodModal(null); }}
      />
    </div>
  );
}
