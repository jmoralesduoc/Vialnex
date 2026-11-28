-- =====================================================================
-- vialNex · 14 · Roles con banderas, RUT y fecha de modificacion
-- =====================================================================
--
-- PETICION PARA BERNARDO. La base la administra el, no la API.
--
-- Va DESPUES de la 13 (asignacion de OT y capacidad del vehiculo).
-- Todo en una transaccion; correrlo dos veces es inofensivo.
--
--   sudo -u postgres psql -d vialnex < PETICION_BERNARDO_14_roles_y_usuarios.sql
--
-- ---------------------------------------------------------------------
-- EL PROBLEMA QUE RESUELVE, Y QUE HOY ESTA ROTO
-- ---------------------------------------------------------------------
-- Hoy "este rol es movil" se decide por el SUFIJO del nombre: los roles
-- se llaman 'bodega/Movil' y 'transporte/Movil'. Ese sufijo es carga
-- estructural en tres lugares distintos:
--
--   1. La API movil, que busca roles terminados en /Movil.
--   2. El disparador un_solo_rol_movil, con r.nombre ILIKE '%/Movil'.
--   3. La pagina web, que tiene los nombres escritos a mano.
--
-- Y choca de frente con las funciones de este mismo esquema, que
-- esperan los nombres SIN sufijo:
--
--   registrar_carga      r.nombre IN ('bodega','administrador')
--   registrar_entrega    r.nombre = 'transporte'
--   agregar_evidencia    r.nombre = 'bodega'
--   confirmar_carga      r.nombre IN ('bodega','despachador','administrador')
--
-- Comprobado en una replica: con el rol llamado 'bodega/Movil',
-- registrar_carga responde «Usuario sin acceso autorizado a bodega
-- movil». Hoy no se nota porque la API escribe directo en las tablas y
-- no llama a esas funciones. El dia que la web use una, se cae.
--
-- La solucion no es elegir uno de los dos nombres: es sacar el
-- significado del texto y ponerlo en columnas. Asi nadie tiene que
-- acordarse de una convencion de nombres.
-- =====================================================================

BEGIN;

SET search_path TO "VialNex", public;

-- ---------------------------------------------------------------------
-- 1. Las banderas del rol
-- ---------------------------------------------------------------------
--
-- web y movil: donde sirve el rol. Se llaman igual que en usuarios, que
-- ya tiene esas dos columnas, para que signifiquen lo mismo en los dos
-- lados.
--
-- perfil_movil: cual pantalla de inicio abre en el telefono. Es una
-- tercera columna y no un simple booleano por un caso concreto:
-- 'administrador' tiene que poder actuar en la app —las funciones de
-- este esquema lo contemplan— pero no define una pantalla propia. Si
-- "es movil" fuera una sola bandera, un administrador que ademas sea
-- bodeguero tendria dos roles moviles y la regla de "un solo rol movil"
-- lo rechazaria. Separar PUEDE ENTRAR de QUE PANTALLA ABRE evita ese
-- choque.

ALTER TABLE roles
    ADD COLUMN IF NOT EXISTS web          BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS movil        BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS perfil_movil VARCHAR(20);

COMMENT ON COLUMN roles.web IS 'El rol sirve en la pagina web';
COMMENT ON COLUMN roles.movil IS 'El rol permite entrar a la aplicacion movil';
COMMENT ON COLUMN roles.perfil_movil IS
    'Pantalla de inicio en el telefono. NULL = el rol no define pantalla.';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conname = 'vn_rol_perfil_movil'
                      AND conrelid = '"VialNex".roles'::regclass) THEN
        ALTER TABLE roles
            ADD CONSTRAINT vn_rol_perfil_movil CHECK (
                (perfil_movil IS NULL OR perfil_movil IN ('bodega','transporte'))
                -- Un perfil sin acceso movil no tendria sentido: seria
                -- declarar una pantalla que nadie puede abrir.
                AND (perfil_movil IS NULL OR movil)
                -- Y un rol que no sirve en ninguna parte tampoco.
                AND (web OR movil)
            );
        RAISE NOTICE 'vn_rol_perfil_movil creada';
    END IF;
END $$;

-- ---------------------------------------------------------------------
-- 2. Los roles que existen hoy
-- ---------------------------------------------------------------------
--
-- Se renombran a los nombres SIN sufijo, que son los que esperan las
-- funciones de este esquema. usuarios_roles apunta por id, asi que
-- ningun usuario pierde su rol al renombrar.
--
-- 'consulta_dasboard' va con el typo en la base (le falta la h). Se
-- corrige aca.

UPDATE roles SET nombre = 'bodega'             WHERE nombre = 'bodega/Movil';
UPDATE roles SET nombre = 'transporte'         WHERE nombre = 'transporte/Movil';
UPDATE roles SET nombre = 'consulta_dashboard' WHERE nombre = 'consulta_dasboard';

UPDATE roles SET web = TRUE,  movil = FALSE, perfil_movil = NULL
 WHERE nombre IN ('vendedor','despachador','jefe_flota','consulta_dashboard');

UPDATE roles SET web = TRUE,  movil = TRUE,  perfil_movil = NULL
 WHERE nombre = 'administrador';

UPDATE roles SET web = FALSE, movil = TRUE,  perfil_movil = 'bodega'
 WHERE nombre = 'bodega';

UPDATE roles SET web = FALSE, movil = TRUE,  perfil_movil = 'transporte'
 WHERE nombre = 'transporte';

-- ---------------------------------------------------------------------
-- 3. El disparador deja de mirar el nombre
-- ---------------------------------------------------------------------
--
-- Misma regla de siempre —una persona no puede tener dos pantallas de
-- inicio— pero preguntandole a la columna en vez de al texto.

CREATE OR REPLACE FUNCTION un_solo_rol_movil() RETURNS trigger AS $$
DECLARE
    v_cuantos INT;
    v_usuario TEXT;
BEGIN
    SELECT COUNT(*) INTO v_cuantos
      FROM "VialNex".usuarios_roles ur
      JOIN "VialNex".roles r ON r.id = ur.rol_id
     WHERE ur.usuario_id = NEW.usuario_id
       AND r.perfil_movil IS NOT NULL;

    IF v_cuantos > 1 THEN
        SELECT nombre INTO v_usuario
          FROM "VialNex".usuarios WHERE id = NEW.usuario_id;
        RAISE EXCEPTION
            'Asignacion multiple: % ya tiene un perfil movil. Solo se permite uno.',
            COALESCE(v_usuario, NEW.usuario_id::text);
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- 4. El RUT del usuario
-- ---------------------------------------------------------------------
--
-- La pantalla de creacion ya lo pide y hoy se descarta: no existe la
-- columna ni el campo en la API, por eso el listado muestra la columna
-- RUT vacia en todas las filas.
--
-- Se admite nulo: los usuarios que ya existen no lo tienen, y exigirlo
-- obligaria a inventarselo. Unico cuando esta presente, porque dos
-- personas con el mismo RUT es un error de carga, no un caso valido.

ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS rut VARCHAR(20);

CREATE UNIQUE INDEX IF NOT EXISTS ux_usuarios_rut
    ON usuarios (rut) WHERE rut IS NOT NULL;

COMMENT ON COLUMN usuarios.rut IS 'Con puntos y guion, como se escribe en Chile';

-- ---------------------------------------------------------------------
-- 5. Cuando y quien modifico al usuario
-- ---------------------------------------------------------------------
--
-- Lo escribe un disparador, no la API, y la diferencia importa: si
-- manana alguien corrige un usuario desde un script o con un UPDATE a
-- mano, la API no interviene y la fecha quedaria mintiendo. Es el mismo
-- criterio de vn_auditar_estado en ordenes.
--
-- modificado_por se lee de la variable de sesion vialnex.usuario_id,
-- que la API ya declara dentro de cada transaccion. Si no viene —un
-- UPDATE manual— queda en NULL, y ese NULL es informacion: dice que el
-- cambio no paso por la aplicacion.

ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS modificado_en  TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS modificado_por BIGINT REFERENCES usuarios(id);

CREATE OR REPLACE FUNCTION marcar_usuario_modificado() RETURNS trigger AS $$
DECLARE v_quien TEXT;
BEGIN
    -- Un UPDATE que no cambia nada no cuenta como modificacion. Sin
    -- esto, cualquier "guardar" sin cambios movería la fecha y el dato
    -- dejaria de significar "cuando cambio algo".
    IF NEW IS NOT DISTINCT FROM OLD THEN
        RETURN NEW;
    END IF;

    -- ultimo_acceso_en lo escribe cada login. Si contara como
    -- modificacion, la fecha diria "modificado" cada vez que la persona
    -- entra, que no es lo que nadie espera leer en esa columna.
    IF NEW.ultimo_acceso_en IS DISTINCT FROM OLD.ultimo_acceso_en
       AND (to_jsonb(NEW) - 'ultimo_acceso_en')
            = (to_jsonb(OLD) - 'ultimo_acceso_en') THEN
        RETURN NEW;
    END IF;

    NEW.modificado_en := CURRENT_TIMESTAMP;

    v_quien := NULLIF(current_setting('vialnex.usuario_id', TRUE), '');
    IF v_quien IS NOT NULL THEN
        NEW.modificado_por := v_quien::BIGINT;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS vn_usuario_modificado ON usuarios;
CREATE TRIGGER vn_usuario_modificado
    BEFORE UPDATE ON usuarios
    FOR EACH ROW EXECUTE FUNCTION marcar_usuario_modificado();

-- ---------------------------------------------------------------------
-- 6. Permisos
-- ---------------------------------------------------------------------
--
-- La API va a poder crear y editar roles desde la pantalla de
-- administracion. DELETE no se da: un rol borrado se lleva por delante
-- las asignaciones de quienes lo tenian. Para sacar un rol de
-- circulacion se le quitan las dos banderas.

GRANT SELECT, INSERT, UPDATE ON roles TO vialnex_api;
GRANT USAGE, SELECT ON SEQUENCE roles_id_seq TO vialnex_api;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vialnex_lector') THEN
        GRANT SELECT ON roles TO vialnex_lector;
    END IF;
END $$;

-- ---------------------------------------------------------------------
-- 7. Comprobacion
-- ---------------------------------------------------------------------

DO $$
DECLARE fila RECORD; n INT; malos INT;
BEGIN
    SELECT count(*) INTO n FROM information_schema.columns
     WHERE table_schema='VialNex' AND table_name='roles'
       AND column_name IN ('web','movil','perfil_movil');
    IF n <> 3 THEN RAISE EXCEPTION 'Faltan columnas en roles (hay %)', n; END IF;

    SELECT count(*) INTO n FROM information_schema.columns
     WHERE table_schema='VialNex' AND table_name='usuarios'
       AND column_name IN ('rut','modificado_en','modificado_por');
    IF n <> 3 THEN RAISE EXCEPTION 'Faltan columnas en usuarios (hay %)', n; END IF;

    SELECT count(*) INTO malos FROM roles WHERE nombre LIKE '%/Movil';
    IF malos > 0 THEN
        RAISE EXCEPTION 'Quedan % roles con el sufijo /Movil', malos;
    END IF;

    -- Nadie puede quedar con dos pantallas de inicio despues del cambio.
    -- El alias NO puede llamarse r: chocaria con la variable del
    -- bucle de mas abajo y PostgreSQL resolveria el nombre a favor de
    -- la variable, con un error que no menciona la causa.
    SELECT count(*) INTO malos FROM (
        SELECT ur.usuario_id FROM usuarios_roles ur
          JOIN roles rr ON rr.id = ur.rol_id
         WHERE rr.perfil_movil IS NOT NULL
         GROUP BY ur.usuario_id HAVING count(*) > 1) x;
    IF malos > 0 THEN
        RAISE EXCEPTION '% usuarios quedaron con dos perfiles moviles', malos;
    END IF;

    RAISE NOTICE '---';
    FOR fila IN SELECT nombre, web, movil, coalesce(perfil_movil,'—') AS p
                  FROM roles ORDER BY nombre LOOP
        RAISE NOTICE '% | web=% movil=% perfil=%',
            rpad(fila.nombre,20), fila.web, fila.movil, fila.p;
    END LOOP;
    RAISE NOTICE '---';
    RAISE NOTICE 'Ahora si, desplegar la API.';
END $$;

COMMIT;

-- =====================================================================
-- Para verlo despues:
--
--   SELECT id, nombre, web, movil, perfil_movil FROM "VialNex".roles
--    ORDER BY id;
--
--   SELECT u.nombre, u.rut, u.modificado_en, m.nombre AS modificado_por
--     FROM "VialNex".usuarios u
--     LEFT JOIN "VialNex".usuarios m ON m.id = u.modificado_por
--    ORDER BY u.id;
-- =====================================================================
