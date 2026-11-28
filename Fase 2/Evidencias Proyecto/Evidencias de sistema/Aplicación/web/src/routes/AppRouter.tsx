import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "../components/layout/AppLayout";
import { ConfirmarClave } from "../pages/auth/ConfirmarClave";
import { Login } from "../pages/auth/Login";
import { MiCuenta } from "../pages/auth/MiCuenta";
import { SolicitarClave } from "../pages/auth/SolicitarClave";
import { CreacionUsuario, EdicionUsuario } from "../pages/auth/CreacionUsuario";
import { DetalleUsuario } from "../pages/auth/DetalleUsuario";
import { Roles } from "../pages/auth/Roles";
import { Registro } from "../pages/auth/Registro";
import { NotFound } from "../pages/NotFound";
import { Panel } from "../pages/panel/Panel";
import { Proximamente } from "../pages/Proximamente";
import { DetalleOrden } from "../pages/ordenes/DetalleOrden";
import { ListadoOrdenes } from "../pages/ordenes/ListadoOrdenes";
import { Bodega } from "../pages/bodega/Bodega";
import { Dashboard } from "../pages/dashboard/Dashboard";
import { ListaRutasCerradas } from "../pages/dashboard/ListaRutasCerradas";
import { Flota } from "../pages/flota/Flota";
import { Disponibilidad } from "../pages/disponibilidad/Disponibilidad";
import { Personal } from "../pages/personal/Personal";
import { DetalleCamion } from "../pages/zoom/DetalleCamion";
import { ZoomCamiones } from "../pages/zoom/ZoomCamiones";
import { Monitoreo } from "../pages/monitoreo/Monitoreo";
import { DetalleRuta } from "../pages/rutas/DetalleRuta";
import { Rutas } from "../pages/rutas/Rutas";
import { DetalleVenta } from "../pages/ventas/DetalleVenta";
import { ListadoVentas } from "../pages/ventas/ListadoVentas";
import { NuevaVenta } from "../pages/ventas/NuevaVenta";
import { MODULOS } from "./modulos";
import { ProtectedRoute } from "./ProtectedRoute";

const RUTAS_CONSTRUIDAS = new Set(["usuarios", "roles", "ventas", "ordenes", "bodega", "rutas", "monitoreo", "flota", "dashboard", "dashboard-operativo", "mantenimiento", "personal", "zoom-camiones"]);

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/clave/solicitar" element={<SolicitarClave />} />
        <Route path="/clave/confirmar" element={<ConfirmarClave />} />

        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/panel" element={<Panel />} />
          <Route path="/mi-cuenta" element={<MiCuenta />} />

          <Route
            path="/usuarios"
            element={
              <ProtectedRoute modulo="usuarios">
                <Registro />
              </ProtectedRoute>
            }
          />

          <Route
            path="/usuarios/nuevo"
            element={
              <ProtectedRoute modulo="usuarios">
                <CreacionUsuario />
              </ProtectedRoute>
            }
          />

          <Route
            path="/usuarios/roles"
            element={
              <ProtectedRoute modulo="roles">
                <Roles />
              </ProtectedRoute>
            }
          />

          <Route
            path="/usuarios/:id"
            element={
              <ProtectedRoute modulo="usuarios">
                <DetalleUsuario />
              </ProtectedRoute>
            }
          />

          <Route
            path="/usuarios/:id/editar"
            element={
              <ProtectedRoute modulo="usuarios">
                <EdicionUsuario />
              </ProtectedRoute>
            }
          />

          <Route
            path="/ventas"
            element={
              <ProtectedRoute modulo="ventas">
                <ListadoVentas />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ventas/nueva"
            element={
              <ProtectedRoute modulo="ventas">
                <NuevaVenta />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ventas/:id"
            element={
              <ProtectedRoute modulo="ventas">
                <DetalleVenta />
              </ProtectedRoute>
            }
          />

          <Route
            path="/ordenes"
            element={
              <ProtectedRoute modulo="ordenes">
                <ListadoOrdenes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ordenes/:id"
            element={
              <ProtectedRoute modulo="ordenes">
                <DetalleOrden />
              </ProtectedRoute>
            }
          />

          <Route
            path="/bodega"
            element={
              <ProtectedRoute modulo="bodega">
                <Bodega />
              </ProtectedRoute>
            }
          />

          <Route
            path="/rutas"
            element={
              <ProtectedRoute modulo="rutas">
                <Rutas />
              </ProtectedRoute>
            }
          />
          <Route
            path="/rutas/:id"
            element={
              <ProtectedRoute modulo="rutas">
                <DetalleRuta />
              </ProtectedRoute>
            }
          />

          <Route
            path="/monitoreo"
            element={
              <ProtectedRoute modulo="monitoreo">
                <Monitoreo />
              </ProtectedRoute>
            }
          />

          <Route
            path="/flota"
            element={
              <ProtectedRoute modulo="flota">
                <Flota />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute modulo="dashboard">
                <Dashboard variante="general" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard/rutas-cerradas"
            element={
              <ProtectedRoute modulo="dashboard">
                <ListaRutasCerradas volverA="/dashboard" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard/operativo/rutas-cerradas"
            element={
              <ProtectedRoute modulo="dashboard-operativo">
                <ListaRutasCerradas volverA="/dashboard/operativo" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard/operativo"
            element={
              <ProtectedRoute modulo="dashboard-operativo">
                <Dashboard variante="operativo" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/mantenimiento"
            element={
              <ProtectedRoute modulo="mantenimiento">
                <Disponibilidad />
              </ProtectedRoute>
            }
          />

          <Route
            path="/personal"
            element={
              <ProtectedRoute modulo="personal">
                <Personal />
              </ProtectedRoute>
            }
          />

          <Route
            path="/zoom-camiones"
            element={
              <ProtectedRoute modulo="zoom-camiones">
                <ZoomCamiones />
              </ProtectedRoute>
            }
          />
          <Route
            path="/zoom-camiones/:id"
            element={
              <ProtectedRoute modulo="zoom-camiones">
                <DetalleCamion />
              </ProtectedRoute>
            }
          />

          {MODULOS.filter((modulo) => !RUTAS_CONSTRUIDAS.has(modulo.id)).map((modulo) => (
            <Route
              key={modulo.id}
              path={modulo.path}
              element={
                <ProtectedRoute modulo={modulo.id}>
                  <Proximamente nombre={modulo.nombre} />
                </ProtectedRoute>
              }
            />
          ))}

          <Route index element={<Navigate to="/panel" replace />} />
        </Route>

        <Route path="/" element={<Navigate to="/panel" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
