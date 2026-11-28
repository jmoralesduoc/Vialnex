import { Module } from '@nestjs/common';

import { Auth2Module } from '../auth2/auth2.module';
import { PersonalController } from './personal.controller';
import { PersonalService } from './personal.service';

@Module({
  // Auth2Module exporta el JwtModule que necesita Jwt2Guard.
  imports: [Auth2Module],
  controllers: [PersonalController],
  providers: [PersonalService],
})
export class PersonalModule {}
