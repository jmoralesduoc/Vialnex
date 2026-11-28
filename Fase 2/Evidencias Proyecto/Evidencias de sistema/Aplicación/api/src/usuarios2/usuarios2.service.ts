import {
  ConflictException,
  ForbiddenException,
  Logger,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';

import * as crypto from 'crypto';

import { BaseDatosService } from '../base-datos/base-datos.service';
import { esRolMovil, perfilDe } from '../comun/roles-movil';
import { RecuperacionService } from '../recuperacion/recuperacion.service';

const RONDAS = 10;

/**
 * Valor que se guarda en password_hash cuando la cuenta todavía no tiene
 * contraseña.
 *
 * No es un hash de bcrypt válido, así que bcrypt.compare siempre
 * devuelve false y nadie puede entrar con esa cuenta hasta crear su
 * clave. Lleva una parte aleatoria para que dos cuentas sin clave no
 * compartan el mismo valor en la base.
 *
 * La alternativa sería dejar password_hash en NULL, pero la columna es
 * NOT NULL y eso obligaría a tocar la tabla.
 */
const MARCA_SIN_CLAVE = () =>
  '$sin-clave$' + crypto.randomBytes(16).toString('hex');

@Injectable()
export class Usuarios2Service {
  private readonly log = new Logger('Usuarios');

  constructor(
    private readonly bd: BaseDatosService,
    private readonly recuperacion: RecuperacionService,
  ) {}

  /**
   * Columnas que se devuelven de un usuario.
   *
   * password_hash NO está en la lista, y esta constante se usa en TODAS
   * las lecturas: no hay ninguna consulta que arme sus propias columnas,
   * así que no existe el camino por el que el hash salga por descuido.
   *
   * Los roles vienen como arreglo desde la tabla puente. Es una
   * subconsulta y no un JOIN porque un JOIN devolvería una fila por
   * rol: Javier, que tiene dos, aparecería dos veces en el listado.
   */
  private readonly COLUMNAS = `
      u.id, u.nombre, u.email, u.rut, u.telefono,
      u.activo, u.web, u.movil,
      u.creado_en, u.modificado_en, u.ultimo_acceso_en,
      m.nombre AS modificado_por_nombre,
      u.modificado_por,
      -- Si todavía no ha creado su contraseña. La marca la pone crear()
      -- cuando el administrador crea la cuenta sin clave. La pantalla la
      -- necesita para mostrar «pendiente de primer ingreso» en vez de
      -- dejar al administrador adivinando por qué esa persona no entra.
      (u.password_hash LIKE '$sin-clave$%') AS clave_pendiente,
      COALESCE(
        ARRAY(
          SELECT r.nombre
            FROM usuarios_roles ur
            JOIN roles r ON r.id = ur.rol_id
           WHERE ur.usuario_id = u.id
           ORDER BY r.nombre
        ),
        ARRAY[]::VARCHAR[]
      ) AS roles,
      -- Qué pantalla abre en el teléfono. Sale de la columna del rol,
      -- no del nombre: ver la petición 14.
      (
        SELECT r.perfil_movil
          FROM usuarios_roles ur
          JOIN roles r ON r.id = ur.rol_id
         WHERE ur.usuario_id = u.id AND r.perfil_movil IS NOT NULL
         LIMIT 1
      ) AS perfil_movil,
      -- Los módulos que esta persona abre: la unión de los de sus
      -- roles. Va resuelta desde acá para que la pantalla arme el menú
      -- con una sola petición, en vez de pedir los roles y cruzarlos.
      COALESCE((
        SELECT array_agg(DISTINCT m)
          FROM usuarios_roles ur
          JOIN roles r ON r.id = ur.rol_id
          CROSS JOIN LATERAL unnest(r.modulos) AS m
         WHERE ur.usuario_id = u.id AND r.web
      ), ARRAY[]::TEXT[]) AS modulos`;

  private readonly DESDE = 'usuarios u LEFT JOIN usuarios m ON m.id = u.modificado_por';

  // ------------------------------------------------------------------
  // Lecturas
  // ------------------------------------------------------------------

  async listar(filtros: Record<string, any>) {
    const condiciones: string[] = [];
    const valores: any[] = [];

    if (filtros.buscar) {
      valores.push(`%${filtros.buscar}%`);
      condiciones.push(
        `(u.nombre ILIKE $${valores.length} OR u.email ILIKE $${valores.length})`,
      );
    }
    if (filtros.rol) {
      valores.push(filtros.rol);
      // EXISTS y no "= ANY(roles)": el alias de una columna calculada no
      // se puede usar en el WHERE, porque se evalúa después.
      condiciones.push(
        `EXISTS (SELECT 1 FROM usuarios_roles ur
                   JOIN roles r ON r.id = ur.rol_id
                  WHERE ur.usuario_id = u.id AND r.nombre = $${valores.length})`,
      );
    }
    if (filtros.activo !== undefined && filtros.activo !== '') {
      valores.push(filtros.activo === 'true' || filtros.activo === true);
      condiciones.push(`u.activo = $${valores.length}`);
    }

    const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const limite = Math.min(parseInt(filtros.limite, 10) || 50, 200);
    const pagina = Math.max(parseInt(filtros.pagina, 10) || 1, 1);

    const conteo = await this.bd.consultarUna(
      `SELECT count(*) AS total FROM ${this.DESDE} ${where}`,
      valores,
    );
    const datos = await this.bd.consultar(
      `SELECT ${this.COLUMNAS} FROM ${this.DESDE} ${where}
        ORDER BY u.nombre
        LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, limite, (pagina - 1) * limite],
    );

    const total = Number(conteo.total);
    return {
      datos,
      paginacion: {
        total,
        pagina,
        limite,
        paginas: Math.ceil(total / limite) || 1,
      },
    };
  }

  async obtener(id: string | number) {
    const fila = await this.bd.consultarUna(
      `SELECT ${this.COLUMNAS} FROM ${this.DESDE} WHERE u.id::text = $1`,
      [String(id)],
    );
    if (!fila) throw new NotFoundException(`No existe el usuario ${id}`);
    return fila;
  }

  async roles() {
    const filas = await this.bd.consultar<any>(
      `SELECT r.id, r.nombre, r.descripcion, r.web, r.movil, r.perfil_movil,
              r.modulos,
              (SELECT count(*) FROM usuarios_roles ur WHERE ur.rol_id = r.id) AS usuarios
         FROM roles r
        ORDER BY r.nombre`,
    );
    return filas.map((r) => ({
      id: Number(r.id),
      nombre: r.nombre,
      descripcion: r.descripcion,
      web: r.web,
      movil: r.movil,
      perfilMovil: r.perfil_movil,
      /**
       * Los módulos de la página que abre este rol.
       *
       * La API no sabe qué significan estos nombres, y es a propósito:
       * los módulos son pantallas de la web, y agregar una pantalla es
       * un cambio del front. Si la base llevara un catálogo, habría que
       * actualizarlo cada vez que la web crece, y la dependencia
       * quedaría al revés. Acá solo viajan.
       */
      modulos: r.modulos ?? [],
      usuarios: Number(r.usuarios),
    }));
  }

  /**
   * POST /api/v2/roles
   *
   * Crear un rol. No hay DELETE a propósito, y tampoco es un olvido:
   * borrar un rol se lleva por delante las asignaciones de todos los
   * que lo tenían, y eso no se puede deshacer. Para sacar uno de
   * circulación se le quitan las dos banderas con PUT.
   */
  async crearRol(cuerpo: Record<string, any>) {
    const nombre = String(cuerpo.nombre ?? '').trim();
    if (!nombre) {
      throw new UnprocessableEntityException('El nombre del rol es obligatorio');
    }

    const existe = await this.bd.consultarUna(
      'SELECT id FROM roles WHERE lower(nombre) = lower($1)',
      [nombre],
    );
    if (existe) {
      throw new ConflictException(`Ya existe un rol llamado ${nombre}`);
    }

    const fila = await this.bd.consultarUna<any>(
      `INSERT INTO roles (nombre, descripcion, web, movil, perfil_movil, modulos)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, nombre, descripcion, web, movil, perfil_movil, modulos`,
      [
        nombre,
        String(cuerpo.descripcion ?? '').trim() || null,
        cuerpo.web === undefined ? true : !!cuerpo.web,
        cuerpo.movil === undefined ? false : !!cuerpo.movil,
        String(cuerpo.perfilMovil ?? cuerpo.perfil_movil ?? '').trim() || null,
        cuerpo.web === false ? [] : this.limpiarModulos(cuerpo.modulos),
      ],
    ).catch((e: any) => this.traducirRol(e));

    return { ...fila, id: Number(fila.id), usuarios: 0 };
  }

  /**
   * PUT /api/v2/roles/:id
   *
   * El nombre se puede cambiar, pero conviene pensarlo dos veces: las
   * funciones del esquema comparan por nombre —registrar_carga pide
   * 'bodega', registrar_entrega pide 'transporte'— así que renombrar uno
   * de esos deja de funcionar sin ningún error visible desde la API.
   */
  async modificarRol(id: string, cuerpo: Record<string, any>) {
    const actual = await this.bd.consultarUna<any>(
      'SELECT id, nombre FROM roles WHERE id::text = $1',
      [String(id)],
    );
    if (!actual) throw new NotFoundException(`No existe el rol ${id}`);

    const campos: Record<string, any> = {};
    if (cuerpo.nombre !== undefined) {
      const n = String(cuerpo.nombre).trim();
      if (!n) throw new UnprocessableEntityException('El nombre no puede quedar vacío');
      campos.nombre = n;
    }
    if (cuerpo.descripcion !== undefined) {
      campos.descripcion = String(cuerpo.descripcion).trim() || null;
    }
    if (cuerpo.web !== undefined) campos.web = !!cuerpo.web;
    if (cuerpo.movil !== undefined) campos.movil = !!cuerpo.movil;
    if (cuerpo.perfilMovil !== undefined || cuerpo.perfil_movil !== undefined) {
      const v = String(cuerpo.perfilMovil ?? cuerpo.perfil_movil ?? '').trim();
      campos.perfil_movil = v || null;
    }
    if (cuerpo.modulos !== undefined) {
      campos.modulos = this.limpiarModulos(cuerpo.modulos);
    }

    // Quitarle el acceso web a un rol le vacía los módulos. La base lo
    // exige (vn_rol_modulos_web) y tiene razón: módulos sin acceso web
    // son permisos que nadie puede ejercer, y el día que alguien los
    // lea para auditar van a mentir.
    //
    // Se hace acá y no se devuelve un error, porque es exactamente el
    // procedimiento documentado para retirar un rol: quitarle las dos
    // banderas. Pedirle además al administrador que desmarque los
    // módulos uno por uno sería hacerle repetir lo que ya dijo.
    if (campos.web === false) {
      campos.modulos = [];
    }

    if (!Object.keys(campos).length) {
      throw new UnprocessableEntityException('No se envió ningún campo');
    }

    const columnas = Object.keys(campos);
    const set = columnas.map((c, i) => `${c} = $${i + 1}`).join(', ');
    const fila = await this.bd.consultarUna<any>(
      `UPDATE roles SET ${set} WHERE id::text = $${columnas.length + 1}
       RETURNING id, nombre, descripcion, web, movil, perfil_movil, modulos`,
      [...Object.values(campos), String(id)],
    ).catch((e: any) => this.traducirRol(e));

    return { ...fila, id: Number(fila.id) };
  }

  /** Los errores de la base, en palabras que sirvan en pantalla. */
  /**
   * Los choques de unicidad de usuarios, en palabras.
   *
   * Sin esto, un RUT repetido sale como «Internal server error» y el
   * administrador no tiene forma de saber qué campo corregir.
   */
  private traducirUsuario(e: any): never {
    if (e.code === '23505' && String(e.constraint) === 'ux_usuarios_rut') {
      throw new ConflictException('Ya existe un usuario con ese RUT');
    }
    if (e.code === '23505') {
      throw new ConflictException('Ya existe un usuario con ese correo');
    }
    throw e;
  }

  /**
   * Los nombres de módulo que llegan, sin basura.
   *
   * Se quitan los vacíos y los repetidos, y se recorta cada uno. Lo que
   * NO se hace es comprobar que existan: esta API no tiene por qué
   * llevar una copia del mapa de rutas del front. Si llega un nombre
   * que la web ya no usa, el rol queda con un permiso inofensivo; si la
   * API validara contra una lista propia, cada pantalla nueva de la web
   * exigiría desplegar el backend.
   */
  private limpiarModulos(valor: any): string[] {
    if (valor === undefined || valor === null) return [];
    if (!Array.isArray(valor)) {
      throw new UnprocessableEntityException('modulos debe ser una lista');
    }
    const limpios = valor
      .map((m) => String(m ?? '').trim())
      .filter((m) => m.length > 0);
    return [...new Set(limpios)];
  }

  /** Los errores de la base, en palabras que sirvan en pantalla. */
  private traducirRol(e: any): never {
    if (e.code === '23514' && String(e.constraint) === 'vn_rol_modulos_web') {
      throw new UnprocessableEntityException(
        'Un rol sin acceso web no puede tener módulos: serían permisos que ' +
          'nadie puede ejercer.',
      );
    }
    if (e.code === '23514' && String(e.constraint) === 'vn_rol_perfil_movil') {
      throw new UnprocessableEntityException(
        'Combinación no válida: el perfil móvil solo puede ser bodega o ' +
          'transporte, y exige que el rol deje entrar a la aplicación.',
      );
    }
    if (e.code === '23505') {
      throw new ConflictException('Ya existe un rol con ese nombre');
    }
    throw e;
  }

  // ------------------------------------------------------------------
  // Validación
  // ------------------------------------------------------------------

  private validarClave(clave: string, confirmar?: string): string[] {
    const e: string[] = [];
    if (!clave || clave.length < 8) {
      e.push('La contraseña debe tener al menos 8 caracteres');
    }
    if (clave && clave.length > 72) {
      // bcrypt ignora lo que pase de 72 bytes. Sin avisar, el usuario
      // cree que su clave larga es más segura y en realidad se trunca.
      e.push('La contraseña no puede pasar de 72 caracteres');
    }
    if (confirmar !== undefined && clave !== confirmar) {
      e.push('Las contraseñas no coinciden');
    }
    if (clave && !/[a-zA-Z]/.test(clave)) {
      e.push('La contraseña debe tener al menos una letra');
    }
    if (clave && !/\d/.test(clave)) {
      e.push('La contraseña debe tener al menos un número');
    }
    return e;
  }

  /**
   * Valida el conjunto de roles que llega de la pantalla.
   *
   * Devuelve los ids y además los nombres de los roles móviles, porque
   * de ellos dependen dos cosas: que no haya dos, y el valor de la
   * columna `movil`.
   */
  private async validarRoles(
    roles: any,
  ): Promise<{
    ids: number[];
    moviles: string[];
    webs: string[];
    perfil: string | null;
  }> {
    if (!Array.isArray(roles) || !roles.length) {
      throw new UnprocessableEntityException(
        'Debe asignar al menos un rol: un usuario sin roles no puede hacer nada',
      );
    }

    const existentes = await this.bd.consultar<{
      id: string; nombre: string; web: boolean; movil: boolean;
      perfil_movil: string | null;
    }>(
      `SELECT id, nombre, web, movil, perfil_movil
         FROM roles
        WHERE nombre = ANY($1::varchar[]) OR id::text = ANY($1::varchar[])`,
      [roles.map(String)],
    );

    const encontrados = new Set(
      existentes.flatMap((r) => [r.nombre, String(r.id)]),
    );
    const faltan = roles.map(String).filter((r) => !encontrados.has(r));
    if (faltan.length) {
      throw new UnprocessableEntityException(
        `Estos roles no existen: ${faltan.join(', ')}`,
      );
    }

    // `moviles` son los que dan acceso a la app; `perfiles`, los que
    // además deciden qué pantalla abre. No son lo mismo: 'administrador'
    // entra a la app pero no define pantalla.
    const moviles = existentes.filter(esRolMovil).map((r) => String(r.nombre));
    const webs = existentes.filter((r) => r.web === true).map((r) => String(r.nombre));
    const perfiles = existentes.filter((r) => perfilDe(r) !== null);

    // La aplicación abre una pantalla distinta según el rol: con dos no
    // sabría cuál. Se rechaza acá, con un mensaje que dice qué roles
    // chocan, en vez de dejar que lo detenga el disparador de la base
    // —que también lo detiene, pero con un error genérico de SQL.
    //
    // Cuenta PERFILES y no accesos: contar accesos dejaría fuera a un
    // administrador que además sea bodeguero, que es una combinación
    // perfectamente válida.
    if (perfiles.length > 1) {
      throw new ConflictException(
        `Error de asignación múltiple: no se pueden asignar dos perfiles ` +
          `móviles al mismo usuario (${perfiles.map((r) => r.nombre).join(', ')}). ` +
          'Debe elegir uno.',
      );
    }

    return {
      ids: existentes.map((r) => Number(r.id)),
      moviles,
      webs,
      perfil: perfiles.length ? perfilDe(perfiles[0]) : null,
    };
  }

  /**
   * Comprueba que quede al menos un administrador activo.
   *
   * Se llama DENTRO de la transacción, después de hacer los cambios: si
   * no queda ninguno, la excepción revierte todo.
   *
   * Hay varios caminos que llevan al mismo desastre —desactivar la
   * cuenta, quitarle el rol, cambiarle el conjunto de roles— así que la
   * comprobación va acá y se invoca desde todos, en vez de repetirla en
   * cada uno y olvidarse de alguno.
   *
   * Sin esto basta un clic equivocado para quedar fuera del sistema sin
   * forma de volver a entrar.
   */
  private async exigirUnAdmin(cliente: any) {
    const r = await cliente.query(
      `SELECT count(*) AS n
         FROM usuarios u
         JOIN usuarios_roles ur ON ur.usuario_id = u.id
         JOIN roles r           ON r.id = ur.rol_id
        WHERE r.nombre = 'administrador'
          AND u.activo = TRUE`,
    );
    if (Number(r.rows[0].n) === 0) {
      throw new ConflictException(
        'No se puede dejar el sistema sin ningún administrador activo',
      );
    }
  }

  // ------------------------------------------------------------------
  // Escrituras
  // ------------------------------------------------------------------

  /** POST /api/v2/usuarios */
  async crear(cuerpo: Record<string, any>) {
    // La contraseña es opcional. Si el administrador no la escribe, la
    // cuenta queda sin clave utilizable y a la persona le llega un
    // código para crear la suya.
    //
    // Es preferible a que el administrador invente una y se la mande por
    // WhatsApp: esa clave queda escrita en una conversación para
    // siempre, y casi nadie la cambia después.
    const sinClave = cuerpo.clave === undefined || cuerpo.clave === '';

    if (!sinClave) {
      const errores = this.validarClave(cuerpo.clave, cuerpo.confirmarClave);
      if (errores.length) throw new UnprocessableEntityException(errores);
    }

    const nombre = String(cuerpo.nombre ?? '').trim();
    const email = String(cuerpo.email ?? '').trim().toLowerCase();

    const e: string[] = [];
    if (!nombre) e.push('El nombre es obligatorio');
    if (nombre.length > 150) e.push('El nombre no puede pasar de 150 caracteres');
    if (!email) e.push('El correo es obligatorio');
    else if (!/^[^@\s]+@[^@\s]+\.[a-zA-Z]{2,}$/.test(email)) {
      e.push('El correo no tiene un formato válido');
    }
    if (e.length) throw new UnprocessableEntityException(e);

    const { ids: rolesIds, moviles, webs } = await this.validarRoles(cuerpo.roles);

    // La columna `movil` sale de los roles, no de un campo aparte en la
    // pantalla. Asignar el rol "bodega" y que la persona igual no pueda
    // entrar a la aplicación —porque movil quedó en false— es la clase
    // de incoherencia que después nadie sabe dónde revisar.
    //
    // Se puede mandar movil:false explícitamente para quitarle el
    // acceso sin quitarle el rol: es el caso de alguien que entrega el
    // teléfono pero sigue siendo bodeguero.
    const movil =
      cuerpo.movil === undefined ? moviles.length > 0 : !!cuerpo.movil;

    // `web` se deduce igual que `movil`: de los roles. Si se crea a
    // alguien solo con el rol 'bodega', no tiene por qué entrar a la
    // página, y obligar a desmarcar una casilla para expresar algo que
    // los roles ya dicen es pedirle al administrador que lo repita.
    //
    // El valor explícito manda, para el caso de quitarle un acceso sin
    // tocarle los roles.
    const web = cuerpo.web === undefined ? webs.length > 0 : !!cuerpo.web;

    // Pero no las dos en false: seria crear una cuenta que no puede
    // entrar a ninguna parte, y el error aparece recien cuando la
    // persona intenta usarla.
    if (!web && !movil) {
      throw new UnprocessableEntityException(
        'El usuario debe tener acceso a la web o a la aplicacion movil: ' +
          'con los dos desmarcados no podria entrar a ninguna parte',
      );
    }

    // Acceso móvil sin ningún rol móvil es lo mismo: una cuenta que no
    // va a poder entrar. El login móvil la rechaza con SIN_ROL_MOVIL,
    // pero eso ocurre días después, cuando el bodeguero está parado
    // frente al camión y el administrador ya no se acuerda de lo que
    // marcó. Se rechaza acá, donde todavía hay alguien mirando la
    // pantalla que puede corregirlo.
    //
    // 'administrador' cuenta como rol móvil: entra a la aplicación
    // aunque no defina pantalla propia.
    if (movil && moviles.length === 0) {
      throw new UnprocessableEntityException(
        'Marcó acceso a la aplicación móvil pero no asignó ningún rol que ' +
          'la habilite. Asigne un rol móvil o desmarque el acceso.',
      );
    }

    // La simétrica. Un usuario con acceso web y solo roles móviles entra
    // a la página y no ve nada: el menú se arma con los módulos de sus
    // roles web, y no tiene ninguno.
    if (web && webs.length === 0) {
      throw new UnprocessableEntityException(
        'Marcó acceso a la página web pero no asignó ningún rol que la ' +
          'habilite. Asigne un rol web o desmarque el acceso.',
      );
    }

    const repetido = await this.bd.consultarUna(
      'SELECT nombre FROM usuarios WHERE lower(email) = $1',
      [email],
    );
    if (repetido) {
      throw new ConflictException(
        `Ya existe un usuario con ese correo (${repetido.nombre})`,
      );
    }

    // El usuario y sus roles se crean juntos o no se crea nada: un
    // usuario a medio asignar no podría entrar y nadie sabría por qué.
    return this.bd.enTransaccion(async (cliente) => {
      const creado = await cliente.query(
        `INSERT INTO usuarios
             (nombre, email, rut, telefono, password_hash, activo, web, movil)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          nombre,
          email,
          // Cadena vacía a NULL: el índice único de rut ignora los
          // nulos, pero no ignoraría dos cadenas vacías, y el segundo
          // usuario sin RUT fallaría por duplicado.
          String(cuerpo.rut ?? '').trim() || null,
          String(cuerpo.telefono ?? '').trim() || null,
          sinClave ? MARCA_SIN_CLAVE() : await bcrypt.hash(cuerpo.clave, RONDAS),
          cuerpo.activo === undefined ? true : !!cuerpo.activo,
          web,
          movil,
        ],
      );
      const id = creado.rows[0].id;

      await cliente.query(
        `INSERT INTO usuarios_roles (usuario_id, rol_id)
         SELECT $1, unnest($2::bigint[])`,
        [id, rolesIds],
      );

      const fila = await cliente.query(
        `SELECT ${this.COLUMNAS} FROM ${this.DESDE} WHERE u.id = $1`,
        [id],
      );
      return fila.rows[0];
    }).catch((e: any) => this.traducirUsuario(e)).then(async (creado) => {
      // El correo se manda DESPUES de que la transacción confirmó. Si
      // se mandara dentro y la transacción fallara, la persona tendría
      // un código para una cuenta que no existe.
      //
      // Y si el correo falla, el alta NO falla. La cuenta ya existe:
      // devolver un error haría que el administrador lo reintentara y
      // se encontrara con «ya existe ese correo», sin entender nada.
      // Lo que se hace es decirlo en la respuesta, para que la pantalla
      // pueda ofrecer reenviar la invitación.
      if (!sinClave) {
        return { ...creado, claveEnviadaPorCorreo: false };
      }
      try {
        await this.recuperacion.solicitar(email);
        return { ...creado, claveEnviadaPorCorreo: true };
      } catch (e: any) {
        this.log.error(
          `Usuario ${email} creado, pero no se pudo enviar la invitación: ` +
            e.message,
        );
        return {
          ...creado,
          claveEnviadaPorCorreo: false,
          avisoCorreo:
            'La cuenta quedó creada, pero no se pudo enviar el correo de ' +
            'invitación. La persona puede crear su contraseña desde ' +
            '«Olvidé mi contraseña» en la pantalla de ingreso.',
        };
      }
    });
  }

  /** PUT /api/v2/usuarios/:id */
  async modificar(id: string, cuerpo: Record<string, any>, quienId: string) {
    if (cuerpo.clave !== undefined || cuerpo.password_hash !== undefined) {
      throw new UnprocessableEntityException(
        'La contraseña se cambia en PATCH /api/v2/usuarios/:id/clave',
      );
    }

    await this.obtener(id);

    const campos: Record<string, any> = {};
    if (cuerpo.nombre !== undefined) {
      const n = String(cuerpo.nombre).trim();
      if (!n) throw new UnprocessableEntityException('El nombre no puede quedar vacío');
      campos.nombre = n;
    }
    if (cuerpo.email !== undefined) {
      const em = String(cuerpo.email).trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[a-zA-Z]{2,}$/.test(em)) {
        throw new UnprocessableEntityException('El correo no tiene un formato válido');
      }
      const otro = await this.bd.consultarUna(
        'SELECT nombre FROM usuarios WHERE lower(email) = $1 AND id::text <> $2',
        [em, id],
      );
      if (otro) {
        throw new ConflictException(
          `Ya existe un usuario con ese correo (${otro.nombre})`,
        );
      }
      campos.email = em;
    }
    if (cuerpo.activo !== undefined) {
      if (String(quienId) === String(id) && !cuerpo.activo) {
        throw new ForbiddenException('No puede desactivar su propia cuenta');
      }
      campos.activo = !!cuerpo.activo;
    }

    // El `?? ''` NO es decorativo. Sin él, mandar `telefono: null` pasa
    // por String(null), que devuelve el texto "null" —cuatro caracteres,
    // no vacío— y eso es lo que se guardaría en la columna. El usuario
    // quedaría con el teléfono "null" escrito como si fuera un número.
    //
    // Vacío y nulo tienen que significar lo mismo acá: borrar el dato.
    // Y se guarda NULL, no cadena vacía: dos usuarios con '' chocarían
    // contra el índice único del RUT, que sí ignora los nulos.
    if (cuerpo.rut !== undefined) {
      campos.rut = String(cuerpo.rut ?? '').trim() || null;
    }
    if (cuerpo.telefono !== undefined) {
      campos.telefono = String(cuerpo.telefono ?? '').trim() || null;
    }

    const roles =
      cuerpo.roles !== undefined ? await this.validarRoles(cuerpo.roles) : null;
    const rolesIds = roles === null ? null : roles.ids;

    // Si cambian los roles y no se dijo nada de `movil`, se recalcula:
    // quitarle el rol móvil a alguien tiene que quitarle también el
    // acceso a la aplicación, o seguiría entrando sin poder hacer nada.
    if (cuerpo.movil !== undefined) {
      campos.movil = !!cuerpo.movil;
    } else if (roles !== null) {
      campos.movil = roles.moviles.length > 0;
    }
    if (cuerpo.web !== undefined) {
      campos.web = !!cuerpo.web;
    }

    // Las mismas dos coherencias que en el alta. Acá hay que mirar
    // también lo que el usuario YA tiene, porque la modificación puede
    // mandar solo uno de los dos campos: desmarcar «móvil» sin tocar
    // los roles, o cambiar los roles sin tocar las casillas.
    const yaEs = await this.bd.consultarUna<{ web: boolean; movil: boolean }>(
      'SELECT web, movil FROM usuarios WHERE id::text = $1',
      [String(id)],
    );
    const webFinal = campos.web !== undefined ? campos.web : !!yaEs?.web;
    const movilFinal = campos.movil !== undefined ? campos.movil : !!yaEs?.movil;

    if (!webFinal && !movilFinal) {
      throw new UnprocessableEntityException(
        'El usuario quedaría sin acceso a la web ni a la aplicación móvil: ' +
          'no podría entrar a ninguna parte',
      );
    }

    if (movilFinal && roles !== null && roles.moviles.length === 0) {
      throw new UnprocessableEntityException(
        'El usuario tiene acceso a la aplicación móvil pero ningún rol que ' +
          'la habilite. Asigne un rol móvil o quítele el acceso.',
      );
    }

    if (webFinal && roles !== null && roles.webs.length === 0) {
      throw new UnprocessableEntityException(
        'El usuario tiene acceso a la página web pero ningún rol que la ' +
          'habilite. Asigne un rol web o quítele el acceso.',
      );
    }

    if (!Object.keys(campos).length && rolesIds === null) {
      throw new UnprocessableEntityException('No se envió ningún campo');
    }

    // La identidad va a la transacción: el disparador
    // vn_usuario_modificado la lee para anotar quién hizo el cambio en
    // modificado_por. Sin esto la columna queda en NULL, que significa
    // «no pasó por la aplicación», y sería mentira.
    return this.bd.enTransaccion(async (cliente) => {
      if (Object.keys(campos).length) {
        const columnas = Object.keys(campos);
        const set = columnas.map((c, i) => `${c} = $${i + 1}`).join(', ');
        await cliente.query(
          `UPDATE usuarios SET ${set} WHERE id::text = $${columnas.length + 1}`,
          [...Object.values(campos), id],
        );
      }

      if (rolesIds !== null) {
        // Se reemplaza el conjunto completo: la pantalla manda los roles
        // marcados, no las diferencias.
        await cliente.query('DELETE FROM usuarios_roles WHERE usuario_id::text = $1', [id]);
        await cliente.query(
          `INSERT INTO usuarios_roles (usuario_id, rol_id)
           SELECT $1::bigint, unnest($2::bigint[])`,
          [id, rolesIds],
        );
      }

      // Después de aplicar los cambios: si este PUT dejó al sistema sin
      // administradores, se revierte entero.
      await this.exigirUnAdmin(cliente);

      // Lo mismo con el acceso. Se comprueba sobre la fila ya
      // modificada y no sobre el cuerpo del PUT, porque las dos
      // columnas pueden cambiar por caminos distintos: `web` solo si se
      // envía, `movil` también al cambiar los roles. Mirando el
      // resultado no hay combinación que se escape.
      const acceso = await cliente.query(
        'SELECT web, movil FROM usuarios WHERE id::text = $1',
        [id],
      );
      if (!acceso.rows[0].web && !acceso.rows[0].movil) {
        throw new UnprocessableEntityException(
          'El usuario quedaría sin acceso a la web ni a la aplicación móvil. ' +
            'Para quitarle el acceso por completo, desactive la cuenta.',
        );
      }

      const fila = await cliente.query(
        `SELECT ${this.COLUMNAS} FROM ${this.DESDE} WHERE u.id::text = $1`,
        [id],
      );
      return fila.rows[0];
    }, quienId).catch((e: any) => {
      // P0001 = RAISE EXCEPTION de un disparador. El que protege al
      // ultimo administrador avisa por aca.
      if (e.code === 'P0001') throw new ConflictException(e.message);
      throw e;
    });
  }

  /** PATCH /api/v2/usuarios/:id/clave */
  async cambiarClave(
    id: string,
    cuerpo: Record<string, any>,
    quienId: string,
    roles: string[],
  ) {
    const propia = String(quienId) === String(id);
    const esAdmin = roles.includes('administrador');

    if (!propia && !esAdmin) {
      throw new ForbiddenException(
        'Solo un administrador puede cambiar la contraseña de otro usuario',
      );
    }

    const errores = this.validarClave(cuerpo.clave, cuerpo.confirmarClave);
    if (errores.length) throw new UnprocessableEntityException(errores);

    const usuario = await this.bd.consultarUna(
      'SELECT id, password_hash FROM usuarios WHERE id::text = $1',
      [id],
    );
    if (!usuario) throw new NotFoundException(`No existe el usuario ${id}`);

    if (propia) {
      if (!cuerpo.claveActual) {
        throw new UnprocessableEntityException('Debe escribir su contraseña actual');
      }
      if (!(await bcrypt.compare(cuerpo.claveActual, usuario.password_hash))) {
        throw new ForbiddenException('La contraseña actual no es correcta');
      }
      if (await bcrypt.compare(cuerpo.clave, usuario.password_hash)) {
        throw new UnprocessableEntityException(
          'La contraseña nueva no puede ser igual a la actual',
        );
      }
    }

    // clave_cambiada_en invalida los tokens emitidos antes de ahora.
    // Va en el mismo UPDATE que el hash: si fueran dos sentencias y
    // fallara la segunda, la contraseña quedaría cambiada y las
    // sesiones viejas seguirían abiertas, que es justo lo que se
    // quiere evitar.
    // En transacción no por el UPDATE, que es uno solo, sino para
    // declarar quién escribe: el disparador lo anota en modificado_por.
    // `quienId` y no `id`: cuando un administrador le restablece la
    // contraseña a otra persona, el autor del cambio es el
    // administrador, no la persona afectada.
    const hash = await bcrypt.hash(cuerpo.clave, RONDAS);
    await this.bd.enTransaccion(
      (cliente) =>
        cliente.query(
          `UPDATE usuarios
              SET password_hash = $2, clave_cambiada_en = now()
            WHERE id::text = $1`,
          [id, hash],
        ),
      quienId,
    );
    return {
      mensaje: propia
        ? 'Contraseña actualizada. Vuelva a iniciar sesión.'
        : 'Contraseña actualizada',
    };
  }

  /** DELETE /api/v2/usuarios/:id — desactiva, no borra */
  async desactivar(id: string, quienId: string) {
    if (String(quienId) === String(id)) {
      throw new ForbiddenException('No puede desactivar su propia cuenta');
    }

    const id_ = await this.bd.enTransaccion(async (cliente) => {
      const fila = await cliente.query(
        'UPDATE usuarios SET activo = FALSE WHERE id::text = $1 RETURNING id',
        [id],
      );
      if (!fila.rows.length) {
        throw new NotFoundException(`No existe el usuario ${id}`);
      }
      await this.exigirUnAdmin(cliente);
      return fila.rows[0].id;
    }, quienId);

    return {
      mensaje:
        'Usuario desactivado. No se borró: el historial de lo que hizo lo referencia.',
      usuario: await this.obtener(id_),
    };
  }

  async reactivar(id: string, quienId?: string) {
    const fila = await this.bd.enTransaccion(
      async (cliente) => {
        const r = await cliente.query(
          'UPDATE usuarios SET activo = TRUE WHERE id::text = $1 RETURNING id',
          [id],
        );
        return r.rows[0] ?? null;
      },
      quienId,
    );
    if (!fila) throw new NotFoundException(`No existe el usuario ${id}`);
    return this.obtener(fila.id);
  }
}
