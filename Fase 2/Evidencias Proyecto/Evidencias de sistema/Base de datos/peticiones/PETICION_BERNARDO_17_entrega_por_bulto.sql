-- =====================================================================
-- vialNex · 17 · Entrega por bulto y reposicion automatica
-- =====================================================================
--
--   sudo -u postgres psql -d vialnex < PETICION_BERNARDO_17_entrega_por_bulto.sql
--
-- ---------------------------------------------------------------------
-- QUE RESUELVE
-- ---------------------------------------------------------------------
-- Hoy la entrega es todo o nada por parada: 'entregada' o 'fallida'.
-- Falta el caso real intermedio —el cliente recibe dos de tres bultos y
-- el tercero vuelve— y falta que el camion se vaya liberando a medida
-- que entrega, en vez de quedar ocupado hasta que cierre la orden.
--
-- ---------------------------------------------------------------------
-- LO QUE **NO** SE TOCA, Y POR QUE
-- ---------------------------------------------------------------------
-- No se modifica 'registrar_entrega'. La funcion nueva la LLAMA, asi que
-- todas sus validaciones siguen rigiendo tal cual: ruta en ejecucion,
-- conductor asignado con rol transporte, foto obligatoria, firma en la
-- exitosa, motivo valido en la fallida, parada sin entrega previa.
--
-- No se modifica 'posiciones'. El disparador vn_posicion_protegida
-- rechaza cualquier UPDATE sobre una posicion que ya tenga eventos o
-- cuya orden no este en 'en_bodega', y en la entrega se cumplen las dos
-- cosas. Marcar ahi el resultado obligaria a debilitar esa proteccion:
-- justamente lo que impide que una carga confirmada se altere despues.
--
-- Por eso el resultado por bulto va en tabla propia, colgando de la
-- entrega. Queda simetrico con lo que ya existe: 'eventos_carga'
-- registra que paso con cada bulto AL CARGAR; 'entregas_bultos'
-- registra que paso AL ENTREGAR. Mismo patron, los dos inmutables.
--
-- No se agrega 'parcial' a entregas.resultado. La tabla 'cargos' apunta
-- a entregas(id), o sea alimenta la facturacion: un valor nuevo ahi
-- puede cambiar que se cobra. El viaje a esa direccion se hizo o no se
-- hizo —eso es lo que la entrega representa— y la parcialidad se lee
-- del detalle por bulto.
--
-- ---------------------------------------------------------------------
-- COMO QUEDAN LAS CUENTAS
-- ---------------------------------------------------------------------
-- Camion ocupado  = bultos en 'cargada' de las ordenes con ese
--                   vehiculo_carga_id que todavia no aparecen en
--                   entregas_bultos. Baja con cada entrega.
-- Orden terminada = no le queda ningun bulto arriba del camion.
-- Con observaciones = termino y ademas hubo algun bulto devuelto.
--                   No es un estado: se deduce. Un estado que hay que
--                   acordarse de poner es un estado que algun dia va a
--                   quedar mal.
-- =====================================================================

BEGIN;

SET search_path TO "VialNex", public;

-- ---------------------------------------------------------------------
-- 1 · El estado donde espera la reposicion
-- ---------------------------------------------------------------------
-- La orden de reposicion se crea sola para que el bulto devuelto no se
-- pierda, pero NO puede nacer en 'en_bodega': ahi aparecria en la lista
-- del bodeguero como trabajo normal y habria salido de nuevo sin que
-- nadie lo autorice. Nace en 'por_revisar' y administracion decide:
-- a 'en_bodega' para reintentar, o a 'cancelada' si se anula.
--
-- Se verifico contra validar_integridad_bodega(): sus tres reglas de
-- estado miran 'carga_confirmada', 'carga_parcial', 'en_ruta' y
-- 'cerrada'. 'por_revisar' no entra en ninguna, asi que una orden en
-- ese estado con posiciones pendientes es valida sin tocar la funcion.
--
-- Tampoco entra en vn_orden_cerrada_con_vehiculo ni en
-- vn_orden_despachada_con_vehiculo, que es lo correcto: una reposicion
-- todavia no tiene camion asignado.

ALTER TABLE ordenes DROP CONSTRAINT IF EXISTS vn_orden_estado;

ALTER TABLE ordenes ADD CONSTRAINT vn_orden_estado
  CHECK (estado IN ('en_bodega', 'carga_confirmada', 'carga_parcial',
                    'en_ruta', 'cerrada', 'cancelada', 'por_revisar'));

-- ---------------------------------------------------------------------
-- 2 · El resultado de cada bulto
-- ---------------------------------------------------------------------
-- UNIQUE sobre posicion_id y no sobre (entrega_id, posicion_id): un
-- bulto se resuelve UNA vez en toda su vida. Si vuelve y despues se
-- reintenta, el reintento ocurre sobre la posicion NUEVA de la orden de
-- reposicion, que es otra fila. Asi, dos entregas no pueden reclamar el
-- mismo bulto ni por error de la aplicacion ni por un reintento de red.

CREATE TABLE IF NOT EXISTS entregas_bultos (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    entrega_id  bigint      NOT NULL REFERENCES entregas(id),
    posicion_id bigint      NOT NULL REFERENCES posiciones(id),
    resultado   varchar(20) NOT NULL,
    motivo_id   bigint      REFERENCES motivos_entrega_fallida(id),

    CONSTRAINT vn_entrega_bulto_unico UNIQUE (posicion_id),

    CONSTRAINT vn_entrega_bulto_resultado
      CHECK (resultado IN ('entregada', 'devuelta')),

    -- Mismo criterio que entregas_check: el motivo acompaña al fracaso
    -- y estorba en el exito. Aca el motivo es del BULTO, no de la
    -- parada: dos bultos pueden volver por razones distintas.
    CONSTRAINT vn_entrega_bulto_motivo
      CHECK ((resultado = 'devuelta'  AND motivo_id IS NOT NULL) OR
             (resultado = 'entregada' AND motivo_id IS NULL))
);

CREATE INDEX IF NOT EXISTS ix_entregas_bultos_entrega
    ON entregas_bultos (entrega_id);

COMMENT ON TABLE entregas_bultos IS
  'Que paso con cada bulto en una entrega. Inmutable, como eventos_carga.';

-- ---------------------------------------------------------------------
-- 3 · Inmutable, igual que la entrega y que el evento de carga
-- ---------------------------------------------------------------------
-- Si esto se pudiera editar, se podria cambiar a posteriori que se
-- entrego y que volvio —y de ahi cuelga la reposicion y, por 'cargos',
-- la facturacion. Se corrige registrando un hecho nuevo, no borrando
-- el anterior.

CREATE OR REPLACE FUNCTION proteger_entrega_bulto()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION
      'El resultado de un bulto no se modifica ni se elimina';
END;
$$;

DROP TRIGGER IF EXISTS vn_entrega_bulto_inmutable ON entregas_bultos;

CREATE TRIGGER vn_entrega_bulto_inmutable
    BEFORE UPDATE OR DELETE ON entregas_bultos
    FOR EACH ROW EXECUTE FUNCTION proteger_entrega_bulto();

-- ---------------------------------------------------------------------
-- 4 · La entrega con detalle
-- ---------------------------------------------------------------------
-- Envuelve a registrar_entrega. Primero la llama —ahi se validan la
-- ruta, el conductor, la foto, la firma y el motivo—, y recien despues
-- aplica el detalle. Si la entrega no es valida, nada de lo de abajo
-- llega a ejecutarse.
--
-- p_bultos viaja como jsonb:
--
--   [{"posicion_id": 5, "resultado": "entregada"},
--    {"posicion_id": 6, "resultado": "devuelta", "motivo_id": 4}]
--
-- Se puede omitir. Sin lista, el detalle se deduce del resultado de la
-- parada: 'entregada' marca todos los bultos entregados, 'fallida' los
-- marca todos devueltos con el motivo de la parada. Eso deja el caso
-- simple —la entrega que sale bien— sin trabajo extra para la
-- aplicacion, que es la mayoria de las veces.

CREATE OR REPLACE FUNCTION registrar_entrega_detalle(
    p_parada      bigint,
    p_usuario     bigint,
    p_resultado   text,
    p_foto        text,
    p_firma       text,
    p_motivo      bigint DEFAULT NULL,
    p_observacion text   DEFAULT NULL,
    p_bultos      jsonb  DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
    v_entrega    bigint;
    v_guia       bigint;
    v_orden      bigint;
    v_codigo     text;
    v_a_bordo    bigint;
    v_devueltos  bigint;
    v_reposicion bigint;
    v_entregados bigint;
BEGIN
    -- 1. La entrega, con todas las validaciones que ya existian.
    v_entrega := registrar_entrega(
        p_parada, p_usuario, p_resultado, p_foto, p_firma,
        p_motivo, p_observacion);

    SELECT pr.guia_id, g.orden_id, o.codigo
      INTO v_guia, v_orden, v_codigo
      FROM paradas_ruta pr
      JOIN guias   g ON g.id = pr.guia_id
      JOIN ordenes o ON o.id = g.orden_id
     WHERE pr.id = p_parada;

    -- 2. El detalle. Sin lista, se deduce del resultado de la parada.
    IF p_bultos IS NULL THEN
        INSERT INTO entregas_bultos (entrega_id, posicion_id, resultado, motivo_id)
        SELECT v_entrega, p.id,
               CASE WHEN p_resultado = 'entregada' THEN 'entregada' ELSE 'devuelta' END,
               CASE WHEN p_resultado = 'entregada' THEN NULL ELSE p_motivo END
          FROM posiciones p
         WHERE p.guia_id = v_guia
           AND p.estado  = 'cargada'
           AND NOT EXISTS (SELECT 1 FROM entregas_bultos eb WHERE eb.posicion_id = p.id);
    ELSE
        -- Cada bulto de la lista tiene que ser de esta guia y haber
        -- subido al camion. Un bulto excluido en bodega por falta de
        -- stock nunca viajo: decir que se entrego seria mentira, y
        -- decir que se devolvio tambien.
        IF EXISTS (
            SELECT 1
              FROM jsonb_array_elements(p_bultos) b
              LEFT JOIN posiciones p
                     ON p.id = (b->>'posicion_id')::bigint
                    AND p.guia_id = v_guia
                    AND p.estado = 'cargada'
             WHERE p.id IS NULL)
        THEN
            RAISE EXCEPTION
              'Hay bultos que no pertenecen a esta parada o que no se cargaron';
        END IF;

        INSERT INTO entregas_bultos (entrega_id, posicion_id, resultado, motivo_id)
        SELECT v_entrega,
               (b->>'posicion_id')::bigint,
               b->>'resultado',
               (b->>'motivo_id')::bigint
          FROM jsonb_array_elements(p_bultos) b;

        -- Ningun bulto de la parada puede quedar sin respuesta: el
        -- camion se va y alguien tiene que saber donde quedo cada uno.
        SELECT count(*) INTO v_a_bordo
          FROM posiciones p
         WHERE p.guia_id = v_guia
           AND p.estado  = 'cargada'
           AND NOT EXISTS (SELECT 1 FROM entregas_bultos eb WHERE eb.posicion_id = p.id);

        IF v_a_bordo > 0 THEN
            RAISE EXCEPTION
              'Quedan % bultos de esta parada sin indicar si se entregaron o volvieron',
              v_a_bordo;
        END IF;
    END IF;

    -- 3. ¿Le queda algo a la orden arriba del camion?
    --    Una orden puede tener varias guias, o sea varias paradas. Se
    --    cierra cuando la ultima se resolvio, no en la primera.
    SELECT count(*) INTO v_a_bordo
      FROM posiciones p
     WHERE p.orden_id = v_orden
       AND p.estado   = 'cargada'
       AND NOT EXISTS (SELECT 1 FROM entregas_bultos eb WHERE eb.posicion_id = p.id);

    IF v_a_bordo > 0 THEN
        RETURN jsonb_build_object(
            'entrega_id',  v_entrega,
            'orden',       v_codigo,
            'orden_cerrada', false,
            'bultos_a_bordo', v_a_bordo);
    END IF;

    -- 4. Se termino. El cierre pasa validar_integridad_bodega sin
    --    ayuda: las posiciones siguen en 'cargada' —no las tocamos— y
    --    carga_confirmada_en ya estaba puesto desde bodega.
    UPDATE ordenes
       SET estado = 'cerrada'
     WHERE id = v_orden
       AND estado = 'en_ruta';

    SELECT count(*) FILTER (WHERE eb.resultado = 'devuelta'),
           count(*) FILTER (WHERE eb.resultado = 'entregada')
      INTO v_devueltos, v_entregados
      FROM entregas_bultos eb
      JOIN posiciones p ON p.id = eb.posicion_id
     WHERE p.orden_id = v_orden;

    -- 5. Si volvio algo, la reposicion. Una sola por orden, que es lo
    --    que impone vn_una_reposicion: si vuelven tres bultos de dos
    --    paradas distintas, los tres van a la misma.
    IF v_devueltos > 0 THEN
        INSERT INTO ordenes (codigo, creada_por, estado, orden_origen_id, observaciones)
        SELECT left(o.codigo || '-R', 30), p_usuario, 'por_revisar', o.id,
               'Reposicion automatica: ' || v_devueltos || ' bulto(s) devuelto(s)'
          FROM ordenes o
         WHERE o.id = v_orden
        RETURNING id INTO v_reposicion;

        -- Una guia nueva por cada guia que tuvo devoluciones. El numero
        -- se deriva del original.
        --
        --   >>> A RESOLVER CON EL NEGOCIO: si el numero de guia es un
        --   folio del SII, no puede inventarse; tiene que salir de la
        --   correlativa. Esto sirve para la maqueta.
        --
        -- venta_id se copia del original porque validar_integridad_bodega
        -- exige que g.venta_id coincida con el detalle_ventas de cada
        -- posicion. Cambiarlo rompe la primera de sus tres reglas.
        INSERT INTO guias (numero, orden_id, venta_id)
        SELECT left(g.numero || '-R', 40), v_reposicion, g.venta_id
          FROM guias g
         WHERE g.orden_id = v_orden
           AND EXISTS (
               SELECT 1 FROM posiciones p
                 JOIN entregas_bultos eb ON eb.posicion_id = p.id
                WHERE p.guia_id = g.id AND eb.resultado = 'devuelta');

        -- El bulto vuelve con su misma etiqueta fisica, asi que se
        -- copia el codigo de barras: cuando se reintente, el bodeguero
        -- escanea exactamente la misma. El unique es (orden_id,
        -- codigo_barras), asi que repetirlo en otra orden no choca.
        INSERT INTO posiciones (orden_id, guia_id, detalle_venta_id,
                                codigo_barras, cantidad_bultos, estado, observaciones)
        SELECT v_reposicion, ng.id, p.detalle_venta_id,
               p.codigo_barras, p.cantidad_bultos, 'pendiente',
               'Devuelto: ' || m.nombre
          FROM posiciones p
          JOIN entregas_bultos eb ON eb.posicion_id = p.id
          JOIN motivos_entrega_fallida m ON m.id = eb.motivo_id
          JOIN guias og ON og.id = p.guia_id
          JOIN guias ng ON ng.orden_id = v_reposicion
                       AND ng.numero = left(og.numero || '-R', 40)
         WHERE p.orden_id = v_orden
           AND eb.resultado = 'devuelta';
    END IF;

    RETURN jsonb_build_object(
        'entrega_id',       v_entrega,
        'orden',            v_codigo,
        'orden_cerrada',    true,
        'bultos_entregados', v_entregados,
        'bultos_devueltos',  v_devueltos,
        'con_observaciones', v_devueltos > 0,
        'reposicion_id',     v_reposicion);
END;
$$;

-- ---------------------------------------------------------------------
-- 5 · Cuanto lleva encima cada camion
-- ---------------------------------------------------------------------
-- Vista y no columna: una bandera 'disponible' hay que apagarla y
-- encenderla desde cada camino que termina una orden —entrega normal,
-- cancelacion, carga parcial, cambio de camion—, y el dia que uno se
-- olvide el camion queda ocupado para siempre sin que nadie sepa por
-- que. Esto no se puede desincronizar porque no guarda nada.

CREATE OR REPLACE VIEW vw_carga_vehiculo AS
SELECT v.id            AS vehiculo_id,
       v.patente,
       v.estado        AS estado_vehiculo,
       v.capacidad_kg,
       v.capacidad_m3,
       -- El FILTER no es decorativo. Sin el, una orden ya entregada
       -- seguiria contando: o.vehiculo_carga_id no se borra nunca
       -- —es historia, dice que camion la llevo— asi que el join la
       -- trae igual. Lo que decide si pesa es que le queden bultos.
       count(DISTINCT o.id) FILTER (WHERE p.id IS NOT NULL) AS ordenes_a_bordo,
       -- d.cantidad, no p.cantidad_bultos: es la misma multiplicacion
       -- que hace la API al validar la capacidad en bodega. Si aca se
       -- usara la otra, la vista y el telefono dirian pesos distintos
       -- del mismo camion y nadie sabria cual creer.
       coalesce(sum(d.peso_kg * d.cantidad), 0)             AS peso_kg,
       string_agg(DISTINCT o.codigo, ', ') FILTER (WHERE p.id IS NOT NULL) AS codigos
  FROM vehiculos v
  LEFT JOIN ordenes o
         ON o.vehiculo_carga_id = v.id
  LEFT JOIN posiciones p
         ON p.orden_id = o.id
        AND p.estado   = 'cargada'
        AND NOT EXISTS (SELECT 1 FROM entregas_bultos eb WHERE eb.posicion_id = p.id)
  LEFT JOIN detalle_ventas d
         ON d.id = p.detalle_venta_id
 GROUP BY v.id, v.patente, v.estado, v.capacidad_kg, v.capacidad_m3;

COMMENT ON VIEW vw_carga_vehiculo IS
  'Que lleva encima cada camion ahora. Baja con cada bulto entregado.';

-- ---------------------------------------------------------------------
-- 6 · Permisos
-- ---------------------------------------------------------------------

GRANT SELECT, INSERT                 ON entregas_bultos   TO vialnex_api;
GRANT SELECT                         ON vw_carga_vehiculo TO vialnex_api;
GRANT EXECUTE ON FUNCTION registrar_entrega_detalle(
    bigint, bigint, text, text, text, bigint, text, jsonb) TO vialnex_api;

-- ---------------------------------------------------------------------
-- Comprobacion
-- ---------------------------------------------------------------------

DO $$
DECLARE fila RECORD;
BEGIN
    RAISE NOTICE '--- estados admitidos en ordenes ---';
    FOR fila IN
        SELECT pg_get_constraintdef(oid) AS def
          FROM pg_constraint
         WHERE conname = 'vn_orden_estado'
    LOOP
        RAISE NOTICE '%', fila.def;
    END LOOP;

    RAISE NOTICE '--- entregas_bultos ---';
    FOR fila IN
        SELECT column_name, data_type
          FROM information_schema.columns
         WHERE table_schema = 'VialNex' AND table_name = 'entregas_bultos'
         ORDER BY ordinal_position
    LOOP
        RAISE NOTICE '  % : %', rpad(fila.column_name, 14), fila.data_type;
    END LOOP;

    RAISE NOTICE '--- carga a bordo ---';
    FOR fila IN
        SELECT patente, ordenes_a_bordo, peso_kg, coalesce(codigos, '-') AS codigos
          FROM vw_carga_vehiculo ORDER BY patente
    LOOP
        RAISE NOTICE '  % | % ordenes | % kg | %',
            rpad(fila.patente, 10), fila.ordenes_a_bordo, fila.peso_kg, fila.codigos;
    END LOOP;
END $$;

COMMIT;

-- =====================================================================
-- DOS COSAS QUE HAY QUE MIRAR ANTES DE DARLO POR BUENO
-- =====================================================================
--
-- 1. La orden se cierra con 'estado = en_ruta' como condicion. Si en
--    la practica una orden puede llegar a entregarse sin haber pasado
--    por 'en_ruta', el UPDATE no hace nada y la orden queda abierta con
--    el camion ya vacio. Conviene confirmar quien y cuando pone
--    'en_ruta' antes de dar esto por cerrado.
--
-- 2. El numero de la guia de reposicion se deriva del original con '-R'.
--    Si ese numero es un folio tributario, esto no sirve en produccion:
--    tiene que venir de la correlativa del SII.
-- =====================================================================
