import { Module } from '@nestjs/common';

import { Auth2Module } from '../auth2/auth2.module';
import { ComunasController } from './comunas.controller';
import { ComunasService } from './comunas.service';

@Module({
  // Auth2Module exporta el JwtModule que necesita Jwt2Guard.
  imports: [Auth2Module],
  controllers: [ComunasController],
  providers: [ComunasService],
  exports: [ComunasService],
})
export class ComunasModule {}
