export function debounce<T extends (...args: unknown[]) => void>(fn: T, delay: number): (...args: Parameters<T>) => void {
  let timer: ReturnType<typeof setTimeout>;
  return (...args: Parameters<T>) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayStr(): string {
  return formatDate(new Date());
}

export function previousDateStr(dateStr: string): string {
  const date = new Date(`${dateStr}T12:00:00`);
  date.setDate(date.getDate() - 1);
  return formatDate(date);
}

export function getActiveStreak(streak: number, lastWorkoutDate?: string, todayDate = todayStr()): number {
  if (!lastWorkoutDate) return 0;
  return lastWorkoutDate === todayDate || lastWorkoutDate === previousDateStr(todayDate)
    ? Math.max(0, streak)
    : 0;
}

export function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export function extractYouTubeId(url: string): string | null {
  const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

export function getYouTubeThumbnail(url: string): string | null {
  const id = extractYouTubeId(url);
  return id ? `https://img.youtube.com/vi/${id}/mqdefault.jpg` : null;
}

export function exportCSV(headers: string[], rows: string[][], filename: string) {
  const csvContent =
    [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const DAY_KEYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
export type DayKey = typeof DAY_KEYS[number];

export const DAY_LABELS: Record<DayKey, string> = {
  monday: "Lunes",
  tuesday: "Martes",
  wednesday: "Miércoles",
  thursday: "Jueves",
  friday: "Viernes",
  saturday: "Sábado",
  sunday: "Domingo",
};

export function getTodayDayKey(): DayKey {
  const days: DayKey[] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  return days[new Date().getDay()];
}

export const MUSCLE_GROUPS = [
  "Pecho", "Espalda", "Hombros", "Bíceps", "Tríceps",
  "Core", "Glúteos", "Cuádriceps", "Isquiotibiales", "Pantorrillas", "Fullbody", "Otro"
];

export const VIDEO_CATEGORIES = ["Fuerza", "Cardio", "Movilidad", "Técnica", "Otro"];

export const MEAL_KEYS = ["breakfast", "morningSnack", "lunch", "afternoonSnack", "dinner"] as const;
export type MealKey = typeof MEAL_KEYS[number];
export const MEAL_LABELS: Record<MealKey, string> = {
  breakfast: "Desayuno",
  morningSnack: "Media mañana",
  lunch: "Almuerzo",
  afternoonSnack: "Merienda",
  dinner: "Cena",
};

export interface FoodItem {
  id: string;
  name: string;
  brand: string;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
}

export interface FoodEntry {
  name: string;
  quantity: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export function calcMacros(food: FoodItem, quantity: number): Omit<FoodEntry, "name" | "quantity"> {
  return {
    calories: Math.round((food.kcal_100g * quantity) / 100),
    protein: Math.round((food.protein_100g * quantity) / 100 * 10) / 10,
    carbs: Math.round((food.carbs_100g * quantity) / 100 * 10) / 10,
    fat: Math.round((food.fat_100g * quantity) / 100 * 10) / 10,
  };
}
