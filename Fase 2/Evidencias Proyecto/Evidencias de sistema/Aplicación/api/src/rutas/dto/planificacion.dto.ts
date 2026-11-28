import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CrearRutaDto {
  @ApiPropertyOptional({
    description: 'Si se omite, queda RT-<aaaammdd>-<n>',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  codigo?: string;

  @ApiProperty({ example: 3 })
  @IsInt()
  vehiculo_id!: number;

  @ApiProperty({
    example: 7,
    description:
      'El id de la FICHA de personal (campo "id" de GET /v2/personal), ' +
      'no el id de usuario. Es lo que guarda rutas.conductor_id.',
  })
  @IsInt()
  conductor_id!: number;

  @ApiProperty({ example: '2026-10-22' })
  @IsDateString()
  fecha!: string;

  @ApiPropertyOptional({
    type: [Number],
    description: 'Órdenes a cargar, en el orden del recorrido',
  })
  @IsOptional()
  @IsArray()
  ordenes?: number[];
}

export class AsignarOrdenesDto {
  @ApiProperty({ type: [Number], example: [12, 13] })
  @IsArray()
  @ArrayNotEmpty()
  ordenes!: number[];
}
