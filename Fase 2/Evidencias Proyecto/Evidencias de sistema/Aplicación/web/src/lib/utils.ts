export function esperar(ms = 400): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function generarId(prefijo: string): string {
  return `${prefijo}-${crypto.randomUUID().slice(0, 8)}`;
}
