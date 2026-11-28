-- =====================================================================
-- vialNex · 13 · Asignacion de la OT y capacidad del vehiculo
-- =====================================================================
--
-- PETICION PARA BERNARDO. La base la administra el, no la API.
-- Esto es lo que la API necesita, escrito como script para que se pueda
-- revisar y correr tal cual, o adaptar al criterio de quien administra
-- el esquema. Mientras no se aplique, la carga en bodega de la API
-- responde error y no se debe desplegar.
--
-- Reemplaza al 13 anterior (solo vehiculo_carga_id): ese no se aplico,
-- asi que este lo incluye y agrega lo demas.
--
-- ---------------------------------------------------------------------
-- QUE RESUELVE
-- ---------------------------------------------------------------------
-- 1. Cada OT se asigna a un bodeguero, y solo el puede cargarla.
-- 2. El camion se elige AL EMPEZAR la carga, no al cerrarla.
-- 3. El sistema impide cargar mas de lo que el camion aguanta.
--
-- El punto 2 no es un detalle de pantalla. Si el camion se elige al
-- cerrar, la validacion llega tarde: para entonces el bodeguero ya
-- subio todo, y una posicion escaneada no se puede deshacer porque su
-- evento es inmutable. Elegido al empezar, la app muestra cuanto queda
-- libre mientras escanea; lo que no alcanza queda 'pendiente', la orden
-- cierra como parcial y la reposicion lo recupera. Esa es la unica
-- forma de que "quede pendiente para otro camion" funcione de verdad.
--
-- ---------------------------------------------------------------------
-- POR QUE TRES DIMENSIONES Y NO SOLO capacidad_m3
-- ---------------------------------------------------------------------
-- Un furgon cerrado de 2,2 m no admite un bulto de 2,5 m aunque pese
-- poco y aunque sobre volumen. El volumen responde "cuanto cabe en
-- total"; las dimensiones responden "entra esta pieza". Son dos
-- preguntas distintas y la segunda es la que detiene la carga en el
-- anden.
--
-- Son las dimensiones UTILES del interior de carga, no las exteriores
-- del vehiculo.
--
-- ---------------------------------------------------------------------
-- COMO CORRERLO
-- ---------------------------------------------------------------------
--   sudo -u postgres psql -d vialnex < PETICION_BERNARDO_13_carga_asignada.sql
--
-- Todo va en una transaccion: si algo falla no queda nada a medias.
-- Correrlo dos veces es inofensivo.
--
-- ORDEN: primero este script, despues la API.
-- =====================================================================

BEGIN;

SET search_path TO "VialNex", public;

-- ---------------------------------------------------------------------
-- 1. A quien se le asigno la OT
-- ---------------------------------------------------------------------
--
-- Una sola persona por orden. Si manana hacen falta varias, esto se
-- convierte en tabla aparte; hoy seria complicar algo que nadie pidio.
--
-- asignada_por y asignada_en quedan porque "quien le dio esta orden a
-- quien" es la primera pregunta cuando algo se carga mal.

ALTER TABLE ordenes
    ADD COLUMN IF NOT EXISTS asignada_a   BIGINT REFERENCES usuarios(id),
    ADD COLUMN IF NOT EXISTS asignada_en  TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS asignada_por BIGINT REFERENCES usuarios(id);

COMMENT ON COLUMN ordenes.asignada_a IS
    'Bodeguero responsable de cargar esta orden. Solo el (o un '
    'administrador) puede escanear sus posiciones.';

-- La consulta "mis ordenes" del telefono es la mas frecuente de la app.
CREATE INDEX IF NOT EXISTS ix_ordenes_asignada
    ON ordenes (asignada_a, estado)
    WHERE asignada_a IS NOT NULL;

-- ---------------------------------------------------------------------
-- 2. En que camion se esta cargando
-- ---------------------------------------------------------------------
--
-- Distinto de rutas.vehiculo_id, que es el camion que la planificacion
-- asigno. Este es el camion en que los bultos suben de verdad.
--
-- Casi siempre coinciden. Cuando no --el camion se echo a perder, el
-- despacho cambio a ultima hora-- la diferencia es la informacion que
-- se necesita el dia que se pierde un bulto: en cual se subio, no en
-- cual se penso subirlo.
--
-- Guardarlo en 'rutas' no se puede: esa tabla exige conductor_id NOT
-- NULL y el bodeguero no sabe quien va a manejar.
--
-- El nombre lleva _carga por lo mismo: dos columnas llamadas igual en
-- tablas que se unen entre si es la receta para que alguien lea la
-- patente equivocada.

ALTER TABLE ordenes
    ADD COLUMN IF NOT EXISTS vehiculo_carga_id BIGINT REFERENCES vehiculos(id);

COMMENT ON COLUMN ordenes.vehiculo_carga_id IS
    'Vehiculo en que se carga esta orden. Se elige al empezar la carga, '
    'no al cerrarla. Distinto de rutas.vehiculo_id (el planificado).';

CREATE INDEX IF NOT EXISTS ix_ordenes_vehiculo_carga
    ON ordenes (vehiculo_carga_id)
    WHERE vehiculo_carga_id IS NOT NULL;

-- Una orden cerrada tiene vehiculo. La API lo valida, pero la base
-- tambien: si manana alguien cierra una orden desde la web, desde un
-- script o con un UPDATE a mano, la API no interviene y la orden
-- quedaria cerrada sin que nadie sepa en que camion viajo.
--
-- NOT VALID a proposito: hay ordenes cerradas de antes de esta columna
-- y rechazarlas obligaria a inventarles un camion. Significa "esta
-- regla rige desde ahora". Cuando se limpien los datos de prueba:
--   ALTER TABLE ordenes VALIDATE CONSTRAINT vn_orden_cerrada_con_vehiculo;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conname = 'vn_orden_cerrada_con_vehiculo'
                      AND conrelid = '"VialNex".ordenes'::regclass) THEN
        ALTER TABLE ordenes
            ADD CONSTRAINT vn_orden_cerrada_con_vehiculo
            CHECK (estado NOT IN ('carga_confirmada', 'carga_parcial')
                   OR vehiculo_carga_id IS NOT NULL) NOT VALID;
        RAISE NOTICE 'vn_orden_cerrada_con_vehiculo creada (NOT VALID)';
    ELSE
        RAISE NOTICE 'vn_orden_cerrada_con_vehiculo ya existia';
    END IF;
END $$;

-- ---------------------------------------------------------------------
-- 3. Las dimensiones utiles del camion
-- ---------------------------------------------------------------------
--
-- En centimetros, igual que detalle_ventas, para poder comparar sin
-- convertir. Nulas se admiten: un vehiculo sin dimensiones cargadas no
-- bloquea la operacion, la API solo omite esa comprobacion y lo avisa.
-- Bloquear por falta de dato maestro es detener la bodega por un
-- problema de la oficina.

ALTER TABLE vehiculos
    ADD COLUMN IF NOT EXISTS largo_util_cm NUMERIC,
    ADD COLUMN IF NOT EXISTS ancho_util_cm NUMERIC,
    ADD COLUMN IF NOT EXISTS alto_util_cm  NUMERIC;

COMMENT ON COLUMN vehiculos.largo_util_cm IS
    'Medida interior del espacio de carga, en cm. No la exterior del vehiculo.';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conname = 'vn_vehiculo_dimensiones'
                      AND conrelid = '"VialNex".vehiculos'::regclass) THEN
        ALTER TABLE vehiculos
            ADD CONSTRAINT vn_vehiculo_dimensiones
            CHECK ((largo_util_cm IS NULL OR largo_util_cm > 0)
               AND (ancho_util_cm IS NULL OR ancho_util_cm > 0)
               AND (alto_util_cm  IS NULL OR alto_util_cm  > 0));
        RAISE NOTICE 'vn_vehiculo_dimensiones creada';
    END IF;
END $$;

-- ---------------------------------------------------------------------
-- 4. Los vehiculos
-- ---------------------------------------------------------------------
--
-- La tabla tiene filas pero la API necesita que tengan capacidad: sin
-- capacidad_kg no hay nada contra que comparar.
--
-- Estas cinco patentes son las del archivo de ventas de prueba. La
-- quinta esta en mantenimiento a proposito, para comprobar que el
-- selector de la app no la ofrece. Reemplacenlas por las reales.
--
-- Las medidas son de furgones y camiones de reparto tipicos; ajustar a
-- los vehiculos que de verdad tengan.

INSERT INTO vehiculos (patente, marca, modelo, estado, capacidad_kg, capacidad_m3,
                       largo_util_cm, ancho_util_cm, alto_util_cm)
VALUES
    ('GHTR-88', 'Hyundai',       'HD78',       'operativo',     3500, 18, 430, 200, 210),
    ('JKLP-41', 'Mercedes-Benz', 'Accelo 1016','operativo',     5000, 24, 520, 220, 220),
    ('RSTV-62', 'Ford',          'Cargo 1119', 'operativo',     6500, 30, 620, 230, 230),
    ('WXYZ-19', 'JAC',           'HFC1035',    'operativo',     2800, 14, 340, 190, 200),
    ('BCDF-73', 'Chevrolet',     'NPR 715',    'mantenimiento', 4200, 20, 470, 210, 210)
ON CONFLICT (patente) DO NOTHING;

-- A los que ya existan sin capacidad, dejarlos al menos con dimensiones
-- cargadas es tarea de la administracion. Esta consulta los lista:
--
--   SELECT patente FROM "VialNex".vehiculos
--    WHERE capacidad_kg IS NULL OR largo_util_cm IS NULL;

-- ---------------------------------------------------------------------
-- 5. Permisos
-- ---------------------------------------------------------------------
--
-- La API solo LEE vehiculos: los crea y edita la administracion. Dar
-- UPDATE seria dar permiso para algo que la API no hace.

GRANT SELECT ON vehiculos TO vialnex_api;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vialnex_lector') THEN
        GRANT SELECT ON vehiculos TO vialnex_lector;
        RAISE NOTICE 'Lectura de vehiculos dada a vialnex_lector';
    ELSE
        RAISE NOTICE 'vialnex_lector no existe: se omite';
    END IF;
END $$;

-- ---------------------------------------------------------------------
-- 6. Comprobacion
-- ---------------------------------------------------------------------

DO $$
DECLARE n INT; n_oper INT; n_cap INT;
BEGIN
    SELECT count(*) INTO n FROM information_schema.columns
     WHERE table_schema = 'VialNex' AND table_name = 'ordenes'
       AND column_name IN ('asignada_a','asignada_en','asignada_por','vehiculo_carga_id');
    IF n <> 4 THEN RAISE EXCEPTION 'Faltan columnas en ordenes (hay %)', n; END IF;

    SELECT count(*) INTO n FROM information_schema.columns
     WHERE table_schema = 'VialNex' AND table_name = 'vehiculos'
       AND column_name IN ('largo_util_cm','ancho_util_cm','alto_util_cm');
    IF n <> 3 THEN RAISE EXCEPTION 'Faltan dimensiones en vehiculos (hay %)', n; END IF;

    SELECT count(*) INTO n_oper FROM vehiculos WHERE estado = 'operativo';
    SELECT count(*) INTO n_cap  FROM vehiculos
     WHERE estado = 'operativo' AND capacidad_kg IS NOT NULL;

    IF n_oper = 0 THEN
        RAISE EXCEPTION 'No hay vehiculos operativos: la carga quedaria bloqueada';
    END IF;

    RAISE NOTICE '---';
    RAISE NOTICE 'ordenes: asignada_a, asignada_en, asignada_por, vehiculo_carga_id';
    RAISE NOTICE 'vehiculos: largo_util_cm, ancho_util_cm, alto_util_cm';
    RAISE NOTICE 'vehiculos operativos: % (con capacidad_kg: %)', n_oper, n_cap;
    IF n_cap < n_oper THEN
        RAISE NOTICE 'OJO: hay operativos sin capacidad_kg. En esos la API no valida peso.';
    END IF;
    RAISE NOTICE 'Ahora si, desplegar la API.';
END $$;

COMMIT;

-- =====================================================================
-- Para verlo despues:
--
--   SELECT patente, capacidad_kg, capacidad_m3,
--          largo_util_cm, ancho_util_cm, alto_util_cm, estado
--     FROM "VialNex".vehiculos ORDER BY patente;
--
--   SELECT o.codigo, o.estado, a.nombre AS asignada_a, v.patente
--     FROM "VialNex".ordenes o
--     LEFT JOIN "VialNex".usuarios  a ON a.id = o.asignada_a
--     LEFT JOIN "VialNex".vehiculos v ON v.id = o.vehiculo_carga_id
--    ORDER BY o.codigo;
-- =====================================================================
