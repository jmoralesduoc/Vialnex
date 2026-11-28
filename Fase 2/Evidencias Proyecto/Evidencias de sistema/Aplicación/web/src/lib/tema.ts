export type Tema = "claro" | "oscuro";

const CLAVE_TEMA = "vialnex.tema";

function leerTemaGuardado(): Tema | null {
  try {
    const guardado = localStorage.getItem(CLAVE_TEMA);
    return guardado === "claro" || guardado === "oscuro" ? guardado : null;
  } catch {
    return null;
  }
}

/** Sin elección guardada se respeta la preferencia del sistema. */
export function temaInicial(): Tema {
  const guardado = leerTemaGuardado();
  if (guardado) return guardado;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "oscuro" : "claro";
}

/** Tema que está pintado ahora; el script de index.html ya lo aplicó antes de cargar React. */
export function temaActual(): Tema {
  return document.documentElement.classList.contains("dark") ? "oscuro" : "claro";
}

export function aplicarTema(tema: Tema): void {
  document.documentElement.classList.toggle("dark", tema === "oscuro");
}

export function guardarTema(tema: Tema): void {
  try {
    localStorage.setItem(CLAVE_TEMA, tema);
  } catch {
    // Sin almacenamiento el tema vale solo para esta visita.
  }
}
