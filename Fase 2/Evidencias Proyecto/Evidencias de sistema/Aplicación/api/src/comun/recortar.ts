import { Transform } from 'class-transformer';

/**
 * Quita los espacios de los extremos ANTES de validar.
 *
 * Importa el orden: el ValidationPipe corre los decoradores de
 * class-validator sobre el valor ya transformado. Recortar en la
 * consulta SQL no sirve, porque `@IsEmail()` ya rechazó el correo con
 * un 400 antes de que la consulta exista.
 *
 * El caso real: el autocompletado de Android agrega un espacio al final
 * del correo. Sin esto, el usuario ve «El correo no tiene un formato
 * válido» mirando un correo que, en pantalla, se ve perfecto.
 */
export const Recortar = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
