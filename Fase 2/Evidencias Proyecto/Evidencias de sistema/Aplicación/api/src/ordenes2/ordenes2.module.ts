import { Module } from '@nestjs/common';

import { Auth2Module } from '../auth2/auth2.module';
import { Vehiculos2Module } from '../vehiculos2/vehiculos2.module';
import { BodegaController } from './bodega.controller';
import { BodegaService } from './bodega.service';
import { Ordenes2Controller } from './ordenes2.controller';
import { Ordenes2Service } from './ordenes2.service';

@Module({
  // Auth2Module exporta el JwtModule que necesita Jwt2Guard.
  // Vehiculos2Module, el servicio que valida la patente del cierre.
  imports: [Auth2Module, Vehiculos2Module],
  controllers: [Ordenes2Controller, BodegaController],
  providers: [Ordenes2Service, BodegaService],
})
export class Ordenes2Module {}
