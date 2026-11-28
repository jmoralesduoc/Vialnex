import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

import { Recortar } from '../../comun/recortar';

export class EscanearDto {
  @ApiProperty({ example: '7800001000015', description: 'Lo que entrega el lector' })
  @IsString()
  @MinLength(1, { message: 'Falta el código de barras' })
  @MaxLength(80)
  codigo_barras: string;
}

export class IncidenciaDto {
  @ApiProperty({ example: 'sin_stock', enum: ['sin_stock', 'danada'] })
  @IsIn(['sin_stock', 'danada'], { message: 'El tipo debe ser sin_stock o danada' })
  tipo: 'sin_stock' | 'danada';

  @ApiPropertyOptional({
    example: 'https://vialnex.app/fotos/abc.jpg',
    description: 'Obligatoria cuando el tipo es danada',
  })
  @IsOptional()
  @IsString()
  evidencia_url?: string;

  @ApiPropertyOptional({ example: 'Caja golpeada en la esquina superior' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacion?: string;
}

/** Devolver a pendiente una posición marcada por error. */
export class RevertirDto {
  @ApiProperty({
    example: 'Marcada dañada por error: el golpe era del embalaje',
    description:
      'Por qué se corrige. Queda en el historial de la orden junto a ' +
      'la marca que se revierte, así que no es opcional.',
  })
  @IsString()
  @MaxLength(500)
  nota: string;
}

/** Asignar la orden a un bodeguero, o quitarle la asignación. */
export class AsignacionDto {
  @ApiPropertyOptional({
    example: 7,
    description: 'Id del bodeguero. Nulo o vacío quita la asignación.',
  })
  @IsOptional()
  usuario_id?: number | string | null;
}

/** Cancelar una orden que no salió de bodega. */
export class CancelarOrdenDto {
  @ApiProperty({
    example: 'Cliente desistió de la compra',
    description:
      'Por qué se cancela. Queda en el historial de la orden. De 1 a ' +
      '500 caracteres, sin contar los espacios de los extremos.',
  })
  @Recortar()
  @IsString({ message: 'El motivo debe ser un texto' })
  @MinLength(1, { message: 'Falta el motivo de la cancelación' })
  @MaxLength(500, { message: 'El motivo no puede pasar de 500 caracteres' })
  motivo: string;
}

/** Elegir el vehículo en que se va a cargar. */
export class VehiculoDto {
  @ApiProperty({ example: 4, description: 'Id del vehículo, de GET /v2/vehiculos' })
  @IsOptional()
  vehiculo_id?: number | string;
}

/**
 * El cuerpo del cierre de carga.
 *
 * Lleva el vehiculo y nada mas. No lleva "completa o parcial": eso lo
 * decide el estado de las posiciones, no la pantalla.
 *
 * El id y no la patente: 'GHTR88' y 'GHTR-88' son el mismo camion para
 * una persona y dos textos distintos para la base, y un error de tipeo
 * en la patente del cierre es un dato que despues nadie puede cruzar.
 */
export class ConfirmarDto {
  @ApiPropertyOptional({
    example: 4,
    description:
      'Solo para cambiar de vehículo al cerrar. Normalmente se omite: ' +
      'el vehículo ya se eligió con POST /v2/ordenes/:id/vehiculo.',
  })
  // Opcional ACA, obligatorio en el servicio. La diferencia importa: si
  // lo exigiera el DTO, la falta saldria como 400 de validacion y sin
  // `codigo`, y la app no podria distinguirla de un campo mal escrito.
  // Validado en el servicio sale como 422 FALTA_VEHICULO, igual que
  // FALTA_EVIDENCIA en la incidencia dañada. Es el mismo caso: un dato
  // que el negocio exige, no un problema de formato.
  //
  // Sin @IsInt tampoco: un id que llega como "4" por JSON es valido y
  // rechazarlo seria obligar a la app a convertirlo. Si existe o no lo
  // sabe la base.
  @IsOptional()
  vehiculo_id?: number | string;
}
