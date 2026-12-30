import { useEffect } from "react";
import { Switch, Route, Router as WouterRouter, useLocation, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { AdminSidebar } from "@/components/AdminSidebar";
import { ClientNav } from "@/components/ClientNav";
import { usePushNotifications } from "@/hooks/use-push-notifications";
import { recordDailyAccess } from "@/lib/firestore-utils";
import { todayStr } from "@/lib/utils-fitflow";
import Login from "@/pages/Login";
import AdminDashboard from "@/pages/admin/Dashboard";
import AdminClientes from "@/pages/admin/Clientes";
import AdminRutinas from "@/pages/admin/Rutinas";
import AdminCheckRutinas from "@/pages/admin/CheckRutinas";
import AdminDietas from "@/pages/admin/Dietas";
import AdminVideos from "@/pages/admin/Videos";
import MiRutina from "@/pages/client/MiRutina";
import MiDieta from "@/pages/client/MiDieta";
import MiProgreso from "@/pages/client/MiProgreso";
import MiPerfil from "@/pages/client/MiPerfil";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30000 },
  },
});

function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-background">
      <AdminSidebar />
      <main className="flex-1 min-w-0 md:mt-0 mt-14 overflow-y-auto">{children}</main>
    </div>
  );
}

function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-background">
      <ClientNav />
      <main className="flex-1 min-w-0 md:mt-0 mt-14 overflow-y-auto">{children}</main>
    </div>
  );
}

function AppRouter() {
  const { user, userDoc, loading } = useAuth();
  const [location] = useLocation();
  const userId = user?.uid;
  const userRole = userDoc?.role;

  // Register push notifications only for clients
  usePushNotifications(userDoc?.role === "client" ? (user?.uid ?? null) : null);

  useEffect(() => {
    if (loading || !userId || userRole !== "client") return;
    recordDailyAccess(userId, todayStr()).catch((error) => {
      console.error("No se pudo guardar el acceso diario", error);
    });
  }, [loading, userId, userRole]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    if (location !== "/login") return <Redirect to="/login" />;
    return <Login />;
  }

  if (userDoc?.role === "admin") {
    if (location === "/login" || location === "/") return <Redirect to="/admin" />;
    return (
      <Switch>
        <Route path="/admin">
          <AdminLayout><AdminDashboard /></AdminLayout>
        </Route>
        <Route path="/admin/clientes">
          <AdminLayout><AdminClientes /></AdminLayout>
        </Route>
        <Route path="/admin/rutinas">
          <AdminLayout><AdminRutinas /></AdminLayout>
        </Route>
        <Route path="/admin/check-rutinas">
          <AdminLayout><AdminCheckRutinas /></AdminLayout>
        </Route>
        <Route path="/admin/dietas">
          <AdminLayout><AdminDietas /></AdminLayout>
        </Route>
        <Route path="/admin/videos">
          <AdminLayout><AdminVideos /></AdminLayout>
        </Route>
        <Route><Redirect to="/admin" /></Route>
      </Switch>
    );
  }

  if (userDoc?.role === "client") {
    if (location === "/login" || location === "/") return <Redirect to="/client" />;
    return (
      <Switch>
        <Route path="/client">
          <ClientLayout><MiRutina /></ClientLayout>
        </Route>
        <Route path="/client/dieta">
          <ClientLayout><MiDieta /></ClientLayout>
        </Route>
        <Route path="/client/progreso">
          <ClientLayout><MiProgreso /></ClientLayout>
        </Route>
        <Route path="/client/perfil">
          <ClientLayout><MiPerfil /></ClientLayout>
        </Route>
        <Route><Redirect to="/client" /></Route>
      </Switch>
    );
  }

  // User logged in but no role yet (loading userDoc)
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <AppRouter />
          </WouterRouter>
          <Toaster richColors position="top-right" />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
