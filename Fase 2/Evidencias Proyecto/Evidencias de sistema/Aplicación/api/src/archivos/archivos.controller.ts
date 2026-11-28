import {
  Controller, Get, Param, Post, Res, UploadedFile,
  UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth, ApiBody, ApiConsumes, ApiHeader,
  ApiOperation, ApiResponse, ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';

import { Jwt2Guard } from '../auth2/jwt2.guard';
import { ApiKeyGuard } from '../clientes/api-key.guard';
import { ArchivosService, TAMANO_MAXIMO } from './archivos.service';

@ApiTags('Archivos')
@Controller('v2/archivos')
export class ArchivosController {
  constructor(private readonly archivos: ArchivosService) {}

  @ApiOperation({
    summary: 'Subir una fotografía o un PDF',
    description:
      'Devuelve la URL con que referenciarlo. Es lo que se manda como ' +
      '`evidencia_url` al registrar una incidencia de bodega, o como ' +
      '`archivo_url` al registrar un documento de un vehículo.\n\n' +
      'Máximo 8 MB. Se aceptan JPEG, PNG, WebP, HEIC y PDF. Se revisa ' +
      'el contenido, no solo el tipo declarado: un archivo que dice ser ' +
      'PDF y no empieza como PDF se rechaza.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { archivo: { type: 'string', format: 'binary' } },
    },
  })
  @ApiResponse({
    status: 201,
    description: '{ url, nombre, bytes }',
  })
  @ApiResponse({
    status: 422,
    description: 'Tipo no admitido, archivo vacío o contenido que no corresponde al tipo',
  })
  @ApiResponse({ status: 413, description: 'Pasa de 8 MB' })
  @ApiBearerAuth()
  @ApiHeader({ name: 'X-API-Key', required: true })
  @UseGuards(ApiKeyGuard, Jwt2Guard)
  @UseInterceptors(
    FileInterceptor('archivo', { limits: { fileSize: TAMANO_MAXIMO } }),
  )
  @Post()
  subir(@UploadedFile() archivo: any) {
    return this.archivos.guardar(archivo);
  }

  /**
   * Entrega el archivo.
   *
   * NO exige token, a diferencia de todo lo demás. Una etiqueta <img>
   * de la página web no manda cabeceras, así que pedir token obligaría
   * a descargar cada foto por JavaScript y volverla a inyectar — mucha
   * complejidad para proteger la foto de una caja rota.
   *
   * Lo que la protege es que el nombre son 16 bytes aleatorios: la URL
   * no se adivina. Quien la tiene, puede verla; quien no, no puede
   * llegar a ella probando. Es el mismo criterio de un enlace para
   * compartir.
   */
  @ApiOperation({
    summary: 'Ver un archivo subido',
    description:
      'Sin token: el nombre aleatorio es lo que lo protege. Pensado ' +
      'para usarse directo en una etiqueta <img> o en un enlace. Los ' +
      'PDF se entregan para verse en el navegador (inline).',
  })
  @ApiResponse({ status: 404, description: 'No existe' })
  @Get(':carpeta/:nombre')
  async ver(
    @Param('carpeta') carpeta: string,
    @Param('nombre') nombre: string,
    @Res() res: Response,
  ) {
    // Que el navegador respete el tipo y no adivine otro mirando el
    // contenido: es lo que impide que un archivo se interprete como HTML.
    // Va antes de buscar el archivo para que también lo lleve el 404.
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const ruta = await this.archivos.rutaDe(`${carpeta}/${nombre}`);
    const tipo = this.archivos.tipoDe(ruta);
    res.setHeader('Content-Type', tipo);
    if (tipo === 'application/pdf') {
      res.setHeader('Content-Disposition', 'inline; filename="documento.pdf"');
    }
    // Un año: el nombre es único e irrepetible, así que el contenido
    // de esa URL no puede cambiar nunca.
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    this.archivos.flujo(ruta).pipe(res);
  }
}
