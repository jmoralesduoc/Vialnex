-- ---------------------------------------------------------------------
-- vialNex | Peticion 27: proveedores e indisponibilidad de vehiculos
-- ---------------------------------------------------------------------
--
-- Para Bernardo. Lo necesita la web: hoy la pantalla "Disponibilidad y
-- documentos" y la columna "Proveedor" de Flota guardan todo en memoria
-- del navegador y se pierde al recargar.
--
-- Los vencimientos de documentos NO van aqui: ya existen, los maneja el
-- modulo documentacion-vehicular de la API.
--
-- Dos cosas que faltan:
--
--   1. De quien es cada camion. La flota es externa: los camiones son de
--      transportistas, y cuando a uno se le vence un documento hay que
--      saber a quien llamar.
--
--   2. Cuando un camion no puede salir. El proveedor avisa "este camion
--      esta en mantencion hasta el jueves", y despacho tiene que verlo
--      antes de planificar la ruta, no despues.
--
-- Ejecutar completo, de una vez. Si algo falla, no se aplica nada.
-- ---------------------------------------------------------------------

BEGIN;

SET search_path TO "VialNex";

-- ---------------------------------------------------------------------
-- 1. Proveedores
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS proveedores (
    id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre      varchar(150) NOT NULL,
    contacto    varchar(150) NOT NULL DEFAULT '',
    correo      varchar(255) NOT NULL DEFAULT '',
    telefono    varchar(40)  NOT NULL DEFAULT '',
    activo      boolean      NOT NULL DEFAULT true,
    creado_en   timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT proveedores_nombre_no_vacio CHECK (btrim(nombre) <> ''),
    -- Si hay correo, que parezca un correo. Vacio se acepta: a algunos
    -- proveedores solo se les llama por telefono.
    CONSTRAINT proveedores_correo_valido
        CHECK (correo = '' OR correo ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
);

CREATE UNIQUE INDEX IF NOT EXISTS proveedores_nombre_unico
    ON proveedores (lower(btrim(nombre)));

COMMENT ON TABLE proveedores IS
  'Transportistas duenos de los camiones. La flota de vialNex es externa.';

-- ---------------------------------------------------------------------
-- 2. El camion y su proveedor
-- ---------------------------------------------------------------------

ALTER TABLE vehiculos
  ADD COLUMN IF NOT EXISTS proveedor_id integer
    REFERENCES proveedores(id);

COMMENT ON COLUMN vehiculos.proveedor_id IS
  'De quien es el camion. Puede ser null: los propios no tienen proveedor.';

CREATE INDEX IF NOT EXISTS vehiculos_proveedor_idx
    ON vehiculos (proveedor_id) WHERE proveedor_id IS NOT NULL;

-- ---------------------------------------------------------------------
-- 3. Avisos enviados al proveedor
-- ---------------------------------------------------------------------
--
-- La web no envia correos por si sola: abre el correo o WhatsApp con el
-- mensaje ya escrito. Asi que esto registra que alguien abrio el aviso,
-- no que el proveedor lo haya recibido. El nombre de la tabla lo dice.

CREATE TABLE IF NOT EXISTS avisos_proveedor_abiertos (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    proveedor_id  integer     NOT NULL REFERENCES proveedores(id),
    medio         varchar(20) NOT NULL,
    documentos    integer     NOT NULL DEFAULT 0,
    abierto_por   integer     REFERENCES usuarios(id),
    abierto_en    timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT avisos_medio_valido CHECK (medio IN ('correo', 'whatsapp')),
    CONSTRAINT avisos_documentos_no_negativo CHECK (documentos >= 0)
);

CREATE INDEX IF NOT EXISTS avisos_proveedor_idx
    ON avisos_proveedor_abiertos (proveedor_id, abierto_en DESC);

-- ---------------------------------------------------------------------
-- 4. Indisponibilidad del camion
-- ---------------------------------------------------------------------
--
-- 'hasta IS NULL' significa que sigue vigente. No se guarda un campo
-- 'estado' aparte: dos fuentes para el mismo hecho terminan siempre en
-- una contradiccion, y la fecha ya lo dice todo.

CREATE TABLE IF NOT EXISTS indisponibilidades_vehiculo (
    id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    vehiculo_id       integer     NOT NULL REFERENCES vehiculos(id),
    motivo            varchar(30) NOT NULL,
    detalle           varchar(500) NOT NULL DEFAULT '',
    desde             date        NOT NULL,
    regreso_estimado  date,
    hasta             date,
    registrada_por    integer     REFERENCES usuarios(id),
    resuelta_por      integer     REFERENCES usuarios(id),
    creado_en         timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT indisp_motivo_valido CHECK (motivo IN
        ('falla_mecanica', 'mantencion_proveedor', 'documentos', 'otro')),
    CONSTRAINT indisp_hasta_despues CHECK (hasta IS NULL OR hasta >= desde),
    CONSTRAINT indisp_regreso_despues
        CHECK (regreso_estimado IS NULL OR regreso_estimado >= desde),
    -- Si se resolvio, consta quien y cuando; las dos cosas o ninguna.
    CONSTRAINT indisp_resolucion_completa
        CHECK ((hasta IS NULL) = (resuelta_por IS NULL))
);

-- Un camion no puede tener dos indisponibilidades vigentes a la vez.
CREATE UNIQUE INDEX IF NOT EXISTS indisp_una_vigente_por_vehiculo
    ON indisponibilidades_vehiculo (vehiculo_id) WHERE hasta IS NULL;

CREATE INDEX IF NOT EXISTS indisp_vehiculo_idx
    ON indisponibilidades_vehiculo (vehiculo_id, desde DESC);

COMMENT ON COLUMN indisponibilidades_vehiculo.regreso_estimado IS
  'Cuando dice el proveedor que vuelve. Solo orienta: no cierra nada.';
COMMENT ON COLUMN indisponibilidades_vehiculo.hasta IS
  'Null mientras siga sin poder salir. Con fecha, esta resuelta.';

-- ---------------------------------------------------------------------
-- 5. Vista: que camiones no pueden salir hoy
-- ---------------------------------------------------------------------

CREATE OR REPLACE VIEW v_vehiculos_no_disponibles AS
SELECT v.id            AS vehiculo_id,
       v.patente,
       i.id            AS indisponibilidad_id,
       i.motivo,
       i.detalle,
       i.desde,
       i.regreso_estimado
  FROM vehiculos v
  JOIN indisponibilidades_vehiculo i ON i.vehiculo_id = v.id
 WHERE i.hasta IS NULL
   AND i.desde <= current_date;

COMMENT ON VIEW v_vehiculos_no_disponibles IS
  'Camiones con una indisponibilidad vigente y ya empezada. Despacho la '
  'consulta antes de armar una ruta.';

-- ---------------------------------------------------------------------
-- 6. Permisos de la API
-- ---------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE ON "VialNex".proveedores                 TO vialnex_api;
GRANT SELECT, INSERT         ON "VialNex".avisos_proveedor_abiertos   TO vialnex_api;
GRANT SELECT, INSERT, UPDATE ON "VialNex".indisponibilidades_vehiculo TO vialnex_api;
GRANT SELECT                 ON "VialNex".v_vehiculos_no_disponibles  TO vialnex_api;
GRANT UPDATE (proveedor_id)  ON "VialNex".vehiculos                   TO vialnex_api;

-- Las tres tablas usan GENERATED ALWAYS AS IDENTITY, asi que el INSERT
-- resuelve el id por su cuenta y no hace falta permiso sobre ninguna
-- secuencia. (Con 'serial' si habria hecho falta.)

-- ---------------------------------------------------------------------
-- 7. Comprobacion
-- ---------------------------------------------------------------------

DO $$
DECLARE fila RECORD;
BEGIN
    RAISE NOTICE '--- tablas ---';
    FOR fila IN
        SELECT t.nombre,
               to_regclass('"VialNex".' || t.nombre) IS NOT NULL AS existe,
               has_table_privilege('vialnex_api', '"VialNex".' || t.nombre, 'SELECT') AS lee,
               has_table_privilege('vialnex_api', '"VialNex".' || t.nombre, 'INSERT') AS escribe
          FROM (VALUES ('proveedores'),
                       ('avisos_proveedor_abiertos'),
                       ('indisponibilidades_vehiculo')) AS t(nombre)
    LOOP
        RAISE NOTICE '  % | existe % | SELECT % | INSERT %',
            rpad(fila.nombre, 30), fila.existe, fila.lee, fila.escribe;
    END LOOP;

    RAISE NOTICE '--- columna nueva ---';
    RAISE NOTICE '  vehiculos.proveedor_id existe: %',
        EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'VialNex' AND table_name = 'vehiculos'
                   AND column_name = 'proveedor_id');

    RAISE NOTICE '--- vista ---';
    RAISE NOTICE '  v_vehiculos_no_disponibles existe: %',
        to_regclass('"VialNex".v_vehiculos_no_disponibles') IS NOT NULL;
END $$;

COMMIT;

-- ---------------------------------------------------------------------
-- Datos de partida (opcional)
-- ---------------------------------------------------------------------
--
-- Si quieren probar sin esperar a que alguien cargue proveedores desde
-- la web, descomentar. Son nombres de ejemplo, cambiarlos por los
-- reales antes de la presentacion.
--
-- INSERT INTO "VialNex".proveedores (nombre, contacto, correo, telefono)
-- VALUES ('Transportes del Norte', 'Ana Perez', 'ana@ejemplo.cl', '+56 9 1111 1111'),
--        ('Fletes Santiago',       'Luis Rojas', 'luis@ejemplo.cl', '+56 9 2222 2222')
-- ON CONFLICT DO NOTHING;
