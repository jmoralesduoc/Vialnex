import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AvanceOrden {
  @ApiProperty({ example: 18 }) posiciones: number;
  @ApiProperty({ example: 12 }) cargadas: number;
  @ApiProperty({ example: 4 })  pendientes: number;
  @ApiProperty({ example: 2, description: 'Sin stock mas danadas' }) excluidas: number;
  @ApiProperty({ example: 1, description: 'Posiciones que no estaban' }) sinStock: number;
  @ApiProperty({ example: 1, description: 'Posiciones que llegaron rotas' }) danadas: number;
  @ApiProperty({ example: 47 }) bultos: number;
  @ApiProperty({ example: 31 }) bultosCargados: number;
  @ApiProperty({ example: 67, description: 'Cargadas sobre el total, 0 a 100' })
  porcentaje: number;

  @ApiProperty({ example: 63, description: 'El mismo avance en bultos' })
  porcentajeBultos: number;

  @ApiProperty({
    example: true,
    description: 'Si la carga se puede cerrar: al menos una cargada y ninguna pendiente',
  })
  cerrable: boolean;

  @ApiProperty({
    example: 16,
    description: 'Bultos que todavía no suben al camión',
  })
  bultosPendientes: number;

  @ApiProperty({
    example: false,
    description: 'Todo quedó excluido: no subió nada al camión',
  })
  sinCarga: boolean;
}

export class CancelacionOrden {
  @ApiPropertyOptional({
    example: 'Cliente desistió de la compra',
    description: 'El motivo que se dio al cancelar',
  })
  motivo: string | null;
  @ApiPropertyOptional({ example: 'María Soto', description: 'Quién la canceló' })
  por: string | null;
  @ApiProperty({ example: '2026-11-19T14:05:00.000Z', description: 'Cuándo se canceló' })
  en: string;
}

export class OrdenRespuesta {
  @ApiProperty({ example: 1 }) id: number;
  @ApiProperty({ example: 'ORD-2026-0001' }) codigo: string;
  @ApiProperty({
    example: 'en_bodega',
    enum: ['en_bodega','carga_confirmada','carga_parcial','en_ruta','cerrada','cancelada'],
  })
  estado: string;
  @ApiProperty({ example: '2026-10-16T13:00:00.000Z' }) creada_en: string;
  @ApiPropertyOptional({ example: null }) carga_confirmada_en: string | null;
  @ApiPropertyOptional({ example: 'RUT-003' }) rutaCodigo: string | null;
  @ApiPropertyOptional({
    example: 'ORD-2026-0001',
    description: 'Codigo de la orden original, si esta es una reposicion',
  })
  ordenOrigenCodigo: string | null;
  @ApiPropertyOptional({
    example: { id: 118, codigo: 'ORD-104-R' },
    description: 'La reposicion que salio de esta orden, null si no hay',
  })
  reposicion: { id: number; codigo: string } | null;
  @ApiPropertyOptional({
    type: CancelacionOrden,
    nullable: true,
    readOnly: true,
    description:
      'Solo en el detalle (GET /v2/ordenes/:id y la respuesta de ' +
      'cancelar). Quién, cuándo y por qué se canceló; null si la orden ' +
      'no está cancelada.',
  })
  cancelacion?: CancelacionOrden | null;
  @ApiProperty({ type: AvanceOrden }) avance: AvanceOrden;
}

export class ListadoOrdenes {
  @ApiProperty({ type: [OrdenRespuesta] }) datos: OrdenRespuesta[];
  @ApiProperty({ example: 37 }) total: number;
  @ApiProperty({ example: 1 }) pagina: number;
  @ApiProperty({ example: 50 }) tamano: number;
}
