import type { ErrorApi } from "../api/cliente";

/** Lo que la web sabe de la venta que falló, para completar el mensaje si la API no manda el dato. */
export interface ContextoError {
  comuna?: string;
  /** Zona de la comuna según el catálogo, si se conoce. */
  zona?: string;
  productos?: string[];
  /** Texto para `SIN_PERMISO` en esta pantalla; el código lo usan varias (ventas, rutas). */
  sinPermiso?: string;
}

type Detalle = Record<string, unknown>;

/** Contexto de las pantallas de rutas: así se lee `SIN_PERMISO` allí. */
export const SIN_PERMISO_RUTAS: ContextoError = { sinPermiso: "No tienes permiso para planificar rutas." };

function dato(detalle: Detalle, ...nombres: string[]): string | null {
  for (const nombre of nombres) {
    const valor = detalle[nombre];
    if (typeof valor === "string" && valor.trim()) return valor.trim();
    if (typeof valor === "number") return String(valor);
  }
  return null;
}

/**
 * `SIN_TARIFA` lo resuelve quien administra las tarifas; todo lo demás se resuelve corrigiendo la venta.
 * Por eso se separan: reenviar la misma venta sin cambiar la configuración vuelve a fallar.
 */
export function esErrorDeConfiguracion(codigo: string | null): boolean {
  return codigo === "SIN_TARIFA";
}

/**
 * Mensaje útil para un error de la API (ventas, órdenes, bodega), según su `codigo` y no según la redacción. Los datos del mensaje se toman del cuerpo
 * del error si vienen y, si no, de la venta enviada. Un código desconocido muestra el motivo que manda la API.
 */
export function mensajeErrorApi(
  codigo: string | null,
  motivo: string,
  detalle: Detalle = {},
  contexto: ContextoError = {},
): string {
  switch (codigo) {
    case "COMUNA_NO_EXISTE": {
      const comuna = dato(detalle, "comuna") ?? contexto.comuna;
      return comuna
        ? `La comuna ${comuna} no existe. Revisa cómo está escrita.`
        : "La comuna no existe. Revisa cómo está escrita.";
    }
    case "SIN_TRAMO": {
      const producto =
        dato(detalle, "producto", "descripcion") ?? (contexto.productos?.length === 1 ? contexto.productos[0] : null);
      return producto
        ? `El producto ${producto} supera las medidas máximas.`
        : `Un producto supera las medidas máximas. ${motivo}`.trim();
    }
    case "SIN_TARIFA": {
      const zona = dato(detalle, "zona") ?? contexto.zona;
      const tramo = dato(detalle, "tramo");
      return zona && tramo
        ? `No hay tarifa configurada para ${zona} + ${tramo}.`
        : `No hay tarifa configurada para esta zona y tramo. ${motivo}`.trim();
    }
    case "VENTA_SIN_PRODUCTOS":
      return "La venta no trae productos.";
    case "VENTA_YA_TIENE_ORDEN":
      return "Esta venta ya tiene su orden.";
    case "CODIGO_REPETIDO":
      return "Ese código de barras ya existe.";
    case "VENTA_NO_EXISTE":
      return "Esa venta no existe.";
    case "CLIENTE_NO_EXISTE":
      return "Falta el RUT del cliente.";

    // Órdenes y bodega
    case "ORDEN_NO_EXISTE":
      return "Esa orden no existe.";
    case "ORDEN_YA_CANCELADA":
      return "Esta orden ya estaba cancelada.";
    case "ES_REPOSICION":
      return "Una reposición no se puede cancelar.";
    case "ORDEN_NO_CANCELABLE":
      return "Solo se cancela una orden en bodega y sin ruta.";
    case "TIENE_CARGA":
      return "Tiene bultos escaneados. Corrígelos con «Corregir» antes de cancelar.";
    case "FALTA_MOTIVO":
      return "Escribe el motivo de la cancelación.";
    case "ORDEN_CERRADA":
      return "La orden ya salió de bodega y no admite más cambios.";
    case "CODIGO_INVALIDO":
      return "El código de barras no es válido.";
    case "CODIGO_DESCONOCIDO":
      return "Ese código de barras no está en ninguna orden.";
    case "POSICION_DE_OTRA_ORDEN":
      return "Esa posición no pertenece a esta orden.";
    case "POSICION_YA_MARCADA":
      return "Esa posición ya tiene una incidencia y no se puede cambiar desde aquí.";
    case "ORDEN_SIN_VEHICULO":
      return "Elige el camión antes de empezar a cargar.";
    case "FALTA_VEHICULO":
      return "Falta elegir el camión.";
    case "VEHICULO_NO_EXISTE":
      return "Ese camión ya no existe. Recarga la lista de camiones.";
    case "VEHICULO_NO_OPERATIVO":
      return "Ese camión no está operativo. Elige otro.";
    case "FALTA_EVIDENCIA":
      return "Para marcar un bulto como dañado hace falta el enlace a la foto.";
    case "NINGUNA_CARGADA":
      return "No se cargó ninguna posición: no hay carga que cerrar.";
    case "SIN_POSICIONES":
      return "La orden no tiene posiciones.";
    case "ORDEN_SIN_ASIGNAR":
      return "La orden no está asignada a nadie. Pide que te la asignen antes de cargarla.";
    case "USUARIO_NO_EXISTE":
      return "Esa persona no existe, está inactiva o no tiene acceso a la app móvil.";
    // Rutas
    case "ORDEN_YA_EN_RUTA":
      return "Esa orden ya está en otra ruta.";
    case "SIN_RUTA":
      return "Esa ruta no existe.";
    case "PARADAS_PENDIENTES":
      return "Quedan paradas sin resultado: la ruta no se puede cerrar todavía.";
    case "SIN_PERMISO":
      return contexto.sinPermiso ?? motivo;
    case "RUTA_NO_INICIADA":
      return motivo;

    // En estos el texto de la API trae el dato concreto (qué orden, quién, cuánto falta): se muestra tal cual.
    case "CODIGO_OTRA_ORDEN":
    case "POSICION_YA_CARGADA":
    case "POSICIONES_PENDIENTES":
    case "ORDEN_DE_OTRO":
    case "SUPERA_PESO":
    case "SUPERA_VOLUMEN":
    case "NO_CABE_EN_VEHICULO":
      return motivo;
    default:
      return motivo;
  }
}

/** Para un error lanzado por una llamada: un 403 muestra lo que dice la API, sin reglas de permisos propias. */
export function mensajeDeError(error: unknown, contexto: ContextoError = {}, porDefecto = "No se pudo completar la operación."): string {
  // Sin `instanceof` para que esta función no cargue el cliente HTTP (y sus variables de entorno) en las pruebas.
  if (error instanceof Error && "estado" in error && "codigo" in error) {
    const e = error as ErrorApi;
    if (e.estado === 403) return e.message;
    // Las rutas mandan `SIN_RUTA` también como comodín (422) de cualquier rechazo de la base; ahí el motivo es el texto.
    if (e.estado === 422 && e.codigo === "SIN_RUTA") return e.message;
    const detalle = typeof e.cuerpo === "object" && e.cuerpo !== null ? (e.cuerpo as Detalle) : {};
    return mensajeErrorApi(e.codigo, e.message, detalle, contexto);
  }
  return error instanceof Error ? error.message : porDefecto;
}
