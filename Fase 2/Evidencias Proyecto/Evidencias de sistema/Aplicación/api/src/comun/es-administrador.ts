/**
 * ¿Este token pertenece a un administrador?
 *
 * ---------------------------------------------------------------------
 * POR QUE COMPARA POR PREFIJO Y NO POR IGUALDAD
 * ---------------------------------------------------------------------
 * Hoy conviven dos formas de nombrar los roles. Las funciones de la
 * base esperan 'administrador' a secas; la API móvil espera roles
 * terminados en '/Movil', y en la práctica existen nombres como
 * 'administrador/Web'. Comparar por igualdad exacta obligaría a elegir
 * una de las dos y romper la otra en silencio.
 *
 * Esto NO resuelve ese desacuerdo —hay que resolverlo de verdad, en el
 * equipo, decidiendo un solo criterio de nombres. Mientras tanto, esta
 * comparación evita que un administrador legítimo quede fuera por una
 * barra inclinada.
 *
 * ---------------------------------------------------------------------
 * LOS ROLES SALEN DEL TOKEN, NO DE LA BASE
 * ---------------------------------------------------------------------
 * Es una foto del momento del login. Si a alguien se le quita el rol de
 * administrador, su token sigue diciendo que lo es hasta que venza (8
 * horas). La forma de cortarlo antes ya existe: cambiarle la contraseña
 * actualiza clave_cambiada_en y el guardia invalida todos sus tokens.
 *
 * Consultar la base en cada petición sería más exacto y costaría una
 * consulta por escaneo. Para una bodega donde los roles cambian una vez
 * al mes, no vale la pena.
 */
export function esAdministrador(usuario: any): boolean {
  const roles: unknown = usuario?.roles;
  if (!Array.isArray(roles)) return false;

  return roles.some((r) =>
    String(r ?? '')
      .trim()
      .toLowerCase()
      .startsWith('administrador'),
  );
}

/**
 * ¿Puede asignar órdenes de bodega? Despacho o administración.
 *
 * Es el mismo criterio que la base aplica en cerrar_ruta y
 * crear_reposicion: quien organiza el despacho decide quién carga qué.
 *
 * Va aparte de esAdministrador a propósito. Esa función también abre el
 * candado de «solo el asignado puede escanear» en bodega.service; si se
 * ampliara para incluir al despachador, el despachador quedaría
 * habilitado para escanear y cerrar cargas ajenas, que no es lo pedido.
 */
export function puedeAsignarOrdenes(usuario: any): boolean {
  if (esAdministrador(usuario)) return true;
  const roles: unknown = usuario?.roles;
  if (!Array.isArray(roles)) return false;

  return roles.some((r) =>
    String(r ?? '')
      .trim()
      .toLowerCase()
      .startsWith('despachador'),
  );
}
