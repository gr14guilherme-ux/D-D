import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  documentId,
  query,
  where,
  orderBy,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  type DocumentData,
  type QuerySnapshot,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { previousDateStr } from "@/lib/utils-fitflow";

export { serverTimestamp };

// Users
export async function getAllUsers() {
  const snap = await getDocs(collection(db, "users"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getUserDoc(uid: string) {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function updateUser(uid: string, data: Record<string, unknown>) {
  await updateDoc(doc(db, "users", uid), data);
}

export async function recordDailyAccess(uid: string, date: string): Promise<void> {
  await Promise.all([
    setDoc(
      doc(db, "logs", uid, "activity", date),
      { date, accessedAt: serverTimestamp() },
      { merge: true },
    ),
    updateUser(uid, { lastActive: serverTimestamp() }),
  ]);
}

/**
 * Update the current workout streak once per local calendar date.
 * A transaction prevents simultaneous sessions from losing an increment.
 */
export async function updateStreak(uid: string, todayDate: string): Promise<void> {
  const userRef = doc(db, "users", uid);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(userRef);
    if (!snap.exists()) return;

    const data = snap.data();
    const lastDate = data["lastWorkoutDate"] as string | undefined;
    const currentStreak = Number(data["streak"]) || 0;
    const record = Number(data["streakRecord"]) || 0;

    if (lastDate === todayDate) return;

    const newStreak = lastDate === previousDateStr(todayDate) ? currentStreak + 1 : 1;
    transaction.update(userRef, {
      streak: newStreak,
      streakRecord: Math.max(record, newStreak),
      lastWorkoutDate: todayDate,
    });
  });
}

// Exercises
export async function getAllExercises() {
  const snap = await getDocs(collection(db, "exercises"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function addExercise(data: Record<string, unknown>) {
  return await addDoc(collection(db, "exercises"), { ...data, createdAt: serverTimestamp() });
}

export async function updateExercise(id: string, data: Record<string, unknown>) {
  await updateDoc(doc(db, "exercises", id), data);
}

export async function deleteExercise(id: string) {
  await deleteDoc(doc(db, "exercises", id));
}

// Videos
export async function getAllVideos() {
  const snap = await getDocs(collection(db, "videos"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function addVideo(data: Record<string, unknown>) {
  return await addDoc(collection(db, "videos"), { ...data, createdAt: serverTimestamp() });
}

export async function updateVideo(id: string, data: Record<string, unknown>) {
  await updateDoc(doc(db, "videos", id), data);
}

export async function deleteVideo(id: string) {
  await deleteDoc(doc(db, "videos", id));
}

// Routines
export async function getAllRoutines() {
  const snap = await getDocs(collection(db, "routines"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getRoutine(id: string) {
  const snap = await getDoc(doc(db, "routines", id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function addRoutine(data: Record<string, unknown>) {
  return await addDoc(collection(db, "routines"), { ...data, createdAt: serverTimestamp() });
}

export async function updateRoutine(id: string, data: Record<string, unknown>) {
  await updateDoc(doc(db, "routines", id), data);
}

export async function deleteRoutine(id: string) {
  await deleteDoc(doc(db, "routines", id));
}

export interface RoutineAssignmentHistoryRecord {
  id: string;
  weekStart: string;
  routineId: string;
  routineName: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  routineSnapshot: Record<string, unknown>;
}

export async function getRoutineAssignmentHistory(weekStart: string): Promise<RoutineAssignmentHistoryRecord[]> {
  const snap = await getDocs(query(
    collection(db, "routineAssignmentHistory"),
    where("weekStart", "==", weekStart),
  ));
  return snap.docs.map((entry) => ({ id: entry.id, ...entry.data() } as RoutineAssignmentHistoryRecord));
}

/**
 * Preserve the first routine assignment seen for a client during a week.
 * A deterministic document ID makes repeated saves idempotent.
 */
export async function archiveRoutineAssignmentForWeek(
  weekStart: string,
  assignment: Omit<RoutineAssignmentHistoryRecord, "id" | "weekStart">,
): Promise<void> {
  const historyRef = doc(db, "routineAssignmentHistory", `${weekStart}_${assignment.clientId}`);
  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(historyRef);
    if (existing.exists()) return;
    transaction.set(historyRef, {
      ...assignment,
      weekStart,
      archivedAt: serverTimestamp(),
    });
  });
}

// Diets
export async function getAllDiets() {
  const snap = await getDocs(collection(db, "diets"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getDiet(id: string) {
  const snap = await getDoc(doc(db, "diets", id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function addDiet(data: Record<string, unknown>) {
  return await addDoc(collection(db, "diets"), { ...data, createdAt: serverTimestamp() });
}

export async function updateDiet(id: string, data: Record<string, unknown>) {
  await updateDoc(doc(db, "diets", id), data);
}

export async function deleteDiet(id: string) {
  await deleteDoc(doc(db, "diets", id));
}

// Logs
export async function getWorkoutLog(uid: string, date: string) {
  const snap = await getDoc(doc(db, "logs", uid, "workouts", date));
  if (!snap.exists()) return null;
  return snap.data();
}

export async function setWorkoutLog(uid: string, date: string, data: Record<string, unknown>) {
  await setDoc(doc(db, "logs", uid, "workouts", date), data, { merge: true });
}

export async function getNutritionLog(uid: string, date: string) {
  const snap = await getDoc(doc(db, "logs", uid, "nutrition", date));
  if (!snap.exists()) return null;
  return snap.data();
}

export async function setNutritionLog(uid: string, date: string, data: Record<string, unknown>) {
  await setDoc(doc(db, "logs", uid, "nutrition", date), data, { merge: true });
}

export async function getAllWorkoutLogs(uid: string) {
  const snap = await getDocs(collection(db, "logs", uid, "workouts"));
  return snap.docs.map((d) => ({ date: d.id, ...d.data() }));
}

export async function getWorkoutLogsForDateRange(uid: string, startDate: string, endDate: string) {
  const workoutLogs = collection(db, "logs", uid, "workouts");
  const snap = await getDocs(query(
    workoutLogs,
    where(documentId(), ">=", startDate),
    where(documentId(), "<=", endDate),
  ));
  return snap.docs.map((d) => ({ ...d.data(), date: d.id }));
}

export async function getAllAccessLogs(uid: string) {
  const snap = await getDocs(collection(db, "logs", uid, "activity"));
  return snap.docs.map((d) => ({ ...d.data(), date: d.id }));
}

export async function getAccessLogsForDateRange(uid: string, startDate: string, endDate: string) {
  const accessLogs = collection(db, "logs", uid, "activity");
  const snap = await getDocs(query(
    accessLogs,
    where(documentId(), ">=", startDate),
    where(documentId(), "<=", endDate),
  ));
  return snap.docs.map((d) => ({ ...d.data(), date: d.id }));
}

export async function getAllNutritionLogs(uid: string) {
  const snap = await getDocs(collection(db, "logs", uid, "nutrition"));
  return snap.docs.map((d) => ({ date: d.id, ...d.data() }));
}

export function subscribeToDoc(pathSegments: [string, string, ...string[]], callback: (data: DocumentData | null) => void) {
  return onSnapshot(doc(db, ...pathSegments), (snap) => {
    callback(snap.exists() ? snap.data() : null);
  });
}

export function subscribeToCollection(pathSegments: [string, ...string[]], callback: (data: DocumentData[]) => void) {
  return onSnapshot(collection(db, ...pathSegments), (snap: QuerySnapshot) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
}
