-- ============================================================
-- vialNex · Petición 28 · Permiso de ejecución sobre crear_reposicion
-- Para: Bernardo  ·  11-11-2026
--
-- Es UNA línea. No crea, no cambia ni borra ninguna función, tabla
-- ni dato. Solo le da a la cuenta de la API permiso para ejecutar
-- una función que ya existe desde el 22-10.
-- ============================================================

-- ------------------------------------------------------------
-- POR QUÉ
--
-- La función crear_reposicion(origen, usuario, codigo) está en la
-- base, completa y con todas sus validaciones. Nadie la llama
-- todavía porque la API no puede: al revisar los permisos salió
-- que es una de las siete funciones que quedaron con
--
--     REVOKE ALL ... FROM PUBLIC;
--
-- y sin el GRANT correspondiente. Las otras catorce funciones que
-- la API usa sí lo tienen (crear_ruta, por ejemplo). Sin este
-- permiso la llamada muere con «permission denied for function».
--
-- Lo demás ya está: la función es SECURITY INVOKER, o sea corre
-- con los permisos de quien llama, y vialnex_api ya tiene
-- SELECT/INSERT/UPDATE sobre ordenes, guias y posiciones, USAGE
-- sobre sus tres secuencias, y SELECT sobre usuarios,
-- usuarios_roles y roles, que es lo que la función necesita para
-- comprobar el rol. Por eso falta solo el EXECUTE.
--
-- La validación de rol NO se toca: la función seguirá exigiendo
-- despachador o administrador con acceso web. El bodeguero no va
-- a poder generar reposiciones, y así tiene que ser: la decide
-- despacho. El permiso es para la cuenta técnica de la API, no
-- para una persona.
-- ------------------------------------------------------------

SET search_path TO "VialNex";

GRANT EXECUTE ON FUNCTION "VialNex".crear_reposicion(bigint, bigint, text)
  TO vialnex_api;


-- ------------------------------------------------------------
-- VERIFICACIÓN
--
-- Tiene que devolver una fila con puede_ejecutar = true.
-- ------------------------------------------------------------

SELECT p.proname AS funcion,
       has_function_privilege('vialnex_api', p.oid, 'EXECUTE')
           AS puede_ejecutar
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname  = 'VialNex'
   AND p.proname  = 'crear_reposicion';


-- ------------------------------------------------------------
-- PARA DEJAR CONSTANCIA: las otras seis funciones sin permiso
--
-- No las toco porque la API no las usa —hace la carga con SQL
-- directo— pero conviene que estén a la vista por si alguna hace
-- falta más adelante:
--
--     agregar_evidencia, aprobar_cargo, confirmar_carga,
--     crear_cargo, registrar_carga, registrar_pago
--
-- Si en algún momento una de ellas se empieza a llamar desde la
-- API, va a fallar por lo mismo.
-- ------------------------------------------------------------
