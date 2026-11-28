// Node 24. Verifica el servicio real con un pool simulado; no reemplaza pruebas HTTP/PostgreSQL.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');
class HttpError extends Error {}
function cargar(archivo, nombres) {
  let codigo = fs.readFileSync(path.join(__dirname, '../src/documentacion-vehicular', archivo), 'utf8');
  if (archivo === 'controller.ts') codigo = codigo.slice(0, codigo.indexOf('@Catch()'));
  codigo = codigo.replace(/^import[\s\S]*?;\s*/gm, '')
    .replace(/@Injectable\(\)/g, '').replace(/@Inject\(POOL_PG\)/g, '')
    .replace(/\bexport /g, '');
  codigo = stripTypeScriptTypes(codigo, { mode: 'transform' });
  return vm.runInNewContext(codigo + '\n;({' + nombres.join(',') + '})', {
    URL, BadRequestException: HttpError, NotFoundException: HttpError, ForbiddenException: HttpError,
  });
}
const { DocumentacionService, validateDocument } = cargar('service.ts', ['DocumentacionService', 'validateDocument']);
const { puedeDocumentacion } = cargar('guard.ts', ['puedeDocumentacion']);
const { exigirId } = cargar('controller.ts', ['exigirId']);
const documento = () => ({ tipo_codigo: 'soap', vigente_desde: '2026-01-01',
  vence_en: '2026-12-31', archivo_url: 'https://ejemplo.cl/soap.pdf' });
function pool(responder) {
  const llamadas = [];
  const cliente = {
    async query(sql, valores) { llamadas.push({ sql, valores }); return responder(sql, valores); },
    release() { llamadas.push({ sql: 'RELEASE' }); },
  };
  return { llamadas, query: cliente.query, connect: async () => cliente };
}
test('admite URL HTTPS y referencia del servicio de fotografías', () => {
  validateDocument(documento());
  validateDocument({ ...documento(), archivo_url: '/api/v2/archivos/2026-10/' + 'a'.repeat(32) + '.jpg' });
});
test('rechaza URL ejecutable, HTTP, credenciales y ruta ajena', () => {
  for (const archivo_url of ['javascript:alert(1)', 'http://ejemplo.cl/a', 'https://u:p@ejemplo.cl/a', '/etc/passwd', '//ejemplo.cl/a'])
    assert.throws(() => validateDocument({ ...documento(), archivo_url }));
});
test('rechaza fecha inexistente y vencimiento anterior', () => {
  assert.throws(() => validateDocument({ ...documento(), vigente_desde: '2026-02-30' }));
  assert.throws(() => validateDocument({ ...documento(), vence_en: '2025-12-31' }));
});
test('IDs positivos sin pérdida de precisión', () => {
  assert.equal(exigirId('9223372036854775807'), '9223372036854775807');
  for (const id of ['0', '-1', '1 OR 1=1', '9223372036854775808', '1.5']) assert.throws(() => exigirId(id));
});
test('permisos de lectura y escritura sin renombrar roles móviles', () => {
  assert.equal(puedeDocumentacion(['despachador'], false), true);
  assert.equal(puedeDocumentacion(['despachador'], true), false);
  assert.equal(puedeDocumentacion(['jefe_flota'], true), true);
  assert.equal(puedeDocumentacion(['administrador/Web'], true), true);
  for (const rol of ['bodega/Movil', 'transporte/Movil', 'administrador_falso'])
    assert.equal(puedeDocumentacion([rol], true), false);
});
test('registro usa actor autenticado, conserva historial y confirma transacción', async () => {
  const p = pool((sql) => ({ rows: sql.includes('SELECT id') ? [{ id: '1' }]
    : sql.includes('SELECT codigo') ? [{ nombre: 'SOAP' }]
    : sql.includes('INSERT INTO') ? [{ id: '99' }] : [] }));
  const resultado = await new DocumentacionService(p).registrar('1', '3', documento());
  assert.equal(resultado.id, '99');
  const insert = p.llamadas.find(x => x.sql.includes('INSERT INTO'));
  assert.equal(insert.valores[8], '3');
  assert.equal(p.llamadas.some(x => /DELETE|UPDATE/.test(x.sql.replace('FOR UPDATE', ''))), false);
  assert.equal(p.llamadas.at(-2).sql, 'COMMIT');
  assert.equal(p.llamadas.at(-1).sql, 'RELEASE');
});
test('tipo inactivo revierte la operación y libera la conexión', async () => {
  const p = pool(sql => ({ rows: sql.includes('SELECT id') ? [{ id: '1' }] : [] }));
  await assert.rejects(() => new DocumentacionService(p).registrar('1', '3', documento()));
  assert.equal(p.llamadas.some(x => x.sql.includes('INSERT INTO')), false);
  assert.equal(p.llamadas.at(-2).sql, 'ROLLBACK');
  assert.equal(p.llamadas.at(-1).sql, 'RELEASE');
});
test('fallo de escritura revierte y libera', async () => {
  const p = pool(sql => {
    if (sql.includes('INSERT INTO')) throw new Error('fallo simulado');
    return { rows: sql.includes('SELECT id') ? [{ id: '1' }]
      : sql.includes('SELECT codigo') ? [{ nombre: 'SOAP' }] : [] };
  });
  await assert.rejects(() => new DocumentacionService(p).registrar('1', '3', documento()));
  assert.equal(p.llamadas.at(-2).sql, 'ROLLBACK');
  assert.equal(p.llamadas.at(-1).sql, 'RELEASE');
});
test('anulación exige motivo', async () => {
  const p = pool(() => ({ rows: [] }));
  await assert.rejects(() => new DocumentacionService(p).anular('1', '3', '  '));
  assert.equal(p.llamadas.length, 0);
});
test('anulación repetida no duplica observaciones', async () => {
  const p = pool(sql => ({ rows: sql.includes('SELECT *') ? [{ id: '1', anulado: true }] : [] }));
  await new DocumentacionService(p).anular('1', '3', 'duplicado');
  assert.equal(p.llamadas.some(x => x.sql.includes('UPDATE')), true); // bloqueo FOR UPDATE
  assert.equal(p.llamadas.some(x => x.sql.startsWith('UPDATE')), false);
});
test('monitoreo parametriza filtro y paginación', async () => {
  const p = pool(sql => ({ rows: sql.includes('COUNT') ? [{ total: '0' }] : [] }));
  await new DocumentacionService(p).monitoreo({ patente: "x' OR 1=1 --", limit: 10, offset: 0 });
  assert.equal(p.llamadas.some(x => x.sql.includes("x' OR")), false);
  assert.equal(p.llamadas[1].valores[0], "x' OR 1=1 --");
});
test('detalle de vehículo inexistente responde con error', async () => {
  const p = pool(() => ({ rows: [] }));
  await assert.rejects(() => new DocumentacionService(p).detalle('999'));
});
