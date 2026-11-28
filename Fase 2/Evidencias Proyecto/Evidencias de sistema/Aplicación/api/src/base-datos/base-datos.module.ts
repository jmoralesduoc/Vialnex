import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Pool, types as tiposPg } from 'pg';

import { BaseDatosService } from './base-datos.service';
import { POOL_PG } from './base-datos.tokens';

export { POOL_PG };

/**
 * PostgreSQL devuelve COUNT() y SUM() como bigint, y node-pg los entrega
 * como texto ("5" en vez de 5) para no perder precisión en números que
 * no caben en un entero de JavaScript.
 *
 * En este proyecto ningún conteo se acerca a ese límite, y la aplicación
 * móvil espera números: sin esto, `cargadas / total` da NaN y la barra de
 * avance no se mueve. Se convierten a número al leerlos.
 */
tiposPg.setTypeParser(tiposPg.builtins.INT8, (valor) => parseInt(valor, 10));

/** NUMERIC (los precios) llega igual como texto, por el mismo motivo. */
tiposPg.setTypeParser(tiposPg.builtins.NUMERIC, (valor) => parseFloat(valor));

/**
 * DATE se devuelve tal cual viene: "2026-10-17".
 *
 * Por defecto node-pg convierte una columna DATE en un objeto Date de
 * JavaScript, que SIEMPRE lleva hora y zona. Una fecha de despacho no
 * tiene hora: al convertirla queda "2026-10-17T03:00:00.000Z", y un
 * navegador al oeste de Chile la muestra como 16 de octubre. La venta
 * cambia de día según dónde esté mirando el usuario.
 *
 * Un DATE es una fecha de calendario, no un instante. Se deja como
 * texto. TIMESTAMPTZ sí es un instante y se deja como está.
 */
tiposPg.setTypeParser(tiposPg.builtins.DATE, (valor) => valor);

/**
 * Arma el `search_path` de cada conexión del pool.
 *
 * Las tablas de vialNex no viven en `public` sino en un esquema propio
 * que además lleva mayúsculas: `"VialNex"`. PostgreSQL pasa a minúsculas
 * todo identificador que no venga entre comillas dobles, así que un
 * `SELECT ... FROM usuarios` falla con *relation "usuarios" does not
 * exist* aunque la tabla esté ahí.
 *
 * Hay dos formas de resolverlo. Una es escribir `"VialNex".usuarios` en
 * cada consulta: funciona, pero deja el nombre del esquema repetido en
 * decenas de lugares y obliga a editar todo si algún día se renombra.
 * La otra es decirle a la conexión dónde buscar, una sola vez, y dejar
 * las consultas limpias. Es la que se usa acá.
 *
 * `public` queda al final para que sigan resolviéndose las extensiones
 * instaladas ahí (`unaccent`, por ejemplo).
 */
function opcionesDeConexion(esquema: string | undefined): string | undefined {
  if (!esquema) return undefined;

  // El valor viene del .env, que es un archivo editado a mano. Un nombre
  // con espacios o comillas rompe el formato de la cadena de opciones de
  // libpq de forma difícil de diagnosticar, así que se rechaza acá.
  if (!/^[A-Za-z_][A-Za-z0-9_$]*$/.test(esquema)) {
    throw new Error(
      `DB_SCHEMA="${esquema}" no es un nombre de esquema válido. ` +
        'Se esperaba una sola palabra sin espacios ni comillas.',
    );
  }

  return `-c search_path="${esquema}",public`;
}

/**
 * Módulo de base de datos.
 *
 * Es @Global: se importa una sola vez en AppModule y queda disponible en
 * toda la API sin tener que volver a importarlo en cada módulo.
 *
 * La pieza central es el Pool. No se abre una conexión por cada consulta
 * —abrir y cerrar contra PostgreSQL es caro— sino que se mantiene un
 * conjunto de conexiones abiertas que se van prestando y devolviendo.
 */
@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: POOL_PG,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new Pool({
          host: config.get<string>('DB_HOST', 'localhost'),
          port: config.get<number>('DB_PORT', 5432),
          database: config.get<string>('DB_NAME', 'vialnex'),
          user: config.get<string>('DB_USER'),

          // Esquema donde están las tablas. Ver opcionesDeConexion.
          options: opcionesDeConexion(config.get<string>('DB_SCHEMA')),
          password: config.get<string>('DB_PASSWORD'),

          // Cuántas conexiones mantener abiertas como máximo.
          // Si se pone muy alto, PostgreSQL rechaza conexiones; el
          // servidor por defecto acepta 100 en total.
          max: config.get<number>('DB_MAX_CONEXIONES', 10),

          // Cierra una conexión que lleva 30 segundos sin usarse.
          idleTimeoutMillis: 30000,

          // Si la base no responde en 5 segundos, falla en vez de
          // dejar el request colgado para siempre.
          connectionTimeoutMillis: 5000,

          // El túnel de Cloudflare no entrega certificado de PostgreSQL,
          // así que dentro de la red se conecta sin TLS. Para una base
          // en la nube esto debe quedar en true.
          ssl: config.get<string>('DB_SSL') === 'true'
            ? { rejectUnauthorized: false }
            : false,
        }),
    },
    BaseDatosService,
  ],
  exports: [BaseDatosService, POOL_PG],
})
export class BaseDatosModule {}
