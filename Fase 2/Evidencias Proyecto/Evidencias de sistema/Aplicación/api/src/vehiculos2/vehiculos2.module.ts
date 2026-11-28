import { Module } from '@nestjs/common';

import { Auth2Module } from '../auth2/auth2.module';
import { Vehiculos2Controller } from './vehiculos2.controller';
import { Vehiculos2Service } from './vehiculos2.service';

@Module({
  // Auth2Module exporta el JwtModule que necesita Jwt2Guard.
  imports: [Auth2Module],
  controllers: [Vehiculos2Controller],
  providers: [Vehiculos2Service],
  // Lo exporta porque bodega.service lo usa para validar el vehiculo
  // que llega en el cierre: una sola consulta y un solo criterio de
  // "vehiculo valido" para los dos lados.
  exports: [Vehiculos2Service],
})
export class Vehiculos2Module {}
