import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
export class MonitoreoQuery {
  @ApiPropertyOptional({ example: 'ABCD12' })
  @IsOptional() @IsString() @MaxLength(15) patente?: string;
  @ApiPropertyOptional({ enum: ['al_dia', 'por_vencer', 'incompleta_o_vencida'] })
  @IsOptional() @IsIn(['al_dia', 'por_vencer', 'incompleta_o_vencida']) estado?: string;
  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: 100 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 50;
  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1000000) offset = 0;
}
export class HistorialQuery {
  @ApiPropertyOptional({ example: 'soap' })
  @IsOptional() @IsString() @Matches(/^[a-z_]{1,30}$/) tipo_codigo?: string;
  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: 100 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 50;
  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1000000) offset = 0;
}
export class DocumentoInput {
  @ApiProperty({ example: 'soap', description: 'Código activo del catálogo documental' })
  @IsString() @Matches(/^[a-z_]{1,30}$/) tipo_codigo!: string;
  @ApiProperty({ example: '2026-10-01', format: 'date' })
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) vigente_desde!: string;
  @ApiProperty({ example: '2027-09-30', format: 'date' })
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) vence_en!: string;
  @ApiProperty({ example: 'https://archivos.ejemplo.cl/soap.pdf', description: 'URL HTTPS o ruta devuelta por POST /api/v2/archivos' })
  @IsString() @MaxLength(2048) archivo_url!: string;
  @ApiPropertyOptional({ example: 'POLIZA-PRUEBA-001' })
  @IsOptional() @IsString() @MaxLength(100) numero_documento?: string;
  @ApiPropertyOptional({ example: 'Aseguradora de prueba' })
  @IsOptional() @IsString() @MaxLength(150) entidad_emisora?: string;
  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(2000) observaciones?: string;
}
export class AnularInput {
  @ApiProperty({ example: 'Documento registrado por error' })
  @IsString() @MaxLength(1000) motivo!: string;
}
