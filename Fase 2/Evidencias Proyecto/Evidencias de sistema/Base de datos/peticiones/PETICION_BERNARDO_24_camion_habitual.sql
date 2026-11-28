-- =====================================================================
-- vialNex · 24 · El camion habitual de cada conductor
-- =====================================================================
--
--   sudo -u postgres psql -d vialnex -v ON_ERROR_STOP=1 < PETICION_BERNARDO_24_camion_habitual.sql
--
-- Una columna nueva en 'personal'. No toca datos ni funciones.
--
-- ---------------------------------------------------------------------
-- POR QUE
-- ---------------------------------------------------------------------
-- Al crear una ruta hay que elegir conductor y camion, y en la practica
-- cada conductor maneja casi siempre el mismo. Hoy el despachador los
-- elige de cero todos los dias, y equivocarse es facil: los camiones se
-- distinguen por patente.
--
-- Esta columna guarda cual suele llevar, para PROPONERLO al crear la
-- ruta. No decide nada:
--
--   * la ruta sigue guardando su propio vehiculo_id, que es el que vale
--   * un conductor puede salir en otro camion cualquier dia, sin tocar
--     esto
--   * borrar esta columna solo haria que el despachador tenga que
--     elegir a mano otra vez
--
-- Se eligio una columna en 'personal' y no una tabla de asignaciones
-- porque no hay historia que guardar: la historia de quien manejo que
-- camion ya esta en 'rutas'. Una tabla aparte seria el mismo dato dos
-- veces, con la posibilidad de que digan cosas distintas.
--
-- Es NULL por omision: un conductor sin camion habitual es normal y la
-- pantalla simplemente no propone ninguno.
-- =====================================================================

BEGIN;

SET search_path TO "VialNex", public;

ALTER TABLE personal
  ADD COLUMN IF NOT EXISTS vehiculo_habitual_id bigint
    REFERENCES vehiculos(id);

COMMENT ON COLUMN personal.vehiculo_habitual_id IS
  'El camion que suele llevar. Solo se usa para proponerlo al crear la '
  'ruta; el vehiculo que vale es rutas.vehiculo_id.';

-- La API necesita escribir la ficha: hoy solo lee.
--
-- No hace falta permiso sobre ninguna secuencia: 'personal.id' es
-- GENERATED ALWAYS AS IDENTITY, y una columna identity la resuelve el
-- propio INSERT. (Una columna serial si habria necesitado el GRANT.)
GRANT SELECT, INSERT, UPDATE ON "VialNex".personal TO vialnex_api;

-- ---------------------------------------------------------------------
-- Comprobacion
-- ---------------------------------------------------------------------

DO $$
DECLARE fila RECORD;
BEGIN
    RAISE NOTICE '--- columnas de personal ---';
    FOR fila IN
        SELECT column_name, data_type, is_nullable
          FROM information_schema.columns
         WHERE table_schema = 'VialNex' AND table_name = 'personal'
         ORDER BY ordinal_position
    LOOP
        RAISE NOTICE '  % | % | nulo: %',
            rpad(fila.column_name, 22), rpad(fila.data_type, 20), fila.is_nullable;
    END LOOP;

    RAISE NOTICE '--- permisos de vialnex_api sobre personal ---';
    RAISE NOTICE '  SELECT % | INSERT % | UPDATE %',
        has_table_privilege('vialnex_api', '"VialNex".personal', 'SELECT'),
        has_table_privilege('vialnex_api', '"VialNex".personal', 'INSERT'),
        has_table_privilege('vialnex_api', '"VialNex".personal', 'UPDATE');
END $$;

COMMIT;

-- =====================================================================
-- NOTA SOBRE EL RUT
-- =====================================================================
-- 'personal.rut' y 'usuarios.rut' son el mismo dato en dos tablas, los
-- dos con restriccion unica. Se decidio que manda el de 'usuarios': la
-- API copia el RUT de la cuenta al crear la ficha y no lo deja editar
-- por separado, para que no puedan terminar diciendo cosas distintas.
--
-- Si mas adelante se quiere que la base lo garantice en vez de la API,
-- la forma seria quitar 'personal.rut' y leerlo siempre por el join con
-- 'usuarios'. Eso ya es una decision de modelo y no la toma la API.
-- =====================================================================
