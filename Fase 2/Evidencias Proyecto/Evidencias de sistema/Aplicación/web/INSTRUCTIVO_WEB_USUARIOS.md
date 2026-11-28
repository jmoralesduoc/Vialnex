# Pantalla de usuarios y roles · qué cambiar

Para Cristóbal. Reemplaza lo que hoy hace la pantalla de «Registro de
usuarios» y «Creación de usuario».

Todo lo que está acá ya existe en la API y está probado. No hay que
esperar nada del backend, salvo que primero se aplique la petición 14 en
la base y se despliegue la versión nueva.

---

## 1. Lo primero: la lista de roles no se escribe a mano

En el bundle actual los roles están dentro del código:

```js
le = ['administrador','vendedor','despachador','jefe_flota',
      'bodeguero','consulta_dashboard']
de = ['bodega','conductor']
```

Cuatro de esos seis no existen en la base, y por eso el bodeguero de
prueba quedó «Sin roles»:

| La pantalla dice | En la base es |
|---|---|
| `bodeguero` | `bodega` |
| `conductor` | `transporte` |
| `consulta_dashboard` | existía como `consulta_dasboard`, ya corregido |

**Se arregla pidiéndolos:**

```
GET /v2/roles
```

```json
[ { "id": 13, "nombre": "bodega", "descripcion": "…",
    "web": false, "movil": true, "perfilMovil": "bodega",
    "usuarios": 2 } ]
```

Las casillas de «Permisos / roles página web» son los roles con
`web: true`. Las de «Rol app móvil» son los que tienen `perfilMovil`
distinto de null. Nada de listas fijas: el día que se cree un rol
nuevo tiene que aparecer solo.

`usuarios` dice cuántas personas lo tienen. Sirve para avisar antes de
dejar un rol sin acceso.

### Por qué tres banderas y no dos

| | |
|---|---|
| `web` | sirve en la página |
| `movil` | deja entrar a la aplicación |
| `perfilMovil` | qué pantalla de inicio abre |

La tercera no es la segunda con otro nombre. `administrador` tiene
`movil: true` y `perfilMovil: null`: puede trabajar en la app pero no
define pantalla propia, y por eso puede convivir con `bodega` en la
misma persona. La regla de «un solo rol móvil» cuenta **perfiles**, no
accesos.

---

## 2. Sacar los campos de contraseña del alta

El usuario se crea **sin clave**. No es una opción, es el flujo: la
persona la crea ella misma la primera vez que entra.

Al crear sin `clave`, la API manda sola el correo de invitación y lo
dice en la respuesta:

```json
{ "id": 12, "nombre": "Pedro Soto", "clave_pendiente": true,
  "claveEnviadaPorCorreo": true }
```

Si el correo no sale, la cuenta **igual queda creada** y la respuesta
trae un aviso:

```json
{ "claveEnviadaPorCorreo": false,
  "avisoCorreo": "La cuenta quedó creada, pero no se pudo enviar el
                  correo de invitación…" }
```

Muéstralo tal cual. Lo que **no** hay que hacer es tratarlo como un
error y pedirle al administrador que reintente: el segundo intento
respondería «ya existe ese correo» y nadie entendería nada.

En el listado, `clave_pendiente` sirve para una etiqueta tipo
«pendiente de primer ingreso», que es la respuesta a «por qué esta
persona no entra».

---

## 3. Campos del formulario

**Agregar:**

- `rut` — se valida el dígito verificador y se guarda normalizado
  (`12345678-5` entra y queda `12.345.678-5`). Un RUT repetido responde
  409 «Ya existe un usuario con ese RUT».
- `telefono` — la columna existía pero la API no lo aceptaba, así que
  hasta ahora se descartaba en silencio.

**Sacar:**

- `clave` y `confirmarClave` del alta.
- **«Nombre de usuario»**. No existe en la base y en el listado
  aparece el correo repetido en esa columna. El correo ya es el
  identificador de ingreso; un segundo identificador único que puede
  divergir del primero es costo sin beneficio. Si lo quieren mantener
  igual, hay que pedirle la columna a Bernardo primero.

---

## 4. Ver y modificar

La pantalla hoy solo ofrece «Desactivar». Los dos endpoints existen
desde antes y la web nunca los llamó:

```
GET /v2/usuarios/:id      el detalle
PUT /v2/usuarios/:id      modificar
```

`PUT` acepta `nombre, email, rut, telefono, roles, activo, web, movil`.
**Los roles que mandes reemplazan el conjunto completo**, no son
diferencias: manda los que quedan marcados.

La contraseña no va por acá; tiene su propio endpoint
(`PATCH /v2/usuarios/:id/clave`).

---

## 5. Mostrar cuándo se modificó

```json
{ "creado_en": "…", "modificado_en": "…",
  "modificado_por_nombre": "Ana Admin",
  "ultimo_acceso_en": "…" }
```

`modificado_en` lo escribe un disparador de la base, no la API. Si
viene con fecha pero `modificado_por_nombre` en null, significa que el
cambio no pasó por la aplicación —un script, un `UPDATE` a mano—, y eso
es información, no un error.

Un `UPDATE` que no cambia nada no mueve la fecha, y un inicio de sesión
tampoco: `ultimo_acceso_en` va aparte justamente para que «modificado»
siga queriendo decir que alguien cambió algo.

---

## 6. Crear y actualizar roles

Lo que faltaba:

```
POST /v2/roles        { nombre, descripcion, web, movil, perfilMovil }
PUT  /v2/roles/:id    los mismos campos, todos opcionales
```

**No hay DELETE, y no es un olvido.** Borrar un rol se lleva por delante
las asignaciones de todos los que lo tenían y eso no se deshace. Para
sacar uno de circulación se le quitan las dos banderas con `PUT`.

Errores que puede responder:

| Código | Cuándo |
|---|---|
| 409 | Ya existe un rol con ese nombre |
| 422 | El perfil móvil solo puede ser `bodega` o `transporte` y exige `movil: true` |

**Un rol sí puede quedar sin web y sin app**: eso es, precisamente,
sacarlo de circulación. La regla de «al menos una de las dos» vale para
**usuarios**, donde una cuenta sin acceso es una persona que no puede
entrar, y no para roles, donde un rol sin banderas es inofensivo.

Una advertencia para la pantalla de edición: **las funciones de la base
comparan los roles por nombre.** `registrar_carga` pide `'bodega'` y
`registrar_entrega` pide `'transporte'`. Renombrar uno de esos dos deja
de funcionar sin ningún error visible desde la API. Conviene avisarlo
en pantalla antes de guardar un cambio de nombre.

---

## 7. Sacar los datos de ejemplo del bundle

El archivo que subiste trae cinco personas inventadas compiladas
adentro:

```
usr-001  Camila Rojas     vendedor@vialnex.cl
usr-003  Marcela Vidal    jefeflota@vialnex.cl
usr-004  Ignacio Torres   admin@vialnex.cl
usr-005  Andrea Pizarro   dashboard@vialnex.cl
         Felipe Araya     bodega@vialnex.cl
```

Van a aparecer el día que la API no responda, mezclados con datos
reales y sin forma de distinguirlos. Hay que borrarlos del código, no
dejarlos como respaldo.

---

## Resumen de endpoints

| | |
|---|---|
| `GET /v2/roles` | la lista, con las tres banderas |
| `POST /v2/roles` | crear |
| `PUT /v2/roles/:id` | modificar |
| `GET /v2/usuarios` | listado |
| `GET /v2/usuarios/:id` | detalle |
| `POST /v2/usuarios` | crear, sin clave |
| `PUT /v2/usuarios/:id` | modificar |
| `DELETE /v2/usuarios/:id` | desactivar |
| `PATCH /v2/usuarios/:id/reactivar` | reactivar |
| `PATCH /v2/usuarios/:id/clave` | cambiar contraseña |

Todos están en `https://api.vialnex.app/api/docs` con sus respuestas
exactas, y el botón **Authorize** deja probarlos antes de escribir el
código.
