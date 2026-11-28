import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { CorreoService } from './correo.service';
import { RecuperacionController } from './recuperacion.controller';
import { RecuperacionService } from './recuperacion.service';

@Module({
  imports: [ConfigModule],
  controllers: [RecuperacionController],
  providers: [RecuperacionService, CorreoService],
  exports: [CorreoService, RecuperacionService],
})
export class RecuperacionModule {}
