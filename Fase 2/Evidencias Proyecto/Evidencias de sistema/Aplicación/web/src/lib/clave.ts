/** Reglas de contraseña de la API: 8 a 72 caracteres, con al menos una letra y un número. */
export function errorDeClave(clave: string): string | null {
  if (clave.length < 8 || clave.length > 72) {
    return "La contraseña debe tener entre 8 y 72 caracteres.";
  }
  if (!/[A-Za-z]/.test(clave) || !/\d/.test(clave)) {
    return "La contraseña debe tener al menos una letra y un número.";
  }
  return null;
}

/** El código llega por correo y tiene exactamente 6 dígitos. */
export function codigoValido(codigo: string): boolean {
  return /^\d{6}$/.test(codigo);
}
