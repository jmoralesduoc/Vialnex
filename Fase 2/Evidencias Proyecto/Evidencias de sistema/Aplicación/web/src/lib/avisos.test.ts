import { describe, expect, it } from "vitest";
import { AVISOS_INICIALES, PROVEEDORES_INICIALES } from "../data/proveedores";
import {
  armarMensaje,
  documentosDeProveedor,
  enlaceCorreo,
  enlaceWhatsApp,
  errorProveedor,
  telefonoWhatsApp,
  ultimoAvisoPorProveedor,
} from "./avisos";
import { documentosPendientes } from "./flota";
import { CAMIONES_DE_PRUEBA } from "./flota.fixture";

const hoy = new Date(2026, 9, 18); // 18-10-2026
const pendientes = documentosPendientes(CAMIONES_DE_PRUEBA, hoy);
const [andes, sur, cordillera] = PROVEEDORES_INICIALES;

describe("avisos", () => {
  it("separa los documentos pendientes por proveedor", () => {
    expect(documentosDeProveedor(pendientes, andes!.id).map((d) => d.camion.patente)).toEqual(["DKRT-88"]);
    expect(documentosDeProveedor(pendientes, sur!.id).map((d) => d.camion.patente)).toEqual(["GHLM-09", "FVWX-77"]);
    expect(documentosDeProveedor(pendientes, cordillera!.id).map((d) => d.camion.patente)).toEqual(["HNQP-63", "JLMN-31"]);
  });

  it("arma el mensaje con un renglón por documento", () => {
    const mensaje = armarMensaje(sur!, documentosDeProveedor(pendientes, sur!.id), hoy);
    expect(mensaje.asunto).toBe("Documentos de camiones por renovar (2)");
    expect(mensaje.cuerpo).toContain("Hola Héctor Salinas,");
    expect(mensaje.cuerpo).toContain("• GHLM-09: permiso de circulación, vence en 12 días (30-10-2026)");
    expect(mensaje.cuerpo).toContain("• FVWX-77: revisión técnica, venció hace 16 días (02-10-2026)");
    expect(mensaje.cuerpo.split("\n").length).toBeGreaterThan(5);
  });

  it("saluda por el nombre del proveedor si no hay persona de contacto", () => {
    const sinContacto = { ...andes!, contacto: "" };
    expect(armarMensaje(sinContacto, [], hoy).cuerpo).toContain(`Hola ${andes!.nombre},`);
  });

  it("normaliza el teléfono para WhatsApp", () => {
    expect(telefonoWhatsApp("+56 9 5555 0202")).toBe("56955550202");
    expect(telefonoWhatsApp("9 5555 0202")).toBe("56955550202");
    expect(telefonoWhatsApp("56955550202")).toBe("56955550202");
    expect(telefonoWhatsApp("123")).toBeNull();
    expect(telefonoWhatsApp("")).toBeNull();
  });

  it("construye los enlaces de correo y WhatsApp con el mensaje codificado", () => {
    const mensaje = armarMensaje(sur!, documentosDeProveedor(pendientes, sur!.id), hoy);
    const correo = enlaceCorreo(sur!, mensaje)!;
    expect(correo.startsWith("mailto:hector.salinas@example.com?subject=")).toBe(true);
    expect(correo).toContain(encodeURIComponent("GHLM-09"));
    expect(enlaceWhatsApp(sur!, mensaje)!.startsWith("https://wa.me/56955550202?text=")).toBe(true);
    expect(enlaceCorreo({ ...sur!, correo: "" }, mensaje)).toBeNull();
    expect(enlaceWhatsApp({ ...sur!, telefono: "" }, mensaje)).toBeNull();
  });

  it("valida los datos del proveedor", () => {
    const ok = { nombre: "Nuevo", contacto: "", correo: "a@b.cl", telefono: "" };
    expect(errorProveedor(ok)).toBeNull();
    expect(errorProveedor({ ...ok, nombre: " " })).toContain("nombre");
    expect(errorProveedor({ ...ok, correo: "", telefono: "" })).toContain("al menos");
    expect(errorProveedor({ ...ok, correo: "sin-arroba" })).toContain("correo");
    expect(errorProveedor({ ...ok, correo: "", telefono: "12" })).toContain("teléfono");
  });

  it("se queda con el aviso más reciente de cada proveedor", () => {
    const reciente = { ...AVISOS_INICIALES[0]!, id: "avi-02", fecha: "2026-10-17T09:00:00", medio: "whatsapp" as const };
    const ultimos = ultimoAvisoPorProveedor([...AVISOS_INICIALES, reciente]);
    expect(ultimos.get("prov-03")?.id).toBe("avi-02");
    expect(ultimos.has("prov-01")).toBe(false);
  });
});
