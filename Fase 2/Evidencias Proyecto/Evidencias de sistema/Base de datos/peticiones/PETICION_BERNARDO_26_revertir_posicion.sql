-- =====================================================================
-- vialNex · 26 · Corregir una posicion ya marcada en bodega, con nota
-- =====================================================================
--
--   sudo -u postgres psql -d vialnex -v ON_ERROR_STOP=1 < PETICION_BERNARDO_26_revertir_posicion.sql
--
-- Una funcion nueva y un cambio en el trigger que protege 'posiciones'.
-- No toca datos.
--
-- ---------------------------------------------------------------------
-- POR QUE
-- ---------------------------------------------------------------------
-- Hoy una posicion marcada (cargada, sin stock o danada) queda
-- congelada para siempre: proteger_posicion_procesada rechaza cualquier
-- UPDATE apenas la posicion tiene un evento, y el evento no se borra.
-- Un error de bodega no tiene arreglo:
--
--   * OT-18 tiene una sola posicion y quedo marcada 'danada' por error.
--     No se puede confirmar (no hay nada cargado), no admite reposicion
--     (la reposicion exige al menos una cargada) y la venta no se puede
--     anular (ya tiene orden). La orden queda trabada.
--   * Un escaneo de un codigo equivocado tampoco se corrige.
--
-- La tabla eventos_carga ya admite el tipo 'revertida', pero nada lo
-- usa. Esta peticion lo usa:
--
--   1. Se INSERTA un evento 'revertida' con la nota obligatoria. Los
--      eventos anteriores no se tocan: el historial completo queda
--      (se marco danada, con su foto; se revirtio, por quien y por que).
--   2. La posicion vuelve a 'pendiente', y se puede escanear otra vez.
--
-- El trigger pasa de "si tiene algun evento, no se toca" a "si su
-- ULTIMO evento no es 'revertida', no se toca". Con la orden fuera de
-- bodega sigue sin tocarse nada, igual que hoy.
--
-- Solo mientras la orden esta en bodega ('en_bodega'). Una carga ya
-- confirmada no se reabre con esto.
--
-- Quien puede: administrador o bodega, activo, con acceso web o movil.
-- =====================================================================

BEGIN;

SET search_path TO "VialNex", public;

-- ---------------------------------------------------------------------
-- 1. El trigger: una posicion revertida se puede volver a marcar
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION "VialNex".proteger_posicion_procesada() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE v_estado TEXT; v_ultimo TEXT;
BEGIN
 SELECT estado INTO v_estado FROM "VialNex".ordenes
 WHERE id=OLD.orden_id FOR UPDATE;
 -- El ultimo evento manda: si es 'revertida', la posicion volvio a
 -- pendiente y puede marcarse de nuevo. Mismo instante: decide el id.
 SELECT tipo INTO v_ultimo FROM "VialNex".eventos_carga
 WHERE posicion_id=OLD.id ORDER BY ocurrido_en DESC, id DESC LIMIT 1;
 IF (v_ultimo IS NOT NULL AND v_ultimo <> 'revertida')
 OR v_estado <> 'en_bodega' THEN
  RAISE EXCEPTION 'Posición procesada o de orden confirmada: no se modifica ni elimina';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------
-- 2. La funcion
-- ---------------------------------------------------------------------
-- Primero el evento, despues el UPDATE: al reves que al marcar. Asi,
-- cuando corre el UPDATE, el ultimo evento ya es 'revertida' y el
-- trigger lo deja pasar.

CREATE OR REPLACE FUNCTION "VialNex".revertir_posicion(
    p_posicion bigint, p_usuario bigint, p_nota text
) RETURNS bigint
    LANGUAGE plpgsql
    AS $$
DECLARE p "VialNex".posiciones%ROWTYPE; v_orden TEXT; v_evento BIGINT;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM "VialNex".usuarios u
 JOIN "VialNex".usuarios_roles ur ON ur.usuario_id=u.id
 JOIN "VialNex".roles r ON r.id=ur.rol_id
 WHERE u.id=p_usuario AND u.activo AND (u.web OR u.movil)
 AND r.nombre IN ('bodega','administrador')) THEN
  RAISE EXCEPTION 'Usuario sin permiso para corregir la carga';
 END IF;
 IF NULLIF(BTRIM(p_nota),'') IS NULL THEN
  RAISE EXCEPTION 'La corrección necesita una nota';
 END IF;
 SELECT * INTO p FROM "VialNex".posiciones WHERE id=p_posicion;
 IF NOT FOUND THEN RAISE EXCEPTION 'Posición inexistente'; END IF;
 SELECT estado INTO v_orden FROM "VialNex".ordenes WHERE id=p.orden_id FOR UPDATE;
 IF v_orden <> 'en_bodega' THEN
  RAISE EXCEPTION 'La orden ya no admite carga';
 END IF;
 -- Releer con la orden bloqueada: otro escaneo pudo cambiarla.
 SELECT * INTO p FROM "VialNex".posiciones WHERE id=p_posicion FOR UPDATE;
 IF p.estado = 'pendiente' THEN
  RAISE EXCEPTION 'La posición ya está pendiente';
 END IF;
 INSERT INTO "VialNex".eventos_carga(posicion_id,usuario_id,tipo,observacion)
 VALUES(p.id,p_usuario,'revertida',BTRIM(p_nota))
 RETURNING id INTO v_evento;
 UPDATE "VialNex".posiciones SET estado='pendiente', foto_url=NULL,
 marcada_por=NULL, marcada_en=NULL, observaciones=NULL WHERE id=p.id;
 RETURN v_evento;
END;
$$;

COMMENT ON FUNCTION "VialNex".revertir_posicion(bigint, bigint, text) IS
  'Devuelve a pendiente una posicion marcada, con la orden en bodega. '
  'Deja un evento revertida con la nota; los eventos anteriores quedan.';

-- Las funciones no son SECURITY DEFINER: corren como vialnex_api.
GRANT EXECUTE ON FUNCTION "VialNex".revertir_posicion(bigint, bigint, text)
  TO vialnex_api;

-- ---------------------------------------------------------------------
-- Comprobacion
-- ---------------------------------------------------------------------

DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_proc pr
   JOIN pg_namespace n ON n.oid = pr.pronamespace
   WHERE n.nspname = 'VialNex' AND pr.proname = 'revertir_posicion') THEN
  RAISE EXCEPTION 'No quedo creada revertir_posicion';
 END IF;
 IF NOT has_function_privilege('vialnex_api',
   '"VialNex".revertir_posicion(bigint, bigint, text)', 'EXECUTE') THEN
  RAISE EXCEPTION 'vialnex_api no puede ejecutar revertir_posicion';
 END IF;
 RAISE NOTICE 'OK: revertir_posicion creada y el trigger de posiciones actualizado';
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------
-- Para destrabar OT-18 una vez aplicado (desde la web, o a mano):
--
--   SELECT "VialNex".revertir_posicion(
--     (SELECT p.id FROM "VialNex".posiciones p
--        JOIN "VialNex".ordenes o ON o.id = p.orden_id
--       WHERE o.codigo = 'OT-18' AND p.estado = 'danada'),
--     <id de usuario administrador>,
--     'Marcada dañada por error');
-- ---------------------------------------------------------------------
