import { Module } from '@nestjs/common';

import { Auth2Module } from '../auth2/auth2.module';
import { VentasController } from './ventas.controller';
import { VentasService } from './ventas.service';

@Module({
  // Auth2Module exporta el JwtModule que necesita Jwt2Guard.
  imports: [Auth2Module],
  controllers: [VentasController],
  providers: [VentasService],
  exports: [VentasService],
})
export class VentasModule {}
