import {
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

import { BaseDatosService } from '../base-datos/base-datos.service';
import { CODIGOS, conCodigo } from '../comun/codigos-error';
import { CorreoService } from './correo.service';

const RONDAS = 10;

/** Minutos que vive un código antes de vencer. */
const VIGENCIA_MINUTOS = 15;

/** Cuántas veces se puede escribir mal un código antes de anularlo. */
const INTENTOS_MAXIMOS = 5;

/** Cuántos códigos se pueden pedir por correo en una hora. */
const PEDIDOS_POR_HORA = 3;

/**
 * Crear o recuperar la contraseña con un código enviado por correo.
 *
 * ---------------------------------------------------------------------
 * POR QUE UN CODIGO Y NO LA CONTRASEÑA
 * ---------------------------------------------------------------------
 * «Enviar la clave al correo» no se puede hacer: lo que guarda la base
 * es un hash de bcrypt, no la contraseña. El sistema no la sabe. Eso no
 * es una limitación que haya que rodear —es la razón de que robarse la
 * base de datos no entregue las claves de nadie.
 *
 * Lo que se envía es un código de un solo uso para crear una nueva.
 *
 * ---------------------------------------------------------------------
 * POR QUE LA RESPUESTA ES SIEMPRE LA MISMA
 * ---------------------------------------------------------------------
 * `solicitar` responde lo mismo exista o no el correo. Si respondiera
 * «ese correo no está registrado», cualquiera podría averiguar quién
 * tiene cuenta probando direcciones, y eso es media suplantación hecha.
 *
 * Es lo contrario de lo que hace el login móvil, que sí dice «el usuario
 * no existe». La diferencia es quién pregunta: el login móvil lo usa un
 * bodeguero dentro de la red, y le sirve distinguir si se equivocó de
 * correo o de clave. Este endpoint lo puede llamar cualquiera.
 */
@Injectable()
export class RecuperacionService {
  private readonly log = new Logger('Recuperacion');

  constructor(
    private readonly bd: BaseDatosService,
    private readonly correo: CorreoService,
  ) {}

  // ------------------------------------------------------------------
  // Paso 1: pedir el código
  // ------------------------------------------------------------------

  async solicitar(email: string, ip?: string) {
    const respuesta = {
      mensaje:
        'Si el correo está registrado, le enviamos un código para crear su contraseña. ' +
        `El código vence en ${VIGENCIA_MINUTOS} minutos.`,
    };

    const usuario = await this.bd.consultarUna<{
      id: string;
      nombre: string;
      email: string;
      activo: boolean;
      password_hash: string;
    }>(
      `SELECT id, nombre, email, activo, password_hash
         FROM usuarios
        WHERE lower(email) = lower(btrim($1))`,
      [email],
    );

    // Correo desconocido o cuenta desactivada: se responde lo mismo y no
    // se hace nada más. El atacante no distingue este caso del normal.
    if (!usuario || !usuario.activo) {
      this.log.warn(`Código pedido para un correo sin cuenta activa: ${email}`);
      return respuesta;
    }

    // Tope de pedidos por hora. Sin esto, apretar el botón en bucle
    // llena el buzón de la persona y, si el servidor de correo tiene
    // cuota, la agota para todos.
    const recientes = await this.bd.consultarUna<{ n: number }>(
      `SELECT count(*) AS n
         FROM recuperacion_clave
        WHERE usuario_id = $1
          AND creado_en > now() - INTERVAL '1 hour'`,
      [usuario.id],
    );
    if (Number(recientes?.n ?? 0) >= PEDIDOS_POR_HORA) {
      this.log.warn(`Demasiados códigos pedidos para ${email}`);
      return respuesta;
    }

    // Seis dígitos, generados con el generador criptográfico y no con
    // Math.random(): este último es predecible si se conocen algunos
    // valores anteriores, y acá eso equivale a adivinar códigos ajenos.
    const codigo = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

    // Si la persona nunca ha entrado, el correo lo dice de otra forma.
    // Se detecta por la marca que deja `crear()` cuando el administrador
    // crea la cuenta sin contraseña.
    const tipo = usuario.password_hash.startsWith('$sin-clave$')
      ? 'primera'
      : 'recuperacion';

    await this.bd.enTransaccion(async (cliente) => {
      // Los códigos anteriores dejan de servir. Si alguien aprieta tres
      // veces, el que vale es el último: tener tres válidos a la vez
      // triplica las posibilidades de quien esté adivinando.
      //
      // Se ANULAN, no se borran. Borrarlos parece más limpio pero rompe
      // el tope de arriba: la cuenta de pedidos de la última hora mira
      // esta misma tabla, así que borrar la fila borra la evidencia de
      // que el código se pidió y el límite deja de aplicarse. Lo
      // comprobé: así, el cuarto pedido pasaba igual.
      await cliente.query(
        `UPDATE recuperacion_clave SET usado_en = now()
          WHERE usuario_id = $1 AND usado_en IS NULL`,
        [usuario.id],
      );
      await cliente.query(
        `INSERT INTO recuperacion_clave (usuario_id, codigo_hash, tipo, expira_en, ip)
         VALUES ($1, $2, $3, now() + ($4 || ' minutes')::INTERVAL, $5)`,
        [
          usuario.id,
          await bcrypt.hash(codigo, RONDAS),
          tipo,
          String(VIGENCIA_MINUTOS),
          ip ?? null,
        ],
      );
    });

    await this.correo.enviar(
      usuario.email,
      tipo === 'primera'
        ? 'vialNex · Cree su contraseña'
        : 'vialNex · Código para recuperar su contraseña',
      this.textoCorreo(usuario.nombre, codigo, tipo),
      this.htmlCorreo(usuario.nombre, codigo, tipo),
    );

    return respuesta;
  }

  // ------------------------------------------------------------------
  // Paso 2: confirmar el código y dejar la contraseña nueva
  // ------------------------------------------------------------------

  async confirmar(
    email: string,
    codigo: string,
    clave: string,
    confirmarClave?: string,
  ) {
    const errores = this.validarClave(clave, confirmarClave);
    if (errores.length) {
      throw new UnprocessableEntityException(
        conCodigo(422, 'Unprocessable Entity', errores as any, CODIGOS.CLAVE_INVALIDA),
      );
    }

    // El mismo mensaje para todos los fallos: código equivocado,
    // vencido, ya usado o de otra persona. Distinguirlos le diría a
    // quien prueba códigos cuál de las cuatro cosas acertó.
    // Un solo cuerpo para los cinco casos. La app lo reconoce por
    // CODIGO_INVALIDO y destaca «Pedir otro código», que es la salida
    // en todos ellos.
    const generico = () =>
      new UnprocessableEntityException(
        conCodigo(
          422, 'Unprocessable Entity',
          'El código no es válido o ya venció. Pida uno nuevo desde la pantalla de ingreso.',
          CODIGOS.CODIGO_INVALIDO,
        ),
      );

    const usuario = await this.bd.consultarUna<{ id: string; activo: boolean }>(
      'SELECT id, activo FROM usuarios WHERE lower(email) = lower(btrim($1))',
      [email],
    );
    if (!usuario || !usuario.activo) {
      throw generico();
    }

    const fila = await this.bd.consultarUna<{
      id: string;
      codigo_hash: string;
      intentos: number;
    }>(
      `SELECT id, codigo_hash, intentos
         FROM recuperacion_clave
        WHERE usuario_id = $1
          AND usado_en IS NULL
          AND expira_en > now()
          AND intentos < $2
        ORDER BY creado_en DESC
        LIMIT 1`,
      [usuario.id, INTENTOS_MAXIMOS],
    );
    if (!fila) throw generico();

    if (!(await bcrypt.compare(codigo, fila.codigo_hash))) {
      // El intento fallido se cuenta FUERA de cualquier transacción que
      // pudiera revertirse: si el contador se perdiera al fallar, el
      // límite de intentos no existiría.
      await this.bd.consultar(
        'UPDATE recuperacion_clave SET intentos = intentos + 1 WHERE id = $1',
        [fila.id],
      );
      throw generico();
    }

    // La identidad va a la transacción, y acá importa especialmente.
    // El disparador vn_usuario_modificado anota quién cambió al
    // usuario; sin esto, modificado_por queda en NULL, que la pantalla
    // muestra como «cambio hecho fuera de la aplicación». Sería la
    // lectura más engañosa posible: crear la propia contraseña por
    // correo es el camino normal, no una intervención manual en la
    // base, y es lo primero que hace TODO usuario nuevo.
    //
    // El autor es la propia persona: nadie más intervino.
    await this.bd.enTransaccion(async (cliente) => {
      // clave_cambiada_en cierra las sesiones abiertas. Acá es donde
      // más importa: si la persona está recuperando su contraseña
      // porque alguien entró a su cuenta, el token del intruso tiene
      // que dejar de servir en este mismo momento.
      await cliente.query(
        `UPDATE usuarios
            SET password_hash = $2, clave_cambiada_en = now()
          WHERE id = $1`,
        [usuario.id, await bcrypt.hash(clave, RONDAS)],
      );
      await cliente.query(
        'UPDATE recuperacion_clave SET usado_en = now() WHERE id = $1',
        [fila.id],
      );
      // Y se anula cualquier otro código pendiente: la contraseña ya
      // cambió, así que los demás no deberían poder cambiarla otra vez.
      await cliente.query(
        `UPDATE recuperacion_clave SET usado_en = now()
          WHERE usuario_id = $1 AND usado_en IS NULL`,
        [usuario.id],
      );
    }, usuario.id);

    this.log.log(`Contraseña establecida por código para ${email}`);
    return { mensaje: 'Contraseña creada. Ya puede iniciar sesión.' };
  }

  // ------------------------------------------------------------------

  /** Las mismas reglas que usa la administración de usuarios. */
  private validarClave(clave: any, confirmar?: any): string[] {
    const e: string[] = [];
    if (typeof clave !== 'string' || clave.length < 8) {
      e.push('La contraseña debe tener al menos 8 caracteres');
    }
    if (typeof clave === 'string' && clave.length > 72) {
      // bcrypt ignora en silencio lo que pase de 72 bytes: una clave
      // más larga se truncaría sin avisar y la persona creería tener
      // una seguridad que no tiene.
      e.push('La contraseña no puede pasar de 72 caracteres');
    }
    if (typeof clave === 'string' && !/[a-zA-Z]/.test(clave)) {
      e.push('La contraseña debe tener al menos una letra');
    }
    if (typeof clave === 'string' && !/\d/.test(clave)) {
      e.push('La contraseña debe tener al menos un número');
    }
    if (confirmar !== undefined && clave !== confirmar) {
      e.push('Las contraseñas no coinciden');
    }
    return e;
  }

  private textoCorreo(nombre: string, codigo: string, tipo: string) {
    const encabezado =
      tipo === 'primera'
        ? `Hola ${nombre}, le crearon una cuenta en vialNex.`
        : `Hola ${nombre}, pidió recuperar su contraseña de vialNex.`;

    return (
      `${encabezado}\n\n` +
      `Su código es: ${codigo}\n\n` +
      `Escríbalo en la pantalla de ingreso para crear su contraseña.\n` +
      `Vence en ${VIGENCIA_MINUTOS} minutos y sirve una sola vez.\n\n` +
      `Si usted no lo pidió, ignore este correo: su contraseña no cambia ` +
      `mientras nadie use el código.\n\n` +
      `vialNex`
    );
  }

  private htmlCorreo(nombre: string, codigo: string, tipo: string) {
    const encabezado =
      tipo === 'primera'
        ? `Hola ${nombre}, le crearon una cuenta en vialNex.`
        : `Hola ${nombre}, pidió recuperar su contraseña de vialNex.`;

    return `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:480px">
  <p>${encabezado}</p>
  <p>Su código es:</p>
  <p style="font-size:32px;font-weight:700;letter-spacing:6px;
            background:#f4f4f5;padding:16px 24px;border-radius:8px;
            text-align:center;margin:24px 0">${codigo}</p>
  <p>Escríbalo en la pantalla de ingreso para crear su contraseña.
     Vence en ${VIGENCIA_MINUTOS} minutos y sirve una sola vez.</p>
  <p style="color:#71717a;font-size:14px">Si usted no lo pidió, ignore este
     correo: su contraseña no cambia mientras nadie use el código.</p>
  <p style="color:#71717a;font-size:14px">vialNex</p>
</div>`;
  }
}
