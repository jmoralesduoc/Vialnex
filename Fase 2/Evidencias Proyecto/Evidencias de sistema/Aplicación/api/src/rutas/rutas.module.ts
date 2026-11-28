import { Module } from '@nestjs/common';

import { Auth2Module } from '../auth2/auth2.module';
import { PlanificacionController } from './planificacion.controller';
import { PlanificacionService } from './planificacion.service';
import { RutasController } from './rutas.controller';
import { RutasService } from './rutas.service';

@Module({
  // Auth2Module exporta el JwtModule que necesita Jwt2Guard.
  imports: [Auth2Module],
  controllers: [RutasController, PlanificacionController],
  providers: [RutasService, PlanificacionService],
  exports: [RutasService],
})
export class RutasModule {}
