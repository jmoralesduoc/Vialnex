import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsInt, IsOptional } from 'class-validator';

export class OrdenParadasDto {
  @ApiPropertyOptional({
    type: [Number],
    example: [12, 15, 13, 14],
    description:
      'Todos los id de parada de la ruta, en el orden del recorrido. ' +
      'Obligatorio salvo que se mande sugerir.',
  })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  paradas?: number[];

  @ApiPropertyOptional({
    example: true,
    description:
      'La API propone el orden agrupando por comuna, respetando las ' +
      'franjas. No es una ruta óptima: no hay coordenadas.',
  })
  @IsOptional()
  @IsBoolean()
  sugerir?: boolean;
}
