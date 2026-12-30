import { Link, useLocation } from "wouter";
import { useState } from "react";
import { Dumbbell, Salad, BarChart2, User, Menu, X, LogOut } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";

const navItems = [
  { href: "/client", label: "Mi Rutina", icon: Dumbbell },
  { href: "/client/dieta", label: "Mi Dieta", icon: Salad },
  { href: "/client/progreso", label: "Mi Progreso", icon: BarChart2 },
  { href: "/client/perfil", label: "Mi Perfil", icon: User },
];

export function ClientNav() {
  const [location] = useLocation();
  const { logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-sidebar border-r border-sidebar-border">
      <div className="p-6 border-b border-sidebar-border">
        <span className="text-2xl font-black text-white tracking-tight">GR14</span>
        <p className="text-xs text-muted-foreground mt-0.5">Portal Cliente</p>
      </div>
      <nav className="flex-1 p-4 space-y-1" data-testid="client-nav">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = location === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setMobileOpen(false)}
              data-testid={`nav-${label.replace(/\s/g, "-").toLowerCase()}`}
            >
              <div
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                }`}
              >
                <Icon size={18} />
                {label}
              </div>
            </Link>
          );
        })}
      </nav>
      <div className="p-4 border-t border-sidebar-border">
        <Button
          variant="ghost"
          className="w-full justify-start text-muted-foreground hover:text-foreground"
          onClick={logout}
          data-testid="button-logout-client"
        >
          <LogOut size={18} className="mr-2" />
          Cerrar sesión
        </Button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <div className="hidden md:flex w-60 flex-shrink-0 h-screen sticky top-0">
        <div className="w-full">
          <SidebarContent />
        </div>
      </div>

      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-40 flex items-center justify-between px-4 py-3 bg-sidebar border-b border-sidebar-border">
        <span className="text-xl font-black text-white">GR14</span>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileOpen(!mobileOpen)}
          data-testid="button-mobile-menu-client"
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </Button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="w-60 h-full">
            <SidebarContent />
          </div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Mobile bottom tab bar */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center bg-sidebar border-t border-sidebar-border">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = location === href;
          return (
            <Link key={href} href={href} className="flex-1">
              <div
                className={`flex flex-col items-center py-2 text-xs font-medium transition-colors ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <Icon size={20} />
                <span className="mt-0.5">{label.split(" ")[1] || label}</span>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
