import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

import { Recortar } from '../../comun/recortar';
import { EsRut, RecortarRut } from '../../comun/rut';

/**
 * Los decoradores vienen de dos librerías y cada una hace algo distinto:
 *
 *   @ApiProperty    de @nestjs/swagger  -> documenta el campo
 *   @IsEmail etc.   de class-validator  -> lo valida
 *
 * Hacen falta los dos. Con solo los de Swagger, el ValidationPipe
 * —configurado con whitelist y forbidNonWhitelisted en main.ts— descarta
 * el campo por no tener regla de validación y responde
 * "property nombre should not exist", que no dice nada del problema real.
 */

export class CrearUsuarioDto {
  @ApiProperty({ example: 'Juan Pérez González', maxLength: 150 })
  @IsString()
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(150, { message: 'El nombre no puede pasar de 150 caracteres' })
  nombre: string;

  @ApiProperty({ example: 'jperez@empresa.cl', maxLength: 150 })
  @Recortar()
  @IsEmail({}, { message: 'El correo no tiene un formato válido' })
  @MaxLength(150)
  email: string;


  @ApiPropertyOptional({
    example: '12.345.678-5',
    description:
      'Se guarda normalizado con puntos y guion. Se comprueba el dígito ' +
      'verificador: un RUT mal tipeado se rechaza acá y no meses después.',
  })
  @IsOptional()
  @RecortarRut()
  @EsRut()
  @MaxLength(20)
  rut?: string;

  @ApiPropertyOptional({ example: '+56 9 1234 5678' })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(30)
  telefono?: string;

  @ApiPropertyOptional({
    example: 'vialnex2026',
    minLength: 8,
    description:
      'Opcional. Minimo 8 caracteres, con al menos una letra y un numero. ' +
      'Si se omite, la cuenta queda sin clave y a la persona le llega un ' +
      'codigo a su correo para que cree la suya.',
  })
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72, { message: 'La contraseña no puede pasar de 72 caracteres' })
  clave?: string;

  @ApiPropertyOptional({ example: 'vialnex2026' })
  @IsOptional()
  @IsString()
  confirmarClave?: string;

  @ApiProperty({
    example: ['despachador', 'vendedor'],
    description: 'Nombres o ids de los roles. Al menos uno.',
    type: [String],
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'Debe asignar al menos un rol' })
  roles: string[];

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @ApiPropertyOptional({
    default: true,
    description:
      'Si no se envía, se deduce de los roles: queda en true cuando hay ' +
      'algún rol con acceso web. Enviarlo explícito manda, para quitar ' +
      'el acceso sin tocar los roles.',
  })
  @IsOptional()
  @IsBoolean()
  web?: boolean;

  @ApiPropertyOptional({
    description:
      'Habilita el ingreso a la aplicacion movil. Si no se envia, se ' +
      'deduce de los roles: true cuando alguno tiene movil. Enviar ' +
      'false quita el acceso sin quitar el rol —el caso de quien ' +
      'entrega el teléfono pero sigue siendo bodeguero.',
  })
  @IsOptional()
  @IsBoolean()
  movil?: boolean;
}

export class ModificarUsuarioDto {
  @ApiPropertyOptional({ example: 'Juan Pérez González' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  nombre?: string;

  @ApiPropertyOptional({ example: 'jperez@empresa.cl' })
  @IsOptional()
  @Recortar()
  @IsEmail({}, { message: 'El correo no tiene un formato válido' })
  @MaxLength(150)
  email?: string;

  @ApiPropertyOptional({ example: '12.345.678-5' })
  @IsOptional()
  @RecortarRut()
  @EsRut()
  @MaxLength(20)
  rut?: string;

  @ApiPropertyOptional({ example: '+56 9 1234 5678' })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(30)
  telefono?: string;

  @ApiPropertyOptional({
    example: ['despachador'],
    type: [String],
    description: 'Reemplaza el conjunto completo de roles',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Debe quedar al menos un rol' })
  roles?: string[];

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  web?: boolean;

  @ApiPropertyOptional({
    description:
      'Habilita el ingreso a la aplicacion movil. Si se cambian los ' +
      'roles y no se envia, se recalcula desde los roles nuevos.',
  })
  @IsOptional()
  @IsBoolean()
  movil?: boolean;
}

export class CambiarClaveDto {
  @ApiPropertyOptional({
    example: 'vialnex2026',
    description: 'Obligatoria si cambia su propia contraseña',
  })
  @IsOptional()
  @IsString()
  claveActual?: string;

  @ApiProperty({ example: 'nuevaClave2026' })
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72)
  clave: string;

  @ApiPropertyOptional({ example: 'nuevaClave2026' })
  @IsOptional()
  @IsString()
  confirmarClave?: string;
}

export class UsuarioRespuesta {
  @ApiProperty({ example: 1 }) id: number;
  @ApiProperty({ example: 'Javier Morales' }) nombre: string;
  @ApiProperty({ example: 'javier@vialnex.app' }) email: string;
  @ApiProperty({ example: '12.345.678-5', nullable: true }) rut: string | null;
  @ApiProperty({ example: '+56 9 1234 5678', nullable: true })
  telefono: string | null;
  @ApiProperty({ example: true }) activo: boolean;
  @ApiProperty({ example: true, description: 'Puede entrar a la pagina web' })
  web: boolean;
  @ApiProperty({ example: true, description: 'Puede entrar a la aplicacion movil' })
  movil: boolean;

  @ApiProperty({
    example: false,
    description:
      'Todavía no ha creado su contraseña: la cuenta se creó sin clave y ' +
      'la persona no ha usado el código. Sirve para mostrar «pendiente de ' +
      'primer ingreso» en vez de dejar al administrador adivinando por ' +
      'qué no entra.',
  })
  clave_pendiente: boolean;

  @ApiProperty({ example: ['administrador', 'despachador'], type: [String] })
  roles: string[];

  @ApiProperty({
    example: 'bodega',
    nullable: true,
    description:
      "Qué pantalla abre en el teléfono: 'bodega', 'transporte' o null. " +
      'Sale de roles.perfil_movil, no del nombre del rol.',
  })
  perfil_movil: string | null;

  @ApiProperty({
    example: ['dashboard', 'ventas'],
    type: [String],
    description:
      'Los módulos de la página que abre esta persona: la unión de los de ' +
      'sus roles web. Vacío significa que entró bien pero no tiene nada ' +
      'asignado; la pantalla debe decirlo, no rechazar el ingreso.',
  })
  modulos: string[];

  @ApiProperty({ example: '2026-10-10T13:00:00.000Z' }) creado_en: string;

  @ApiProperty({
    example: '2026-10-18T03:40:00.000Z',
    nullable: true,
    description:
      'Null mientras nadie lo haya modificado. Lo escribe un disparador ' +
      'de la base, no la API: un UPDATE a mano también lo mueve. Un ' +
      'inicio de sesión NO cuenta como modificación.',
  })
  modificado_en: string | null;

  @ApiProperty({
    example: 'Ana Admin',
    nullable: true,
    description:
      'Quién hizo el último cambio. Con fecha pero sin nombre significa ' +
      'que el cambio no pasó por la aplicación —un script, un UPDATE ' +
      'directo—, y eso es información, no un error.',
  })
  modificado_por_nombre: string | null;

  @ApiProperty({ example: '2026-10-18T03:00:00.000Z', nullable: true })
  ultimo_acceso_en: string | null;
}

/** Un rol, tal como lo devuelve GET /v2/roles. */
export class RolRespuesta {
  @ApiProperty({ example: 13 }) id: number;
  @ApiProperty({ example: 'bodega' }) nombre: string;
  @ApiProperty({ example: 'Prepara y confirma la carga', nullable: true })
  descripcion: string | null;
  @ApiProperty({ example: false, description: 'Sirve en la página web' })
  web: boolean;
  @ApiProperty({ example: true, description: 'Deja entrar a la aplicación' })
  movil: boolean;

  @ApiProperty({
    example: 'bodega',
    nullable: true,
    description:
      "Qué pantalla de inicio abre en el teléfono. Null = el rol no " +
      'define pantalla. No es lo mismo que `movil`: administrador entra ' +
      'a la app sin definir pantalla propia.',
  })
  perfilMovil: string | null;

  @ApiProperty({
    example: ['dashboard', 'ventas'],
    type: [String],
    description:
      'Módulos de la página que abre el rol. Los nombres los define la ' +
      'web; esta API no los valida ni sabe qué significan.',
  })
  modulos: string[];

  @ApiProperty({ example: 2, description: 'Cuántas personas lo tienen' })
  usuarios: number;
}


/**
 * Un rol de la plataforma.
 *
 * Las tres banderas responden preguntas distintas:
 *
 *   web           ¿sirve en la página?
 *   movil         ¿deja entrar a la aplicación?
 *   perfilMovil   ¿qué pantalla de inicio abre?
 *
 * La tercera no es la segunda con otro nombre. `administrador` entra a
 * la aplicación pero no define pantalla propia, y por eso puede
 * convivir con `bodega` en la misma persona sin romper la regla de un
 * solo perfil móvil.
 */
export class RolDto {
  @ApiPropertyOptional({ example: 'supervisor' })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(50)
  nombre?: string;

  @ApiPropertyOptional({ example: 'Revisa la carga de todas las bodegas' })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  descripcion?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  web?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  movil?: boolean;

  @ApiPropertyOptional({
    example: 'bodega',
    description: "'bodega', 'transporte', o vacío si no abre pantalla propia",
  })
  @IsOptional()
  @Recortar()
  @IsString()
  @MaxLength(20)
  perfilMovil?: string;

  @ApiPropertyOptional({
    example: ['dashboard', 'ventas'],
    type: [String],
    description:
      'Módulos de la página que abre el rol. Los nombres los define la ' +
      'web; la API solo los guarda. Reemplazan la lista anterior.',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modulos?: string[];
}
