-- =====================================================================
-- vialNex · 21 · Los tramos y tarifas que faltan
-- =====================================================================
--
--   sudo -u postgres psql -d vialnex -v ON_ERROR_STOP=1 < PETICION_BERNARDO_21_tramos_y_tarifas.sql
--
-- Son DATOS, no estructura: no cambia ninguna tabla.
--
-- ---------------------------------------------------------------------
-- POR QUE HACE FALTA
-- ---------------------------------------------------------------------
-- Hoy existe un solo tramo —S, hasta 50 cm y 10 kg— y una sola tarifa,
-- para RM urbana. Todo lo que pase de ahi no tiene donde clasificarse:
--
--   SELECT clasificar_tramo(172, 65, 65, 25);
--   ERROR: No existe tramo configurado para esta carga
--
-- Y como 'registrar_venta' cotiza cada producto con 'cotizar_producto',
-- una sola pieza sin tramo tumba la venta completa. Sin esto, ningun
-- archivo de carga va a poder entrar, por correctos que esten los
-- endpoints.
--
-- ---------------------------------------------------------------------
-- DE DONDE SALEN LOS CORTES
-- ---------------------------------------------------------------------
-- Se midieron las 750 piezas del archivo de prueba: el lado mayor va de
-- 40 a 172 cm y el peso de 3 a 59 kg. Con estos cuatro tramos quedan
-- todas cubiertas y XL deja margen para electrohogar mas grande.
--
--   S    99 piezas   13%
--   M   426 piezas   57%
--   L   183 piezas   24%
--   XL   42 piezas    6%
--
-- El tramo S no se toca: ya existe y ya tiene tarifa.
--
-- ---------------------------------------------------------------------
-- >>> LOS MONTOS SON PROPUESTOS Y HAY QUE CONFIRMARLOS <<<
-- ---------------------------------------------------------------------
-- Son una escala coherente anclada en los $3.990 que ya estaban, con
-- un 45% de recargo para la periferia. NO vienen de un estudio de
-- costos: alguien del equipo tiene que validarlos antes de que esto
-- sea otra cosa que datos de prueba.
--
--   S  3.990    M  5.990    L   8.990    XL 13.990   RM urbana
--   S  5.790    M  8.690    L  13.040    XL 20.290   RM periferica
-- =====================================================================

BEGIN;

SET search_path TO "VialNex", public;

-- ---------------------------------------------------------------------
-- 1 · Los tramos
-- ---------------------------------------------------------------------
-- 'prioridad' es unica y define el orden en que clasificar_tramo los
-- prueba: la pieza cae en el primero donde quepa por lado Y por peso.
-- Por eso van de menor a mayor; invertir el orden metería todo en el
-- tramo mas caro.

INSERT INTO tramos (codigo, lado_max_cm, peso_max_kg, prioridad) VALUES
    ('M',  100, 30,  2),
    ('L',  150, 60,  3),
    ('XL', 200, 120, 4)
ON CONFLICT (codigo) DO NOTHING;

-- ---------------------------------------------------------------------
-- 2 · Las tarifas de las dos zonas de la Region Metropolitana
-- ---------------------------------------------------------------------
-- Se buscan zona y tramo por nombre y no por id: los id son identity y
-- no estan garantizados entre instalaciones.
--
-- Las zonas de regiones quedan sin tarifa a proposito. Mientras no se
-- despache fuera de la RM, una venta a esas comunas debe fallar al
-- cotizar en vez de cobrarse a un precio inventado.

INSERT INTO tarifas (zona_id, tramo_id, monto, vigente_desde)
SELECT z.id, tr.id, v.monto, CURRENT_DATE
  FROM (VALUES
        ('RM urbana',     'M',   5990),
        ('RM urbana',     'L',   8990),
        ('RM urbana',     'XL', 13990),
        ('RM periférica', 'S',   5790),
        ('RM periférica', 'M',   8690),
        ('RM periférica', 'L',  13040),
        ('RM periférica', 'XL', 20290)
       ) AS v(zona, tramo, monto)
  JOIN zonas  z  ON z.nombre  = v.zona
  JOIN tramos tr ON tr.codigo = v.tramo
ON CONFLICT (zona_id, tramo_id, vigente_desde) DO NOTHING;

-- ---------------------------------------------------------------------
-- Comprobacion
-- ---------------------------------------------------------------------

DO $$
DECLARE fila RECORD; v_tramo bigint;
BEGIN
    RAISE NOTICE '--- tramos ---';
    FOR fila IN SELECT codigo, lado_max_cm, peso_max_kg, prioridad
                  FROM tramos ORDER BY prioridad LOOP
        RAISE NOTICE '  % | hasta % cm | hasta % kg | prioridad %',
            rpad(fila.codigo, 4), fila.lado_max_cm, fila.peso_max_kg, fila.prioridad;
    END LOOP;

    RAISE NOTICE '--- tarifas vigentes ---';
    FOR fila IN
        SELECT z.nombre AS zona, tr.codigo AS tramo, t.monto
          FROM tarifas t
          JOIN zonas z   ON z.id = t.zona_id
          JOIN tramos tr ON tr.id = t.tramo_id
         WHERE t.vigente_desde <= CURRENT_DATE
           AND (t.vigente_hasta IS NULL OR t.vigente_hasta >= CURRENT_DATE)
         ORDER BY z.nombre, tr.prioridad
    LOOP
        RAISE NOTICE '  % | % | $%',
            rpad(fila.zona, 16), rpad(fila.tramo, 4), fila.monto;
    END LOOP;

    -- Las cuatro esquinas del archivo de prueba.
    RAISE NOTICE '--- clasificacion de prueba ---';
    FOR fila IN
        SELECT * FROM (VALUES
            (' 40x34x30   3 kg', 40, 34, 30, 3),
            (' 90x60x50  25 kg', 90, 60, 50, 25),
            ('120x65x20  45 kg', 120, 65, 20, 45),
            ('172x65x65  59 kg', 172, 65, 65, 59)
        ) AS p(etiqueta, l, a, h, kg)
    LOOP
        v_tramo := clasificar_tramo(fila.l, fila.a, fila.h, fila.kg);
        RAISE NOTICE '  % -> tramo %', fila.etiqueta,
            (SELECT codigo FROM tramos WHERE id = v_tramo);
    END LOOP;
END $$;

COMMIT;

-- =====================================================================
-- DESPUES DE ESTO
-- =====================================================================
-- Una venta a cualquier comuna de la Region Metropolitana se puede
-- cotizar. Una venta a regiones sigue fallando con "No existe tarifa
-- vigente para zona y tramo", que es lo correcto mientras no se opere
-- fuera de la RM.
--
-- Para cambiar un precio no se edita la fila: se inserta otra con
-- 'vigente_desde' nuevo y se le pone 'vigente_hasta' a la anterior.
-- Asi una venta antigua conserva el precio con que se cotizo, que es
-- para lo que existen esas dos columnas.
-- =====================================================================
