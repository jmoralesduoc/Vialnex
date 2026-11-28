-- =====================================================================
-- PETICIÓN 30 · Cancelar una orden de transporte
-- Para: Bernardo Rojas              Solicita: Javier Morales · 18-11-2026
--
-- Hoy no existe forma de cancelar una orden. El estado 'cancelada' ya
-- está permitido en ordenes, pero nada lo usa, y generar_orden_venta
-- deja escrito que «la cancelación/reemisión requiere su propio
-- proceso explícito». Este es ese proceso.
--
-- REGLAS (decididas por Javier el 18-11)
--   · Pueden cancelar despachador o administrador, activos y con web.
--   · Motivo obligatorio. Queda en el historial inmutable orden_estados,
--     columna observacion, como «Cancelada: <motivo>».
--   · Solo una orden en_bodega, sin ruta y con TODAS sus posiciones en
--     'pendiente' (nada escaneado, o todo revertido con «Corregir»).
--   · Una reposición (orden_origen_id no nulo) no se cancela: dejaría a
--     su orden original sin camino para recuperar lo faltante, y el
--     índice vn_una_reposicion impediría crear otra.
--   · La venta vuelve a quedar despachable: pasa de 'confirmada' a
--     'registrada' si ninguna otra orden viva la despacha. La orden
--     cancelada y su guía se conservan como historia.
--
-- QUÉ CAMBIA EN LA BASE
--   A. Función nueva cancelar_orden(p_orden, p_usuario, p_motivo).
--   B. auditar_estado_orden: guarda en observacion el texto que venga en
--      la variable de sesión vialnex.observacion (vacía = NULL, como hoy).
--   C. generar_orden_venta: al revisar si la venta ya tiene guía, ignora
--      las guías de órdenes canceladas. Sin esto, la venta del punto
--      anterior seguiría trabada.
--
-- B y C NO reescriben las funciones a ciegas. Toman la definición que
-- está viva en el servidor, cambian UNA línea exacta, y abortan si esa
-- línea no aparece exactamente una vez. Si alguien modificó la función
-- después del 22-10, el script se detiene sin tocar nada.
--
-- Correr el PASO 1 (solo lectura). Si está bien, el PASO 2 completo:
-- va en una transacción y se puede deshacer con ROLLBACK.
-- =====================================================================

SET search_path TO "VialNex", public;

-- ---------------------------------------------------------------------
-- PASO 1 · Revisión, no modifica nada
-- ---------------------------------------------------------------------
-- Cada línea a reemplazar debe aparecer 1 vez. Si alguna da 0 o más de
-- 1, NO correr el paso 2 y avisar a Javier.
SELECT 'auditar_estado_orden · columnas' AS que,
       (length(d) - length(replace(d, 'cambiado_por,origen)', '')))
         / length('cambiado_por,origen)') AS veces
  FROM (SELECT pg_get_functiondef('"VialNex".auditar_estado_orden()'::regprocedure) d) x
UNION ALL
SELECT 'auditar_estado_orden · valores',
       (length(d) - length(replace(d, '''transicion'' END);', '')))
         / length('''transicion'' END);')
  FROM (SELECT pg_get_functiondef('"VialNex".auditar_estado_orden()'::regprocedure) d) x
UNION ALL
SELECT 'generar_orden_venta · guía previa',
       (length(d) - length(replace(d,
          'IF EXISTS(SELECT 1 FROM "VialNex".guias WHERE venta_id=p_venta) THEN', '')))
         / length('IF EXISTS(SELECT 1 FROM "VialNex".guias WHERE venta_id=p_venta) THEN')
  FROM (SELECT pg_get_functiondef(
          '"VialNex".generar_orden_venta(bigint,bigint,text,jsonb)'::regprocedure) d) x;

-- Que no exista ya una cancelar_orden
SELECT count(*) AS ya_existe_cancelar_orden
  FROM pg_proc WHERE proname = 'cancelar_orden'
   AND pronamespace = '"VialNex"'::regnamespace;

-- ---------------------------------------------------------------------
-- PASO 2 · Aplicar
-- ---------------------------------------------------------------------
BEGIN;

-- B. Historial con observación --------------------------------------
DO $$
DECLARE d TEXT; n1 INT; n2 INT;
  a1 TEXT := 'cambiado_por,origen)';
  b1 TEXT := 'cambiado_por,origen,observacion)';
  a2 TEXT := '''transicion'' END);';
  b2 TEXT := '''transicion'' END,'
             || 'NULLIF(current_setting(''vialnex.observacion'',TRUE),''''));';
BEGIN
  d := pg_get_functiondef('"VialNex".auditar_estado_orden()'::regprocedure);
  n1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
  n2 := (length(d) - length(replace(d, a2, ''))) / length(a2);
  IF n1 <> 1 OR n2 <> 1 THEN
    RAISE EXCEPTION 'auditar_estado_orden no es la esperada (% / %). No se modifica.', n1, n2;
  END IF;
  EXECUTE replace(replace(d, a1, b1), a2, b2);
  RAISE NOTICE 'auditar_estado_orden: guarda la observación de sesión';
END $$;

-- C. La venta de una orden cancelada se puede volver a despachar -----
DO $$
DECLARE d TEXT; n INT;
  a TEXT := 'IF EXISTS(SELECT 1 FROM "VialNex".guias WHERE venta_id=p_venta) THEN';
  b TEXT := 'IF EXISTS(SELECT 1 FROM "VialNex".guias g JOIN "VialNex".ordenes o '
         || 'ON o.id=g.orden_id WHERE g.venta_id=p_venta AND o.estado<>''cancelada'') THEN';
BEGIN
  d := pg_get_functiondef(
         '"VialNex".generar_orden_venta(bigint,bigint,text,jsonb)'::regprocedure);
  n := (length(d) - length(replace(d, a, ''))) / length(a);
  IF n <> 1 THEN
    RAISE EXCEPTION 'generar_orden_venta no es la esperada (%). No se modifica.', n;
  END IF;
  EXECUTE replace(d, a, b);
  RAISE NOTICE 'generar_orden_venta: ignora guías de órdenes canceladas';
END $$;

-- A. La función nueva -------------------------------------------------
CREATE FUNCTION "VialNex".cancelar_orden(p_orden bigint, p_usuario bigint, p_motivo text)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE o "VialNex".ordenes%ROWTYPE;
 v_motivo TEXT := NULLIF(BTRIM(p_motivo), '');
BEGIN
 IF NOT EXISTS(SELECT 1 FROM "VialNex".usuarios u
   JOIN "VialNex".usuarios_roles ur ON ur.usuario_id=u.id
   JOIN "VialNex".roles r ON r.id=ur.rol_id
  WHERE u.id=p_usuario AND u.activo AND u.web
    AND r.nombre IN ('despachador','administrador')) THEN
  RAISE EXCEPTION 'Solo despacho o administración puede cancelar órdenes';
 END IF;
 IF v_motivo IS NULL THEN
  RAISE EXCEPTION 'Motivo de cancelación obligatorio'; END IF;
 IF length(v_motivo) > 500 THEN
  RAISE EXCEPTION 'Motivo de cancelación demasiado largo'; END IF;

 SELECT * INTO o FROM "VialNex".ordenes WHERE id=p_orden FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Orden inexistente'; END IF;
 IF o.estado = 'cancelada' THEN
  RAISE EXCEPTION 'La orden ya está cancelada'; END IF;
 IF o.orden_origen_id IS NOT NULL THEN
  RAISE EXCEPTION 'Una reposición no se cancela'; END IF;
 IF o.estado <> 'en_bodega' OR o.ruta_id IS NOT NULL THEN
  RAISE EXCEPTION 'Solo se cancela una orden en bodega y sin ruta'; END IF;
 IF EXISTS(SELECT 1 FROM "VialNex".posiciones
            WHERE orden_id=p_orden AND estado<>'pendiente') THEN
  RAISE EXCEPTION 'La orden tiene bultos escaneados: corregirlos antes de cancelar';
 END IF;

 -- Quién y por qué, para el disparador del historial
 PERFORM set_config('vialnex.usuario_id', p_usuario::text, TRUE);
 PERFORM set_config('vialnex.observacion', 'Cancelada: ' || v_motivo, TRUE);
 UPDATE "VialNex".ordenes SET estado='cancelada' WHERE id=p_orden;
 -- Se limpia para que no se cuele en otro cambio de la misma transacción
 PERFORM set_config('vialnex.observacion', '', TRUE);

 -- La venta vuelve a quedar despachable si ninguna orden viva la cubre
 UPDATE "VialNex".ventas v SET estado='registrada'
  WHERE v.estado='confirmada'
    AND v.id IN (SELECT venta_id FROM "VialNex".guias WHERE orden_id=p_orden)
    AND NOT EXISTS(SELECT 1 FROM "VialNex".guias g
                     JOIN "VialNex".ordenes o2 ON o2.id=g.orden_id
                    WHERE g.venta_id=v.id AND o2.estado<>'cancelada');
END;
$$;

ALTER FUNCTION "VialNex".cancelar_orden(bigint, bigint, text) OWNER TO vialnex;
-- La lección de la petición 28: sin este GRANT la API recibe
-- «permission denied» aunque la función exista.
GRANT EXECUTE ON FUNCTION "VialNex".cancelar_orden(bigint, bigint, text) TO vialnex_api;

-- Verificación antes de confirmar
SELECT has_function_privilege('vialnex_api',
         '"VialNex".cancelar_orden(bigint,bigint,text)', 'EXECUTE') AS api_puede_ejecutar,
       position('observacion' IN pg_get_functiondef(
         '"VialNex".auditar_estado_orden()'::regprocedure)) > 0 AS historial_con_observacion,
       position('cancelada' IN pg_get_functiondef(
         '"VialNex".generar_orden_venta(bigint,bigint,text,jsonb)'::regprocedure)) > 0 AS venta_reemitible;

COMMIT;      -- o ROLLBACK; si alguna columna da false

-- ---------------------------------------------------------------------
-- PRUEBA OPCIONAL, sin dejar rastro (todo dentro de ROLLBACK)
-- Reemplazar :orden por una orden en_bodega sin escanear y :usuario
-- por un despachador o administrador.
-- ---------------------------------------------------------------------
-- BEGIN;
-- SELECT "VialNex".cancelar_orden(:orden, :usuario, 'Prueba de cancelación');
-- SELECT estado FROM "VialNex".ordenes WHERE id = :orden;              -- cancelada
-- SELECT estado, observacion FROM "VialNex".orden_estados
--  WHERE orden_id = :orden ORDER BY id DESC LIMIT 1;                  -- con el motivo
-- SELECT v.id, v.estado FROM "VialNex".ventas v
--   JOIN "VialNex".guias g ON g.venta_id = v.id WHERE g.orden_id = :orden;  -- registrada
-- ROLLBACK;
