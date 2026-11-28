import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from './app.module';

async function arrancar() {
  const app = await NestFactory.create(AppModule);

  // Necesario para que onApplicationShutdown cierre bien el pool
  app.enableShutdownHooks();

  app.setGlobalPrefix('api');

  // La aplicación móvil y la página web viven en otro origen
  app.enableCors({ origin: true });

  // Valida los DTO y descarta campos que no estén declarados.
  // Los mantenedores no usan DTO: validan contra su registro, que dice
  // qué campos acepta cada tabla. Por eso el pipe no se aplica a cuerpos
  // sin DTO declarado (skipMissingProperties deja pasar lo que no tipa).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      skipMissingProperties: false,
    }),
  );

  // -------------------------------------------------------------------
  // Documentación automática
  // -------------------------------------------------------------------
  // Se arma leyendo los decoradores @ApiOperation, @ApiProperty y los
  // DTO. No hay un documento aparte que mantener: si cambia un campo del
  // DTO, la documentación cambia sola. Un archivo escrito a mano se
  // desactualiza a la segunda semana.
  const doc = new DocumentBuilder()
    .setTitle('vialNex API')
    .setDescription(
      'API de la plataforma de gestión logística vialNex.\n\n' +
      'Cada petición necesita DOS credenciales:\n\n' +
      '- **X-API-Key**: identifica la aplicación (web o móvil).\n' +
      '- **Authorization: Bearer**: identifica al usuario, se obtiene en ' +
      '`POST /api/v2/auth/login`.\n\n' +
      'Para probar desde acá: haga el login, copie el token y péguelo en ' +
      '**Authorize**, junto con la clave de su aplicación.',
    )
    .setVersion('1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'token',
    )
    .addApiKey(
      { type: 'apiKey', name: 'X-API-Key', in: 'header' },
      'X-API-Key',
    )
    .addTag('Autenticación', 'Inicio de sesión y token')
    .addTag('Usuarios y roles', 'Administración de accesos')
    .addTag('datos', 'Lecturas de las tablas')
    .addTag('ordenes', 'Órdenes de transporte')
    .build();

  const documento = SwaggerModule.createDocument(app, doc);
  SwaggerModule.setup('api/docs', app, documento, {
    swaggerOptions: { persistAuthorization: true },
    customSiteTitle: 'vialNex API',
  });

  const puerto = process.env.PORT ?? 3000;
  await app.listen(puerto, '0.0.0.0');
  const log = new Logger('vialNex');
  log.log(`API escuchando en el puerto ${puerto}`);
  log.log(`Documentación en http://localhost:${puerto}/api/docs`);
}

arrancar();
