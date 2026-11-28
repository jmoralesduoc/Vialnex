import { HttpException } from '@nestjs/common';

/**
 * Códigos estables de error.
 *
 * El cliente no puede ramificar por el TEXTO de `message`: la redacción
 * se ajusta —se corrige una tilde, se suaviza un mensaje— y la app deja
 * de reconocer el caso sin que nadie se entere. El texto es para la
 * persona; el código es para el programa.
 *
 * Van además del `message`, no en vez de él. Una respuesta queda así:
 *
 *   { "statusCode": 401,
 *     "error": "Unauthorized",
 *     "message": "Todavía no ha creado su contraseña…",
 *     "codigo": "CLAVE_NO_CREADA" }
 *
 * Los valores no cambian nunca. Si hace falta otro caso, se agrega uno
 * nuevo; no se reusa ni se renombra uno existente.
 */
export const CODIGOS = {
  // Acceso
  USUARIO_NO_EXISTE: 'USUARIO_NO_EXISTE',
  CLAVE_INCORRECTA: 'CLAVE_INCORRECTA',
  CLAVE_NO_CREADA: 'CLAVE_NO_CREADA',
  CUENTA_DESACTIVADA: 'CUENTA_DESACTIVADA',
  SOLO_WEB: 'SOLO_WEB',
  SIN_ROL_MOVIL: 'SIN_ROL_MOVIL',
  ROL_MOVIL_MULTIPLE: 'ROL_MOVIL_MULTIPLE',

  // Crear o recuperar la contraseña
  //
  // CODIGO_INVALIDO es uno solo para los cinco casos —equivocado,
  // vencido, ya usado, agotado por intentos, inexistente— igual que el
  // mensaje. Separarlos le diría a quien prueba códigos cuál de las
  // cinco cosas acertó. Y no hace falta: en los cinco la salida es la
  // misma, pedir otro código.
  CODIGO_INVALIDO: 'CODIGO_INVALIDO',

  // La contraseña nueva no cumple las reglas. Es seguro distinguirlo
  // del anterior: no dice nada sobre el código.
  CLAVE_INVALIDA: 'CLAVE_INVALIDA',

  // Bodega
  ORDEN_NO_EXISTE: 'ORDEN_NO_EXISTE',
  ORDEN_CERRADA: 'ORDEN_CERRADA',
  CODIGO_OTRA_ORDEN: 'CODIGO_OTRA_ORDEN',
  CODIGO_DESCONOCIDO: 'CODIGO_DESCONOCIDO',
  POSICION_YA_CARGADA: 'POSICION_YA_CARGADA',
  POSICION_YA_MARCADA: 'POSICION_YA_MARCADA',
  // Corregir una posicion ya marcada (peticion 26).
  POSICION_NO_MARCADA: 'POSICION_NO_MARCADA',
  FALTA_NOTA: 'FALTA_NOTA',
  POSICION_DE_OTRA_ORDEN: 'POSICION_DE_OTRA_ORDEN',
  FALTA_EVIDENCIA: 'FALTA_EVIDENCIA',
  POSICIONES_PENDIENTES: 'POSICIONES_PENDIENTES',
  SIN_POSICIONES: 'SIN_POSICIONES',
  NINGUNA_CARGADA: 'NINGUNA_CARGADA',
  // Generar la reposicion de una carga parcial (crear_reposicion).
  YA_TIENE_REPOSICION: 'YA_TIENE_REPOSICION',
  NO_ES_CARGA_PARCIAL: 'NO_ES_CARGA_PARCIAL',
  CARGA_INCONSISTENTE: 'CARGA_INCONSISTENTE',
  CODIGO_REPOSICION_EN_USO: 'CODIGO_REPOSICION_EN_USO',
  // Cancelar una orden (cancelar_orden, petición 30).
  //
  // Son cuatro y no uno porque la salida es distinta: YA_CANCELADA no
  // pide nada (refrescar); ES_REPOSICION no tiene salida; NO_CANCELABLE
  // obliga a sacarla de la ruta primero; TIENE_CARGA, a corregir los
  // bultos escaneados.
  ORDEN_YA_CANCELADA: 'ORDEN_YA_CANCELADA',
  ES_REPOSICION: 'ES_REPOSICION',
  ORDEN_NO_CANCELABLE: 'ORDEN_NO_CANCELABLE',
  TIENE_CARGA: 'TIENE_CARGA',

  // El vehiculo que se elige al cerrar la carga.
  //
  // Son dos y no uno porque se resuelven distinto: NO_EXISTE es una
  // lista vieja en el telefono y se arregla recargandola; NO_OPERATIVO
  // es un dato real del sistema y obliga a elegir otro camion.
  FALTA_VEHICULO: 'FALTA_VEHICULO',
  VEHICULO_NO_EXISTE: 'VEHICULO_NO_EXISTE',
  VEHICULO_NO_OPERATIVO: 'VEHICULO_NO_OPERATIVO',

  // Capacidad del camión. Son tres y no uno porque la salida es
  // distinta en cada caso: por peso o volumen hay que dejar la pieza
  // para otro viaje; por dimensiones esa pieza no entra en ESE camión
  // y no va a entrar nunca, por mucho que se vacíe.
  SUPERA_PESO: 'SUPERA_PESO',
  SUPERA_VOLUMEN: 'SUPERA_VOLUMEN',
  NO_CABE_EN_VEHICULO: 'NO_CABE_EN_VEHICULO',

  // Asignación de la orden
  ORDEN_SIN_VEHICULO: 'ORDEN_SIN_VEHICULO',
  ORDEN_DE_OTRO: 'ORDEN_DE_OTRO',
  ORDEN_SIN_ASIGNAR: 'ORDEN_SIN_ASIGNAR',

  // Sesión que murió aunque el token siga vigente
  SESION_INVALIDA: 'SESION_INVALIDA',
  CLAVE_CAMBIADA: 'CLAVE_CAMBIADA',
  SIN_TOKEN: 'SIN_TOKEN',
  TOKEN_INVALIDO: 'TOKEN_INVALIDO',

  // Ruta y entrega.
  //
  // SIN_RUTA no es un fallo: a primera hora un conductor puede no
  // tener ruta asignada todavia, y la app lo muestra como pantalla
  // vacia y no como error. Por eso tiene codigo propio y no comparte
  // el 404 generico.
  SIN_RUTA: 'SIN_RUTA',
  SIN_PERSONAL: 'SIN_PERSONAL',
  PERSONAL_YA_EXISTE: 'PERSONAL_YA_EXISTE',
  NO_ES_SU_RUTA: 'NO_ES_SU_RUTA',
  RUTA_NO_INICIADA: 'RUTA_NO_INICIADA',
  RUTA_TERMINADA: 'RUTA_TERMINADA',
  RUTA_YA_INICIADA: 'RUTA_YA_INICIADA',
  PARADAS_PENDIENTES: 'PARADAS_PENDIENTES',
  PARADA_NO_EXISTE: 'PARADA_NO_EXISTE',
  PARADA_YA_ENTREGADA: 'PARADA_YA_ENTREGADA',
  BULTOS_SIN_RESPUESTA: 'BULTOS_SIN_RESPUESTA',
  MOTIVO_INVALIDO: 'MOTIVO_INVALIDO',

  // Venta y generacion de orden.
  //
  // SIN_TARIFA y SIN_TRAMO se separan porque se resuelven distinto: el
  // primero es un precio que falta configurar para esa zona, el segundo
  // es un bulto que no entra en ninguna categoria y probablemente venga
  // con las medidas mal tipeadas.
  COMUNA_NO_EXISTE: 'COMUNA_NO_EXISTE',
  CLIENTE_NO_EXISTE: 'CLIENTE_NO_EXISTE',
  VENTA_NO_EXISTE: 'VENTA_NO_EXISTE',
  VENTA_SIN_PRODUCTOS: 'VENTA_SIN_PRODUCTOS',
  VENTA_YA_TIENE_ORDEN: 'VENTA_YA_TIENE_ORDEN',
  SIN_TARIFA: 'SIN_TARIFA',
  SIN_TRAMO: 'SIN_TRAMO',
  CODIGO_REPETIDO: 'CODIGO_REPETIDO',
  DATOS_INVALIDOS: 'DATOS_INVALIDOS',
  SIN_PERMISO: 'SIN_PERMISO',

  // Planificacion de rutas desde la web.
  ORDEN_YA_EN_RUTA: 'ORDEN_YA_EN_RUTA',

  // Reordenar las paradas desde el telefono.
  FRANJA_INVALIDA: 'FRANJA_INVALIDA',
  PARADA_RESUELTA: 'PARADA_RESUELTA',
} as const;

export type CodigoError = (typeof CODIGOS)[keyof typeof CODIGOS];

/**
 * Arma el cuerpo del error con su código.
 *
 * NestJS acepta un objeto en vez de un texto y lo devuelve tal cual,
 * así que `message` sigue siendo un texto y `codigo` viaja al lado.
 * Los clientes que ya leen `message` no se enteran del cambio.
 */
export function conCodigo(
  estado: number,
  error: string,
  mensaje: string,
  codigo: CodigoError,
) {
  return { statusCode: estado, error, message: mensaje, codigo };
}

/**
 * Lo mismo, pero ya como excepcion lista para lanzar.
 *
 * conCodigo() devuelve un objeto plano: si se hace throw de el, NestJS
 * no lo reconoce como HttpException, responde 500 'Internal server
 * error' y el 'codigo' nunca llega al cliente. Esta funcion evita esa
 * trampa, y ademas garantiza que el estado HTTP sea el mismo que dice
 * el cuerpo —usar ConflictException con un cuerpo que dice 403 manda
 * dos respuestas distintas a la vez.
 */
export function errorConCodigo(
  estado: number,
  error: string,
  mensaje: string,
  codigo: CodigoError,
) {
  return new HttpException(conCodigo(estado, error, mensaje, codigo), estado);
}
