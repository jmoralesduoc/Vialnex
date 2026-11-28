import { describe, expect, it } from "vitest";
import {
  MS_MINIMO_ENTRE_REFRESCOS,
  MS_REFRESCO_AUTOMATICO,
  textoHace,
  tocaRefrescoAlVolver,
  tocaRefrescoPorIntervalo,
} from "./refresco";

const base = { visible: true, enVuelo: false, msDesdeUltimo: MS_REFRESCO_AUTOMATICO };

describe("tocaRefrescoPorIntervalo", () => {
  it("refresca con la pestaña visible, nada en vuelo y el minuto cumplido", () => {
    expect(tocaRefrescoPorIntervalo(base)).toBe(true);
  });

  it("se pausa con la pestaña oculta", () => {
    expect(tocaRefrescoPorIntervalo({ ...base, visible: false })).toBe(false);
  });

  it("se salta el ciclo si el refresco anterior sigue en vuelo", () => {
    expect(tocaRefrescoPorIntervalo({ ...base, enVuelo: true, msDesdeUltimo: 5 * MS_REFRESCO_AUTOMATICO })).toBe(false);
  });

  it("se salta el ciclo si recién se refrescó al volver a la pestaña", () => {
    expect(tocaRefrescoPorIntervalo({ ...base, msDesdeUltimo: 3_000 })).toBe(false);
  });

  it("respeta otro intervalo si se cambia", () => {
    expect(tocaRefrescoPorIntervalo({ ...base, msDesdeUltimo: 90_000 }, 300_000)).toBe(false);
    expect(tocaRefrescoPorIntervalo({ ...base, msDesdeUltimo: 150_000 }, 300_000)).toBe(true);
  });
});

describe("tocaRefrescoAlVolver", () => {
  it("al volver a la pestaña refresca de inmediato", () => {
    expect(tocaRefrescoAlVolver({ ...base, msDesdeUltimo: 25_000 })).toBe(true);
    expect(tocaRefrescoAlVolver({ ...base, msDesdeUltimo: Infinity })).toBe(true);
  });

  it("no lo hace al ocultarla, ni si hay uno en vuelo, ni si saltar entre pestañas lo pediría de nuevo enseguida", () => {
    expect(tocaRefrescoAlVolver({ ...base, visible: false })).toBe(false);
    expect(tocaRefrescoAlVolver({ ...base, enVuelo: true })).toBe(false);
    expect(tocaRefrescoAlVolver({ ...base, msDesdeUltimo: MS_MINIMO_ENTRE_REFRESCOS - 1 })).toBe(false);
  });
});

describe("textoHace", () => {
  it("dice cuánto pasó en la unidad que se lee de un vistazo", () => {
    expect(textoHace(2_000)).toBe("recién");
    expect(textoHace(12_400)).toBe("hace 12 s");
    expect(textoHace(3 * 60_000 + 5_000)).toBe("hace 3 min");
    expect(textoHace(2 * 3_600_000)).toBe("hace 2 h");
    // Un reloj del equipo un poco adelantado no da un tiempo negativo.
    expect(textoHace(-1_500)).toBe("recién");
  });
});
