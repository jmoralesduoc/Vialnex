import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class BultoEntregaDto {
  @ApiProperty({ example: 5 })
  @IsInt()
  posicion_id!: number;

  @ApiProperty({ enum: ['entregada', 'devuelta'] })
  @IsIn(['entregada', 'devuelta'])
  resultado!: 'entregada' | 'devuelta';

  @ApiPropertyOptional({
    example: 4,
    description: 'Obligatorio cuando el bulto se devuelve',
  })
  @IsOptional()
  @IsInt()
  motivo_id?: number;
}

export class EntregaDto {
  @ApiProperty({
    enum: ['entregada', 'fallida'],
    description:
      '«entregada» si se entregó algo, aunque vuelvan algunos bultos. ' +
      '«fallida» solo si no se entregó nada.',
  })
  @IsIn(['entregada', 'fallida'])
  resultado!: 'entregada' | 'fallida';

  @ApiProperty({ description: 'Siempre, en los dos casos' })
  @IsString()
  foto_url!: string;

  @ApiPropertyOptional({ description: 'Solo cuando se entregó algo' })
  @IsOptional()
  @IsString()
  firma_url?: string;

  @ApiPropertyOptional({
    description: 'Motivo de la parada; solo cuando resultado es «fallida»',
  })
  @IsOptional()
  @IsInt()
  motivo_id?: number;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  observacion?: string;

  @ApiPropertyOptional({
    type: [BultoEntregaDto],
    description:
      'Solo en entregas parciales. Si no va, el servidor lo deduce del ' +
      'resultado de la parada.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BultoEntregaDto)
  bultos?: BultoEntregaDto[];
}
