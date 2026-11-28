import { Module } from '@nestjs/common';

import { Auth2Module } from '../auth2/auth2.module';
import { RecuperacionModule } from '../recuperacion/recuperacion.module';
import { Usuarios2Controller } from './usuarios2.controller';
import { Usuarios2Service } from './usuarios2.service';

@Module({
  // RecuperacionModule entra acá para que, al crear un usuario sin
  // contraseña, se le mande solo el código para que la cree.
  imports: [Auth2Module, RecuperacionModule],
  controllers: [Usuarios2Controller],
  providers: [Usuarios2Service],
})
export class Usuarios2Module {}
