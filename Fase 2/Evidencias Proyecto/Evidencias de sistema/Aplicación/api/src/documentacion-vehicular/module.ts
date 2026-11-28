import { Module } from '@nestjs/common';
import { Auth2Module } from '../auth2/auth2.module';
import { DocumentacionController } from './controller';
import { DocumentacionService } from './service';
import { DocumentacionGuard } from './guard';

@Module({
  imports: [Auth2Module],
  controllers: [DocumentacionController],
  providers: [DocumentacionService, DocumentacionGuard],
})
export class DocumentacionVehicularModule {}
