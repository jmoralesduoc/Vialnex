import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

/**
 * Envío de correo.
 *
 * Tiene dos modos, y el modo lo decide si hay o no configuración SMTP:
 *
 *   smtp     envía de verdad
 *   consola  escribe el correo en el log del servidor
 *
 * El modo consola existe para que el flujo completo —pedir código,
 * escribirlo, cambiar la clave— se pueda probar sin tener un servidor
 * de correo todavía. El código aparece con `journalctl -u vialnex-api -f`.
 *
 * NO devuelve el código en la respuesta HTTP, ni siquiera en ese modo.
 * Un endpoint que te entrega el código del usuario que tú nombres no es
 * recuperación de contraseña, es una puerta trasera, y esas cosas se
 * quedan puestas cuando el proyecto sale a producción.
 */
@Injectable()
export class CorreoService {
  private readonly log = new Logger('Correo');
  private transporte: nodemailer.Transporter | null = null;
  private readonly desde: string;
  readonly activo: boolean;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('SMTP_HOST');
    const usuario = this.config.get<string>('SMTP_USER');
    const clave = this.config.get<string>('SMTP_PASS');

    this.desde =
      this.config.get<string>('SMTP_DESDE') ?? usuario ?? 'vialnex@localhost';
    this.activo = !!(host && usuario && clave);

    if (this.activo) {
      const puerto = Number(this.config.get<string>('SMTP_PORT') ?? 587);
      this.transporte = nodemailer.createTransport({
        host,
        port: puerto,
        // 465 va cifrado desde el primer byte; 587 empieza en claro y
        // sube a TLS con STARTTLS. Poner secure:true en el 587 deja la
        // conexión colgada sin error, que es de las fallas más difíciles
        // de diagnosticar.
        secure: puerto === 465,
        auth: { user: usuario, pass: clave },

        // Un servidor de correo propio normalmente tiene certificado
        // firmado por uno mismo, y nodemailer lo rechaza con
        //   self signed certificate in certificate chain
        // Poner SMTP_CERTIFICADO_PROPIO=true lo acepta igual.
        //
        // Solo es razonable cuando el servidor de correo es el mismo
        // equipo o está en la misma red: ahí no hay nadie en el medio
        // que pueda suplantarlo. Contra un servidor en internet esto
        // deja la conexión expuesta y no hay que usarlo.
        tls:
          this.config.get<string>('SMTP_CERTIFICADO_PROPIO') === 'true'
            ? { rejectUnauthorized: false }
            : undefined,
      });
      this.log.log(`SMTP configurado: ${host}:${puerto} como ${usuario}`);

      // Comprobación al arrancar: avisa del problema ahora, en el log,
      // y no la primera vez que alguien olvide su contraseña.
      this.transporte.verify().then(
        () => this.log.log('Conexión con el servidor de correo verificada'),
        (e: any) =>
          this.log.error(
            `No se pudo conectar al servidor de correo: ${e.message}. ` +
              'Los códigos no se van a enviar. Revise SMTP_HOST, SMTP_PORT, ' +
              'las credenciales y, si el certificado es propio, ' +
              'SMTP_CERTIFICADO_PROPIO=true.',
          ),
      );
    } else {
      this.log.warn(
        'Sin configuración SMTP: los correos se escriben en este log. ' +
          'Complete SMTP_HOST, SMTP_USER y SMTP_PASS en el .env para enviarlos.',
      );
    }
  }

  async enviar(para: string, asunto: string, texto: string, html?: string) {
    if (!this.transporte) {
      this.log.warn(
        `\n--- CORREO NO ENVIADO (modo consola) ---\n` +
          `Para:   ${para}\n` +
          `Asunto: ${asunto}\n\n${texto}\n` +
          `----------------------------------------`,
      );
      return;
    }

    try {
      await this.transporte.sendMail({
        from: this.desde,
        to: para,
        subject: asunto,
        text: texto,
        html,
      });
      this.log.log(`Correo enviado a ${para}: ${asunto}`);
    } catch (e: any) {
      // El error se registra pero NO se propaga: si el servidor de
      // correo está caído, la respuesta al usuario tiene que ser la
      // misma de siempre. Un error distinto cuando el correo existe le
      // confirma a cualquiera qué direcciones están registradas.
      this.log.error(`No se pudo enviar el correo a ${para}: ${e.message}`);
    }
  }
}
