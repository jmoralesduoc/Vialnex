import { DocumentacionVehicularModule } from './documentacion-vehicular/module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { ArchivosModule } from './archivos/archivos.module';
import { Auth2Module } from './auth2/auth2.module';
import { BaseDatosModule } from './base-datos/base-datos.module';
import { ComunasModule } from './comunas/comunas.module';
import { PersonalModule } from './personal/personal.module';
import { Ordenes2Module } from './ordenes2/ordenes2.module';
import { RecuperacionModule } from './recuperacion/recuperacion.module';
import { RutasModule } from './rutas/rutas.module';
import { SaludModule } from './salud/salud.module';
import { Usuarios2Module } from './usuarios2/usuarios2.module';
import { VentasModule } from './ventas/ventas.module';
import { Vehiculos2Module } from './vehiculos2/vehiculos2.module';

/**
 * Módulos activos.
 *
 * Trabajan contra las tablas que existen hoy en el esquema "VialNex":
 * usuarios, roles, usuarios_roles, recuperacion_clave, y las del flujo
 * de órdenes (ordenes, posiciones, guias, eventos_carga) con la vista
 * v_avance_bodega, más vehiculos en modo lectura para el cierre de
 * carga.
 *
 * El 07-11-2026 se borró la primera generación de módulos —auth,
 * consultas, mantenedores, ordenes, posiciones y usuarios—, que había
 * quedado sin registrar cuando todo pasó a /v2. Sus reemplazos son
 * auth2, ordenes2, usuarios2 y vehiculos2.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    BaseDatosModule,
    Auth2Module,
    ArchivosModule,
    ComunasModule,
    PersonalModule,
    Ordenes2Module,
    RecuperacionModule,
    RutasModule,
    Usuarios2Module,
    VentasModule,
    Vehiculos2Module,
    DocumentacionVehicularModule,
    SaludModule,
  ],
})
export class AppModule {}
