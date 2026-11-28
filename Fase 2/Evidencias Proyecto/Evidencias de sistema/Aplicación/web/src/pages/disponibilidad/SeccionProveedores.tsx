import { useMemo, useState, type FormEvent } from "react";
import { Button, Input, Modal, StatusChip, Table } from "../../components/ui";
import type { ColumnaTabla } from "../../components/ui/Table";
import {
  armarMensaje,
  documentosDeProveedor,
  enlaceCorreo,
  enlaceWhatsApp,
  ultimoAvisoPorProveedor,
} from "../../lib/avisos";
import type { DocumentoPendiente } from "../../lib/flota";
import { formatearFechaHora } from "../../lib/formato";
import { actualizarProveedor, crearProveedor, registrarAviso } from "../../services/proveedores.service";
import {
  ETIQUETA_MEDIO_AVISO,
  type AvisoProveedor,
  type Camion,
  type MedioAviso,
  type Proveedor,
} from "../../types";

interface SeccionProveedoresProps {
  proveedores: Proveedor[];
  camiones: Camion[];
  avisos: AvisoProveedor[];
  pendientes: DocumentoPendiente[];
  /** Recarga los datos de la página después de guardar algo. */
  onCambio: () => Promise<void>;
}

const FORMULARIO_VACIO = { nombre: "", contacto: "", correo: "", telefono: "" };

const CLASE_ENLACE =
  "inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";

export function SeccionProveedores({ proveedores, camiones, avisos, pendientes, onCambio }: SeccionProveedoresProps) {
  const [editando, setEditando] = useState<Proveedor | "nuevo" | null>(null);
  const [form, setForm] = useState(FORMULARIO_VACIO);
  const [errorForm, setErrorForm] = useState("");
  const [guardando, setGuardando] = useState(false);

  const [avisando, setAvisando] = useState<Proveedor | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [errorAviso, setErrorAviso] = useState("");

  const ultimos = useMemo(() => ultimoAvisoPorProveedor(avisos), [avisos]);

  const mensaje = useMemo(() => {
    if (!avisando) return null;
    return armarMensaje(avisando, documentosDeProveedor(pendientes, avisando.id));
  }, [avisando, pendientes]);
  const totalDocumentosAviso = avisando ? documentosDeProveedor(pendientes, avisando.id).length : 0;
  const hrefCorreo = avisando && mensaje ? enlaceCorreo(avisando, mensaje) : null;
  const hrefWhatsApp = avisando && mensaje ? enlaceWhatsApp(avisando, mensaje) : null;

  function abrirFormulario(proveedor: Proveedor | "nuevo") {
    setEditando(proveedor);
    setForm(proveedor === "nuevo" ? FORMULARIO_VACIO : { ...proveedor });
    setErrorForm("");
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!editando) return;
    setErrorForm("");
    setGuardando(true);
    try {
      if (editando === "nuevo") await crearProveedor(form);
      else await actualizarProveedor(editando.id, form);
      setEditando(null);
      await onCambio();
    } catch (err) {
      setErrorForm(err instanceof Error ? err.message : "No se pudo guardar el proveedor.");
    } finally {
      setGuardando(false);
    }
  }

  function abrirAviso(proveedor: Proveedor) {
    setAvisando(proveedor);
    setCopiado(false);
    setErrorAviso("");
  }

  /** Se registra al abrir el aviso: la web no puede confirmar que el mensaje se haya enviado. */
  async function anotarAviso(medio: MedioAviso) {
    if (!avisando) return;
    try {
      await registrarAviso(avisando.id, medio, totalDocumentosAviso);
      await onCambio();
    } catch (err) {
      setErrorAviso(err instanceof Error ? err.message : "No se pudo registrar el aviso.");
    }
  }

  async function copiar() {
    if (!mensaje) return;
    try {
      await navigator.clipboard.writeText(`${mensaje.asunto}\n\n${mensaje.cuerpo}`);
      setCopiado(true);
    } catch {
      setErrorAviso("No se pudo copiar. Selecciona el texto del mensaje y cópialo a mano.");
    }
  }

  const columnas: ColumnaTabla<Proveedor>[] = [
    { encabezado: "Proveedor", render: (p) => <span className="font-medium">{p.nombre}</span> },
    {
      encabezado: "Contacto",
      render: (p) => (
        <div className="flex flex-col text-xs">
          {p.contacto ? <span className="text-sm text-ink">{p.contacto}</span> : null}
          {p.correo ? <span className="text-text-secondary">{p.correo}</span> : null}
          {p.telefono ? <span className="text-text-secondary">{p.telefono}</span> : null}
        </div>
      ),
    },
    {
      encabezado: "Camiones",
      className: "whitespace-nowrap",
      render: (p) => camiones.filter((c) => c.proveedorId === p.id).length,
    },
    {
      encabezado: "Documentos",
      render: (p) => {
        const n = documentosDeProveedor(pendientes, p.id).length;
        return n === 0 ? (
          <StatusChip texto="Al día" tono="exito" />
        ) : (
          <StatusChip texto={`${n} por renovar`} tono="advertencia" />
        );
      },
    },
    {
      encabezado: "Último aviso",
      render: (p) => {
        const aviso = ultimos.get(p.id);
        return aviso ? (
          <span className="text-xs">
            {formatearFechaHora(aviso.fecha)}
            <span className="block text-text-secondary">por {ETIQUETA_MEDIO_AVISO[aviso.medio]}</span>
          </span>
        ) : (
          <span className="text-text-secondary">Sin avisos</span>
        );
      },
    },
    {
      encabezado: "Acciones",
      className: "whitespace-nowrap",
      render: (p) => {
        const hayPendientes = documentosDeProveedor(pendientes, p.id).length > 0;
        return (
          <div className="flex gap-2">
            <Button disabled={!hayPendientes} onClick={() => abrirAviso(p)} title={hayPendientes ? undefined : "No tiene documentos por renovar"}>
              Avisar
            </Button>
            <Button variante="secundario" onClick={() => abrirFormulario(p)}>
              Editar
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">Proveedores y avisos</h2>
        <Button variante="secundario" onClick={() => abrirFormulario("nuevo")}>
          Nuevo proveedor
        </Button>
      </div>
      <p className="text-sm text-text-secondary">
        «Avisar» arma un mensaje con los documentos pendientes de sus camiones y abre tu correo o WhatsApp para que
        lo envíes tú. La web deja constancia de cuándo lo abriste, pero no puede confirmar que se haya enviado.
      </p>
      <Table
        columnas={columnas}
        filas={proveedores}
        obtenerLlave={(p) => p.id}
        vacioMensaje="No hay proveedores registrados."
      />

      <Modal
        abierto={editando !== null}
        titulo={editando === "nuevo" ? "Nuevo proveedor" : "Editar proveedor"}
        onCerrar={() => setEditando(null)}
      >
        <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
          <Input label="Nombre" requerido value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
          <Input
            label="Persona de contacto"
            value={form.contacto}
            onChange={(e) => setForm({ ...form, contacto: e.target.value })}
          />
          <Input
            label="Correo"
            type="email"
            value={form.correo}
            onChange={(e) => setForm({ ...form, correo: e.target.value })}
          />
          <Input
            label="Teléfono / WhatsApp"
            value={form.telefono}
            onChange={(e) => setForm({ ...form, telefono: e.target.value })}
            placeholder="+56 9 1234 5678"
          />
          <p className="text-xs text-text-secondary">Indica al menos un correo o un teléfono para poder avisarle.</p>
          {errorForm ? <p className="text-sm text-red-600 dark:text-red-400">{errorForm}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variante="secundario" onClick={() => setEditando(null)}>
              Cancelar
            </Button>
            <Button type="submit" cargando={guardando}>
              Guardar
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        abierto={avisando !== null}
        titulo={avisando ? `Avisar a ${avisando.nombre}` : ""}
        onCerrar={() => setAvisando(null)}
      >
        {avisando && mensaje ? (
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-xs text-text-secondary">Asunto</p>
              <p className="text-sm font-medium text-ink">{mensaje.asunto}</p>
            </div>
            <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-bg p-3 font-sans text-sm text-ink">
              {mensaje.cuerpo}
            </pre>
            {errorAviso ? <p className="text-sm text-red-600 dark:text-red-400">{errorAviso}</p> : null}
            <div className="flex flex-wrap justify-end gap-2">
              {hrefCorreo ? (
                <a
                  href={hrefCorreo}
                  onClick={() => anotarAviso("correo")}
                  className={`${CLASE_ENLACE} bg-primary text-white hover:bg-primary/90 focus-visible:outline-primary`}
                >
                  Abrir correo
                </a>
              ) : (
                <Button disabled title="El proveedor no tiene correo">
                  Abrir correo
                </Button>
              )}
              {hrefWhatsApp ? (
                <a
                  href={hrefWhatsApp}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => anotarAviso("whatsapp")}
                  className={`${CLASE_ENLACE} bg-accent text-white hover:bg-accent/90 focus-visible:outline-accent`}
                >
                  Abrir WhatsApp
                </a>
              ) : (
                <Button variante="acento" disabled title="El proveedor no tiene un teléfono válido">
                  Abrir WhatsApp
                </Button>
              )}
              <Button variante="secundario" onClick={copiar}>
                {copiado ? "Copiado" : "Copiar mensaje"}
              </Button>
            </div>
            {!hrefCorreo || !hrefWhatsApp ? (
              <p className="text-xs text-text-secondary">
                Faltan datos de contacto: edita al proveedor para agregar su {!hrefCorreo ? "correo" : "teléfono"}.
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
