import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class ProductoDto {
  @ApiProperty({ example: 'Lavadora 9 kg' })
  @IsString()
  @MaxLength(200)
  descripcion!: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @IsPositive()
  cantidad!: number;

  @ApiProperty({ example: 70 })
  @IsNumber()
  @IsPositive()
  largo_cm!: number;

  @ApiProperty({ example: 65 })
  @IsNumber()
  @IsPositive()
  ancho_cm!: number;

  @ApiProperty({ example: 85 })
  @IsNumber()
  @IsPositive()
  alto_cm!: number;

  @ApiProperty({ example: 62 })
  @IsNumber()
  @IsPositive()
  peso_kg!: number;
}

export class RecargoDto {
  @ApiProperty({ example: 'PISO' })
  @IsString()
  codigo!: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @IsPositive()
  cantidad!: number;
}

export class VentaDto {
  @ApiPropertyOptional({
    description: 'Si se conoce el cliente. Si no, se busca por RUT y se crea.',
  })
  @IsOptional()
  @IsInt()
  cliente_id?: number;

  @ApiPropertyOptional({ example: '76.000.000-0' })
  @IsOptional()
  @IsString()
  rut_cliente?: string;

  @ApiPropertyOptional({ example: 'Comercial Los Andes SpA' })
  @IsOptional()
  @IsString()
  cliente?: string;

  @ApiProperty({ example: 'Juan Pérez' })
  @IsString()
  @MaxLength(150)
  destinatario!: string;

  @ApiProperty({ example: 'Av. Pedro de Valdivia 1234' })
  @IsString()
  direccion!: string;

  @ApiProperty({
    example: 'Maipú',
    description: 'Decide la zona tarifaria; se compara sin tildes',
  })
  @IsString()
  comuna!: string;

  @ApiProperty({ example: '2026-10-25' })
  @IsDateString()
  fecha_despacho!: string;

  @ApiPropertyOptional({ example: '+56 9 1234 5678' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  telefono?: string;

  @ApiPropertyOptional({
    example: '09:00',
    description: 'Desde qué hora puede recibir',
  })
  @IsOptional()
  @IsString()
  ventana_desde?: string;

  @ApiPropertyOptional({ example: '18:00', description: 'Hasta qué hora' })
  @IsOptional()
  @IsString()
  ventana_hasta?: string;

  @ApiPropertyOptional({
    description: 'Número de documento de origen; queda en observaciones',
  })
  @IsOptional()
  @IsString()
  folio?: string;

  @ApiProperty({ type: [ProductoDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ProductoDto)
  productos!: ProductoDto[];

  @ApiPropertyOptional({ type: [RecargoDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecargoDto)
  recargos?: RecargoDto[];
}

export class CargaVentasDto {
  @ApiProperty({ type: [VentaDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => VentaDto)
  ventas!: VentaDto[];
}

export class PosicionDto {
  @ApiProperty({ description: 'Id de la línea de la venta' })
  @IsInt()
  detalle_id!: number;

  @ApiProperty({ example: 2 })
  @IsInt()
  @IsPositive()
  cantidad_bultos!: number;

  @ApiProperty({ example: '7801234500101' })
  @IsString()
  codigo_barras!: string;
}

export class GenerarOrdenDto {
  @ApiProperty()
  @IsInt()
  venta_id!: number;

  @ApiPropertyOptional({
    description: 'Si se omite, se usa OT-<id de la venta>',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  codigo?: string;

  @ApiPropertyOptional({
    type: [PosicionDto],
    description:
      'Una por cada línea. Si se omite, se arman solas con un código ' +
      'de barras generado.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PosicionDto)
  posiciones?: PosicionDto[];
}
