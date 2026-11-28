-- =====================================================================
-- PETICIÓN 29 · Eliminar cuatro usuarios de prueba
-- Para: Bernardo Rojas              Solicita: Javier Morales · 18-11-2026
--
-- Usuarios:
--   test@vialnex.app                 (test)
--   vendedor.prueba@example.com      (Vendedor de prueba)
--   vendedor@vialnex.app             (Vendedor demo · 20.391.753-8)
--   bodeguero.prueba@example.com     (Bodeguero de prueba)
--
-- Cómo actúa, usuario por usuario:
--   1. Quita sus roles (usuarios_roles).
--   2. Intenta borrarlo de "VialNex".usuarios.
--   3. Si alguna tabla lo referencia (una orden creada, una entrega
--      registrada, una ficha de personal, un "modificado_por"...), la base
--      rechaza el borrado y el script lo DESACTIVA en su lugar: activo,
--      web y movil en false, sin roles. No se borra ningún registro
--      operativo para poder sacar al usuario.
--   Al final informa con NOTICE qué pasó con cada uno.
--
-- Correr primero el PASO 1 (solo lectura). Si el resultado está bien,
-- correr el PASO 2. Todo el PASO 2 va en una transacción.
-- =====================================================================

SET search_path TO "VialNex", public;

-- ---------------------------------------------------------------------
-- PASO 1 · Revisión, no modifica nada
-- ---------------------------------------------------------------------
-- 1a. Que existan exactamente estos cuatro
SELECT id, nombre, email, rut, activo, web, movil
  FROM "VialNex".usuarios
 WHERE lower(email) IN ('test@vialnex.app',
                        'vendedor.prueba@example.com',
                        'vendedor@vialnex.app',
                        'bodeguero.prueba@example.com')
 ORDER BY email;

-- 1b. Cuántas filas de otras tablas apuntan a cada uno
--     (recorre todas las claves foráneas hacia usuarios.id)
DO $$
DECLARE
  fk  RECORD;
  u   RECORD;
  n   BIGINT;
BEGIN
  FOR u IN SELECT id, email FROM "VialNex".usuarios
            WHERE lower(email) IN ('test@vialnex.app',
                                   'vendedor.prueba@example.com',
                                   'vendedor@vialnex.app',
                                   'bodeguero.prueba@example.com')
  LOOP
    FOR fk IN
      SELECT cl.relname AS tabla, att.attname AS columna, ns.nspname AS esquema
        FROM pg_constraint c
        JOIN pg_class cl      ON cl.oid = c.conrelid
        JOIN pg_namespace ns  ON ns.oid = cl.relnamespace
        JOIN pg_attribute att ON att.attrelid = c.conrelid
                             AND att.attnum = c.conkey[1]
       WHERE c.contype = 'f'
         AND c.confrelid = '"VialNex".usuarios'::regclass
    LOOP
      EXECUTE format('SELECT count(*) FROM %I.%I WHERE %I = $1',
                     fk.esquema, fk.tabla, fk.columna)
         INTO n USING u.id;
      IF n > 0 THEN
        RAISE NOTICE '% → %.% : % fila(s)', u.email, fk.tabla, fk.columna, n;
      END IF;
    END LOOP;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- PASO 2 · Eliminar (o desactivar si está referenciado)
-- ---------------------------------------------------------------------
BEGIN;

DO $$
DECLARE
  u RECORD;
BEGIN
  FOR u IN SELECT id, email FROM "VialNex".usuarios
            WHERE lower(email) IN ('test@vialnex.app',
                                   'vendedor.prueba@example.com',
                                   'vendedor@vialnex.app',
                                   'bodeguero.prueba@example.com')
  LOOP
    DELETE FROM "VialNex".usuarios_roles WHERE usuario_id = u.id;
    BEGIN
      DELETE FROM "VialNex".usuarios WHERE id = u.id;
      RAISE NOTICE 'ELIMINADO   %', u.email;
    EXCEPTION WHEN foreign_key_violation THEN
      UPDATE "VialNex".usuarios
         SET activo = FALSE, web = FALSE, movil = FALSE
       WHERE id = u.id;
      RAISE NOTICE 'DESACTIVADO % (tiene registros asociados: %)', u.email, SQLERRM;
    END;
  END LOOP;
END $$;

-- Verificación antes de confirmar: no debe quedar ninguno activo
SELECT email, activo, web, movil
  FROM "VialNex".usuarios
 WHERE lower(email) IN ('test@vialnex.app',
                        'vendedor.prueba@example.com',
                        'vendedor@vialnex.app',
                        'bodeguero.prueba@example.com');

-- Debe seguir habiendo al menos un administrador activo
SELECT count(*) AS administradores_activos
  FROM "VialNex".usuarios u
  JOIN "VialNex".usuarios_roles ur ON ur.usuario_id = u.id
  JOIN "VialNex".roles r           ON r.id = ur.rol_id
 WHERE r.nombre = 'administrador' AND u.activo;

COMMIT;      -- o ROLLBACK; si algo de lo anterior no cuadra
