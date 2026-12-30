import { createContext, useContext, useEffect, useState } from "react";
import { type User, onAuthStateChanged, signOut } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

export interface UserDoc {
  name: string;
  email: string;
  role: "admin" | "client";
  age?: number | null;
  weight?: number | null;
  height?: number | null;
  goal?: string | null;
  assignedRoutine?: string | null;
  assignedDiet?: string | null;
  lastActive?: unknown;
  streak?: number;
  streakRecord?: number;
  lastWorkoutDate?: string;
}

interface AuthContextType {
  user: User | null;
  userDoc: UserDoc | null;
  loading: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  userDoc: null,
  loading: true,
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userDoc, setUserDoc] = useState<UserDoc | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setUserDoc(null);
        setLoading(false);
      }
    });
    return unsubAuth;
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsubDoc = onSnapshot(doc(db, "users", user.uid), (snap) => {
      if (snap.exists()) {
        setUserDoc(snap.data() as UserDoc);
      }
      setLoading(false);
    });
    return unsubDoc;
  }, [user]);

  const logout = async () => {
    await signOut(auth);
    setUser(null);
    setUserDoc(null);
  };

  return (
    <AuthContext.Provider value={{ user, userDoc, loading, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
