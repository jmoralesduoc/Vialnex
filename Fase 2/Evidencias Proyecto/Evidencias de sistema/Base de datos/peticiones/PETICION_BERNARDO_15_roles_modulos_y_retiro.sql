-- =====================================================================
-- vialNex · 15 · Modulos del rol, y como se retira un rol
-- =====================================================================
--
-- PETICION PARA BERNARDO. Va despues de la 14.
--
--   sudo -u postgres psql -d vialnex < PETICION_BERNARDO_15_modulos_del_rol.sql
--
-- ---------------------------------------------------------------------
-- QUE RESUELVE
-- ---------------------------------------------------------------------
-- La pagina web tiene un archivo con la lista de que modulos ve cada
-- rol, escrita a mano. Por eso, hoy, crear un rol nuevo desde la
-- pantalla de administracion produce un rol que no sirve para nada: la
-- persona entra y el menu le sale vacio, o derechamente la rechazan.
--
-- Esta columna lo arregla sin que la base tenga que saber que es un
-- "modulo".
--
-- ---------------------------------------------------------------------
-- POR QUE UN ARREGLO DE TEXTO Y NO UNA TABLA DE MODULOS
-- ---------------------------------------------------------------------
-- Porque los modulos son una propiedad de la PAGINA WEB, no del
-- negocio. Agregar una pantalla es un cambio de codigo del front: no
-- puede desincronizarse por su cuenta. Si la base tuviera un catalogo
-- de modulos, habria que actualizarlo cada vez que la web agrega o
-- renombra una pantalla, y la dependencia quedaria al reves.
--
-- Lo que SI puede cambiar solo es que modulos tiene cada rol: eso es
-- una decision de permisos que el administrador toma sin programar.
-- Eso es lo que guarda esta columna.
--
-- La base no valida los nombres a proposito. Guarda las cadenas que la
-- web le manda, y es la web la que sabe cuales existen.
-- =====================================================================

BEGIN;

SET search_path TO "VialNex", public;

ALTER TABLE roles
    ADD COLUMN IF NOT EXISTS modulos TEXT[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN roles.modulos IS
    'Modulos de la pagina web que abre este rol. Los nombres los define '
    'el front; la base solo los guarda.';

-- ---------------------------------------------------------------------
-- Los modulos que la web ya tenia escritos a mano
-- ---------------------------------------------------------------------
--
-- Salen de src/routes/modulos.ts del proyecto web. Si alla cambian,
-- se ajustan desde la pantalla de roles, no volviendo a correr esto.
--
-- Los roles moviles van con el arreglo vacio: no abren modulos de la
-- pagina. El menu del telefono lo decide perfil_movil.

UPDATE roles SET modulos = ARRAY[
    'dashboard','ventas','ordenes','rutas','bodega','flota',
    'facturacion','usuarios','roles'
] WHERE nombre = 'administrador';

UPDATE roles SET modulos = ARRAY['dashboard','ventas']
 WHERE nombre = 'vendedor';

UPDATE roles SET modulos = ARRAY['dashboard','ordenes','rutas','bodega']
 WHERE nombre = 'despachador';

UPDATE roles SET modulos = ARRAY['dashboard','flota']
 WHERE nombre = 'jefe_flota';

UPDATE roles SET modulos = ARRAY['dashboard']
 WHERE nombre = 'consulta_dashboard';

UPDATE roles SET modulos = '{}'
 WHERE nombre IN ('bodega','transporte');

-- ---------------------------------------------------------------------
-- Un rol SI puede quedar sin web y sin app
-- ---------------------------------------------------------------------
--
-- La peticion 14 puso un CHECK con `(web OR movil)` sobre roles. Era un
-- error mio: lo escribi pensando en la creacion, donde un rol que no
-- sirve en ninguna parte es una equivocacion. Pero es exactamente lo
-- que hace falta para RETIRAR uno, y asi quedo documentado el
-- procedimiento: «para sacar un rol de circulacion, quitele las dos
-- banderas». Con ese CHECK, ese procedimiento es imposible.
--
-- La regla sigue valiendo para USUARIOS, y ahi se queda: una cuenta sin
-- acceso a ninguna parte es una persona que no puede entrar, y el error
-- aparece recien cuando lo intenta. Un rol sin banderas, en cambio, es
-- inofensivo: no hace nada, y la pantalla lo muestra como «fuera de
-- circulacion».
--
-- Borrar el rol no es alternativa: se llevaria por delante las
-- asignaciones de todos los que lo tenian.

ALTER TABLE roles DROP CONSTRAINT IF EXISTS vn_rol_perfil_movil;

ALTER TABLE roles
    ADD CONSTRAINT vn_rol_perfil_movil CHECK (
        (perfil_movil IS NULL OR perfil_movil IN ('bodega','transporte'))
        -- Un perfil sin acceso movil seguiria sin tener sentido: seria
        -- declarar una pantalla que nadie puede abrir.
        AND (perfil_movil IS NULL OR movil)
    );

-- ---------------------------------------------------------------------
-- Coherencia con las banderas
-- ---------------------------------------------------------------------
--
-- Un rol que no sirve en la web no deberia declarar modulos de la web:
-- serian permisos que nadie puede ejercer, y el dia que alguien los
-- lea para auditar van a mentir.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conname = 'vn_rol_modulos_web'
                      AND conrelid = '"VialNex".roles'::regclass) THEN
        ALTER TABLE roles
            ADD CONSTRAINT vn_rol_modulos_web
            CHECK (web OR cardinality(modulos) = 0);
        RAISE NOTICE 'vn_rol_modulos_web creada';
    END IF;
END $$;

-- ---------------------------------------------------------------------
-- Comprobacion
-- ---------------------------------------------------------------------

DO $$
DECLARE fila RECORD; n INT;
BEGIN
    SELECT count(*) INTO n FROM information_schema.columns
     WHERE table_schema='VialNex' AND table_name='roles'
       AND column_name='modulos';
    IF n <> 1 THEN RAISE EXCEPTION 'No quedo creada roles.modulos'; END IF;

    SELECT count(*) INTO n FROM roles WHERE web AND cardinality(modulos) = 0;
    IF n > 0 THEN
        RAISE NOTICE 'OJO: % rol(es) con acceso web y sin modulos. Quien los '
                     'tenga va a entrar a un menu vacio.', n;
    END IF;

    RAISE NOTICE '---';
    FOR fila IN SELECT nombre, web, cardinality(modulos) AS n,
                       array_to_string(modulos, ', ') AS m
                  FROM roles ORDER BY nombre LOOP
        RAISE NOTICE '% | web=% | % modulo(s): %',
            rpad(fila.nombre,20), fila.web, fila.n,
            CASE WHEN fila.m = '' THEN '—' ELSE fila.m END;
    END LOOP;
    SELECT count(*) INTO n FROM roles WHERE NOT web AND NOT movil;
    RAISE NOTICE '---';
    RAISE NOTICE 'Roles fuera de circulacion: %', n;
    RAISE NOTICE 'Ahora si, desplegar la API.';
END $$;

COMMIT;
