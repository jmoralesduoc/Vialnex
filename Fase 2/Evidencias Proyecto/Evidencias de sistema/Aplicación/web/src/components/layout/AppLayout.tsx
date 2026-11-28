import { useState } from "react";
import { Outlet } from "react-router-dom";
import { useResaltado } from "../../hooks/useResaltado";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppLayout() {
  const [drawerAbierto, setDrawerAbierto] = useState(false);
  useResaltado();

  return (
    <div className="flex min-h-screen flex-col bg-papel text-ink">
      <Topbar onAbrirMenu={() => setDrawerAbierto(true)} />

      {drawerAbierto ? (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <Sidebar alNavegar={() => setDrawerAbierto(false)} />
          <button
            type="button"
            aria-label="Cerrar menú"
            className="flex-1 bg-asfalto/60"
            onClick={() => setDrawerAbierto(false)}
          />
        </div>
      ) : null}

      <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 md:p-6">
        <Outlet />
      </main>
    </div>
  );
}
