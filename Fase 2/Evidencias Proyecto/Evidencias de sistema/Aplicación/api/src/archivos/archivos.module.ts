import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { Auth2Module } from '../auth2/auth2.module';
import { ArchivosController } from './archivos.controller';
import { ArchivosService } from './archivos.service';

@Module({
  imports: [ConfigModule, Auth2Module],
  controllers: [ArchivosController],
  providers: [ArchivosService],
})
export class ArchivosModule {}
