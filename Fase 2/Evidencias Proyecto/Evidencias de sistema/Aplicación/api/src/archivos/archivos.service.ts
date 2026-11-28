import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import { createReadStream } from 'fs';
import * as path from 'path';

/**
 * Tipos aceptados y su extensión.
 *
 * La extensión sale de ACÁ, nunca del nombre que mandó el cliente. Un
 * archivo llamado `foto.jpg.php` guardado con su nombre original queda
 * ejecutable si algún día alguien pone un intérprete delante de esa
 * carpeta. Mapear el tipo declarado a una extensión conocida cierra esa
 * puerta de entrada.
 */
const TIPOS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'application/pdf': '.pdf',
};

/**
 * Lo que tiene que decir el contenido según el tipo declarado.
 *
 * El `mimetype` lo manda el cliente y se puede falsear: un HTML subido
 * como `image/png` se serviría después con ese tipo. Se miran los
 * primeros bytes del archivo, que es lo que el cliente no puede elegir
 * sin que el archivo deje de ser lo que dice ser.
 */
const FIRMAS: Record<string, (b: Buffer) => boolean> = {
  'image/jpeg': (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) =>
    b.length >= 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/webp': (b) =>
    b.length >= 12 &&
    b.toString('latin1', 0, 4) === 'RIFF' &&
    b.toString('latin1', 8, 12) === 'WEBP',
  'image/heic': (b) => b.length >= 8 && b.toString('latin1', 4, 8) === 'ftyp',
  'application/pdf': (b) => b.length >= 5 && b.toString('latin1', 0, 5) === '%PDF-',
};

/** 8 MB. Una foto de teléfono ronda los 3; el doble deja margen. */
export const TAMANO_MAXIMO = 8 * 1024 * 1024;

@Injectable()
export class ArchivosService {
  private readonly log = new Logger('Archivos');
  private readonly carpeta: string;

  constructor(private readonly config: ConfigService) {
    this.carpeta = path.resolve(
      this.config.get<string>('RUTA_SUBIDAS') ?? './subidas',
    );
    void this.prepararCarpeta();
  }

  private async prepararCarpeta() {
    try {
      await fs.mkdir(this.carpeta, { recursive: true });
      this.log.log(`Carpeta de subidas: ${this.carpeta}`);
    } catch (e: any) {
      // El servicio systemd declara ReadWritePaths sobre esta carpeta:
      // si no existe o no se puede escribir, las fotos de las
      // incidencias se van a perder una por una, en silencio, en vez de
      // fallar acá donde se nota.
      this.log.error(
        `No se puede escribir en ${this.carpeta}: ${e.message}. ` +
          'Las subidas de evidencia van a fallar.',
      );
    }
  }

  /**
   * Guarda una imagen o un PDF y devuelve la URL con que referenciarlo.
   *
   * El nombre es aleatorio, no el que mandó el cliente. Además de lo de
   * la extensión, dos personas que suben "IMG_0001.jpg" el mismo día no
   * se pisan, y el nombre no revela nada del contenido.
   */
  async guardar(archivo: {
    buffer: Buffer;
    mimetype: string;
    size: number;
  }) {
    const extension = TIPOS[archivo.mimetype];
    if (!extension) {
      throw new UnprocessableEntityException(
        `Tipo de archivo no admitido (${archivo.mimetype}). ` +
          `Se aceptan: ${Object.keys(TIPOS).join(', ')}`,
      );
    }
    if (!archivo.size) {
      throw new UnprocessableEntityException('El archivo llegó vacío');
    }
    if (!FIRMAS[archivo.mimetype](archivo.buffer)) {
      throw new UnprocessableEntityException(
        archivo.mimetype === 'application/pdf'
          ? 'El archivo no es un PDF válido: su contenido no empieza como un PDF.'
          : `El contenido del archivo no corresponde a una imagen ${archivo.mimetype}.`,
      );
    }

    // Por año y mes: una carpeta con decenas de miles de archivos se
    // vuelve lenta de listar y de respaldar.
    const hoy = new Date();
    const subcarpeta = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
    const nombre = crypto.randomBytes(16).toString('hex') + extension;
    const relativa = `${subcarpeta}/${nombre}`;

    const destino = path.join(this.carpeta, subcarpeta);
    await fs.mkdir(destino, { recursive: true });
    await fs.writeFile(path.join(destino, nombre), archivo.buffer);

    this.log.log(`Guardado ${relativa} (${Math.round(archivo.size / 1024)} KB)`);

    return {
      url: `/api/v2/archivos/${relativa}`,
      nombre: relativa,
      bytes: archivo.size,
    };
  }

  /**
   * Devuelve la ruta en disco de un archivo guardado.
   *
   * La comprobación del final no es decorativa: sin ella, un nombre con
   * `../../` saca la lectura de la carpeta de subidas y deja leer
   * cualquier archivo del servidor, el `.env` incluido. Se resuelve la
   * ruta y se verifica que siga estando adentro.
   */
  async rutaDe(nombre: string) {
    const completa = path.resolve(this.carpeta, nombre);
    if (completa !== this.carpeta && !completa.startsWith(this.carpeta + path.sep)) {
      throw new NotFoundException('Archivo no encontrado');
    }
    try {
      await fs.access(completa);
    } catch {
      throw new NotFoundException('Archivo no encontrado');
    }
    return completa;
  }

  flujo(ruta: string) {
    return createReadStream(ruta);
  }

  tipoDe(ruta: string) {
    const ext = path.extname(ruta).toLowerCase();
    const entrada = Object.entries(TIPOS).find(([, e]) => e === ext);
    return entrada ? entrada[0] : 'application/octet-stream';
  }
}
