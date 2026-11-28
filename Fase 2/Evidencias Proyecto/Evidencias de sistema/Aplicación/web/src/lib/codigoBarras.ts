/**
 * Dibujo de códigos EAN-13, que es lo que genera la API para cada posición (`78` + id + dígito verificador).
 * Solo dibuja: el código lo decide la API. Un código que no sea EAN-13 válido no se dibuja y se muestra como texto.
 */

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
/** Qué tabla (L o G) usa cada dígito de la mitad izquierda, según el primer dígito. */
const PARIDAD = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

export function esEan13(codigo: string): boolean {
  if (!/^\d{13}$/.test(codigo)) return false;
  const suma = [...codigo.slice(0, 12)].reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return (10 - (suma % 10)) % 10 === Number(codigo[12]);
}

/** Los 95 módulos del código (1 = barra, 0 = espacio), o null si no es un EAN-13 válido. */
export function modulosEan13(codigo: string): string | null {
  if (!esEan13(codigo)) return null;
  const digitos = [...codigo].map(Number);
  const paridad = PARIDAD[digitos[0]!]!;
  const izquierda = digitos.slice(1, 7).map((d, i) => (paridad[i] === "L" ? L[d] : G[d])).join("");
  const derecha = digitos.slice(7).map((d) => R[d]).join("");
  return `101${izquierda}01010${derecha}101`;
}

/**
 * SVG del código con los dígitos debajo. Solo contiene números y atributos fijos, así que se puede insertar
 * como HTML sin riesgo. null si el código no es EAN-13.
 */
export function svgEan13(codigo: string, alto = 60): string | null {
  const modulos = modulosEan13(codigo);
  if (!modulos) return null;
  const margen = 9;
  const ancho = modulos.length + margen * 2;
  const barras = [...modulos]
    .map((m, i) => (m === "1" ? `<rect x="${i + margen}" y="0" width="1" height="${alto}"/>` : ""))
    .join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} ${alto + 12}" width="${ancho * 2}" height="${(alto + 12) * 2}" role="img" aria-label="${codigo}">` +
    `<rect width="100%" height="100%" fill="#fff"/><g fill="#000">${barras}</g>` +
    `<text x="${ancho / 2}" y="${alto + 10}" font-family="monospace" font-size="9" text-anchor="middle" fill="#000">${codigo}</text>` +
    `</svg>`
  );
}
