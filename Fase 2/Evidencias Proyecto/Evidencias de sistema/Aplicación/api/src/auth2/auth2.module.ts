import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

import { ApiKeyGuard } from '../clientes/api-key.guard';
import { Auth2Controller } from './auth2.controller';
import { Auth2Service } from './auth2.service';
import { MovilService } from './movil.service';
import { Jwt2Guard } from './jwt2.guard';

@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: config.get<string>('JWT_EXPIRA', '8h') as any,
        },
      }),
    }),
  ],
  controllers: [Auth2Controller],
  providers: [Auth2Service, MovilService, Jwt2Guard, ApiKeyGuard],
  exports: [Jwt2Guard, ApiKeyGuard, JwtModule],
})
export class Auth2Module {}
