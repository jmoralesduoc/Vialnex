import { registerDecorator, ValidationOptions } from 'class-validator';
import { Transform } from 'class-transformer';

/**
 * El RUT chileno y su dígito verificador.
 *
 * ---------------------------------------------------------------------
 * POR QUE SE VALIDA Y NO SE GUARDA TAL CUAL
 * ---------------------------------------------------------------------
 * El dígito verificador existe justamente para esto: se calcula con
 * módulo 11 sobre el cuerpo del RUT, así que un número mal tipeado se
 * detecta en el momento, antes de guardarlo. Sin esta comprobación, un
 * "12.345.678-9" con el dígito cambiado entra a la base y el error
 * aparece meses después, cuando alguien intente cruzar ese RUT con otro
 * sistema.
 *
 * ---------------------------------------------------------------------
 * EL FORMATO SE NORMALIZA ANTES DE COMPARAR
 * ---------------------------------------------------------------------
 * La misma persona se escribe "12345678-9", "12.345.678-9" y
 * "12.345.678-K" según quién la cargue. Si se guardaran así, el índice
 * único no serviría de nada: tres filas distintas para una persona.
 *
 * Se guarda siempre en un solo formato —con puntos, guion y K
 * mayúscula— que es como se escribe en Chile y como la gente espera
 * verlo en pantalla.
 */

/** Deja el RUT en 12.345.678-9, o devuelve el valor tal cual si no se puede. */
export function normalizarRut(valor: unknown): unknown {
  if (typeof valor !== 'string') return valor;

  const limpio = valor.replace(/[.\s]/g, '').replace(/-/g, '').toUpperCase();
  if (limpio.length < 2) return valor;

  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  if (!/^\d+$/.test(cuerpo)) return valor;

  const conPuntos = cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${conPuntos}-${dv}`;
}

/** El dígito verificador que le corresponde al cuerpo. */
export function digitoVerificador(cuerpo: string): string {
  let suma = 0;
  let multiplo = 2;
  for (const d of [...cuerpo].reverse()) {
    suma += Number(d) * multiplo;
    multiplo = multiplo === 7 ? 2 : multiplo + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return '0';
  if (resto === 10) return 'K';
  return String(resto);
}

export function rutEsValido(valor: string): boolean {
  const limpio = String(valor).replace(/[.\s-]/g, '').toUpperCase();
  if (!/^\d{7,8}[\dK]$/.test(limpio)) return false;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  return digitoVerificador(cuerpo) === dv;
}

/** Normaliza el formato antes de validar. */
export const RecortarRut = () => Transform(({ value }) => normalizarRut(value));

export function EsRut(opciones?: ValidationOptions) {
  return function (objeto: object, propiedad: string) {
    registerDecorator({
      name: 'esRut',
      target: objeto.constructor,
      propertyName: propiedad,
      options: {
        message: 'El RUT no es válido: revise el dígito verificador',
        ...opciones,
      },
      validator: {
        validate(valor: any) {
          // Vacío lo resuelve @IsOptional; acá solo se valida lo que vino.
          if (valor === undefined || valor === null || valor === '') return true;
          return typeof valor === 'string' && rutEsValido(valor);
        },
      },
    });
  };
}
