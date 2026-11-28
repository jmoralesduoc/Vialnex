import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsNumber, IsOptional, Max, Min } from 'class-validator';

/**
 * Un punto medido por el telefono del conductor.
 *
 * Solo trae lo que mide el telefono. El conductor, el vehiculo y la
 * patente nunca vienen en el cuerpo: salen de la ruta y del token.
 */
export class UbicacionDto {
  @ApiProperty({ example: -33.350795, minimum: -90, maximum: 90 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  latitud!: number;

  @ApiProperty({ example: -70.705677, minimum: -180, maximum: 180 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  longitud!: number;

  @ApiPropertyOptional({
    example: 11,
    minimum: 0,
    description: 'Metros de error que informa el GPS. Puede omitirse.',
  })
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  precision_m?: number;

  @ApiProperty({
    example: '2026-11-26T12:18:51Z',
    description: 'Cuándo la midió el teléfono (ISO 8601, con zona horaria).',
  })
  @IsISO8601({ strict: true })
  capturada_en!: string;
}
