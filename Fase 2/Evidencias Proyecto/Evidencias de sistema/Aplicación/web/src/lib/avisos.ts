import type { AvisoProveedor, Proveedor, ProveedorInput } from "../types";
import type { DocumentoPendiente } from "./flota";
import { textoVencimiento } from "./flota";
import { formatearFecha } from "./formato";

export interface Mensaje {
  asunto: string;
  cuerpo: string;
}

/** Los documentos pendientes que corresponden a los camiones de un proveedor. */
export function documentosDeProveedor(pendientes: DocumentoPendiente[], proveedorId: string): DocumentoPendiente[] {
  return pendientes.filter((d) => d.camion.proveedorId === proveedorId);
}

/** Mensaje listo para enviar al transportista, con un renglón por documento. */
export function armarMensaje(
  proveedor: Proveedor,
  documentos: DocumentoPendiente[],
  hoy: Date = new Date(),
): Mensaje {
  const renglones = documentos.map(
    (d) =>
      `• ${d.camion.patente}: ${d.nombre.toLowerCase()}, ${textoVencimiento(d.fecha, hoy).toLowerCase()} (${formatearFecha(d.fecha)})`,
  );
  return {
    asunto: `Documentos de camiones por renovar (${documentos.length})`,
    cuerpo: [
      `Hola ${proveedor.contacto || proveedor.nombre},`,
      "",
      "Te escribimos de vialNex por la documentación de tus camiones:",
      "",
      ...renglones,
      "",
      "Por favor envíanos los documentos renovados. Gracias.",
    ].join("\n"),
  };
}

export function enlaceCorreo(proveedor: Proveedor, mensaje: Mensaje): string | null {
  if (!proveedor.correo.trim()) return null;
  return `mailto:${proveedor.correo.trim()}?subject=${encodeURIComponent(mensaje.asunto)}&body=${encodeURIComponent(mensaje.cuerpo)}`;
}

/**
 * Número en el formato que pide WhatsApp: solo dígitos y con el código de país. Un celular chileno de 9 dígitos
 * recibe el 56; si no hay un número razonable devuelve null.
 */
export function telefonoWhatsApp(telefono: string): string | null {
  const digitos = telefono.replace(/\D/g, "");
  if (digitos.length === 9) return `56${digitos}`;
  if (digitos.length >= 10 && digitos.length <= 15) return digitos;
  return null;
}

export function enlaceWhatsApp(proveedor: Proveedor, mensaje: Mensaje): string | null {
  const numero = telefonoWhatsApp(proveedor.telefono);
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje.cuerpo)}`;
}

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Motivo por el que los datos del proveedor no sirven, o null si están bien. */
export function errorProveedor(input: ProveedorInput): string | null {
  if (!input.nombre.trim()) return "El nombre del proveedor es obligatorio.";
  const correo = input.correo.trim();
  const telefono = input.telefono.trim();
  if (!correo && !telefono) return "Indica al menos un correo o un teléfono para poder avisarle.";
  if (correo && !CORREO_VALIDO.test(correo)) return "El correo no es válido.";
  if (telefono && !telefonoWhatsApp(telefono)) return "El teléfono no es válido.";
  return null;
}

/** El aviso más reciente de cada proveedor. */
export function ultimoAvisoPorProveedor(avisos: AvisoProveedor[]): Map<string, AvisoProveedor> {
  const ultimos = new Map<string, AvisoProveedor>();
  for (const aviso of avisos) {
    const actual = ultimos.get(aviso.proveedorId);
    if (!actual || aviso.fecha > actual.fecha) ultimos.set(aviso.proveedorId, aviso);
  }
  return ultimos;
}
