import { Controller, Get } from '@nestjs/common';

import { BaseDatosService } from '../base-datos/base-datos.service';

/**
 * Comprobación de estado. Sin token a propósito: la usa systemd, el
 * túnel y cualquier monitoreo para saber si la API está viva, y no
 * revela nada que sirva a quien no deba estar mirando.
 */
@Controller('salud')
export class SaludController {
  private readonly arranque = Date.now();

  constructor(private readonly bd: BaseDatosService) {}

  @Get()
  async estado() {
    let base = 'caida';
    let demora: number = null;
    try {
      const t0 = Date.now();
      await this.bd.consultar('SELECT 1');
      demora = Date.now() - t0;
      base = 'ok';
    } catch {
      base = 'caida';
    }

    return {
      estado: base === 'ok' ? 'ok' : 'degradado',
      baseDatos: base,
      demoraBaseMs: demora,
      enLineaSegundos: Math.floor((Date.now() - this.arranque) / 1000),
      version: process.env.npm_package_version ?? '0.1.0',
      fecha: new Date().toISOString(),
    };
  }
}
