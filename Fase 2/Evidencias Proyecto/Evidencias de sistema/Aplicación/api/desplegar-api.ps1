<#
.SYNOPSIS
  Despliega la API de vialNex en el servidor: compila en local, sube src, compila como vialnex,
  reinicia el servicio y, si algo falla, vuelve sola a la versión anterior.

.EJEMPLOS
  # Desde la carpeta de la API (api-cancelar):
  .\desplegar-api.ps1 -Servidor admin1@IP_DEL_SERVIDOR

  # Si cambió package.json (dependencia nueva):
  .\desplegar-api.ps1 -Servidor admin1@IP_DEL_SERVIDOR -ConDependencias

  # Si el script está en otra carpeta:
  .\desplegar-api.ps1 -Servidor admin1@IP_DEL_SERVIDOR -Carpeta "C:\Users\Javier Morales\Desktop\VialNex\api-cancelar"
#>
param(
  [Parameter(Mandatory = $true)][string]$Servidor,
  [string]$Carpeta = (Get-Location).Path,
  [switch]$ConDependencias,
  [switch]$SinCompilarLocal
)

$ErrorActionPreference = 'Stop'
function Paso($t) { Write-Host "`n== $t" -ForegroundColor Cyan }

Set-Location $Carpeta
if (-not (Test-Path 'src') -or -not (Test-Path 'package.json')) {
  throw "En '$Carpeta' no están src ni package.json. Corre el script desde la carpeta de la API o usa -Carpeta."
}

# 1. Compilar en local: si no compila aquí, no se sube nada
if (-not $SinCompilarLocal) {
  Paso 'Compilando en local'
  npm run build
  if ($LASTEXITCODE -ne 0) { throw 'La compilación local falló: no se subió nada.' }
}

# 2. Empaquetar
Paso 'Empaquetando'
$paquete = Join-Path $env:TEMP 'api-deploy.tar.gz'
Remove-Item $paquete -ErrorAction SilentlyContinue
$items = @('src')
if ($ConDependencias) { $items += 'package.json'; if (Test-Path 'package-lock.json') { $items += 'package-lock.json' } }
tar -czf $paquete @items
if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear el paquete.' }
Write-Host ("Paquete: {0:N0} KB ({1})" -f ((Get-Item $paquete).Length / 1KB), ($items -join ', '))

# 3. Script que corre en el servidor (con vuelta atrás automática)
$remoto = @'
#!/bin/bash
set -u
API=/opt/vialnex/api
PAQ=/tmp/api-deploy.tar.gz
DEPS=__DEPS__
RESP=/tmp/respaldo-api-$(date +%Y%m%d-%H%M%S).tar.gz

volver() {
  echo
  echo "ERROR: $1"
  echo "Volviendo a la versión anterior desde $RESP ..."
  cd "$API"
  sudo rm -rf src dist
  sudo tar -xzf "$RESP" -C "$API"
  sudo chown -R vialnex:vialnex src dist package.json
  [ -f package-lock.json ] && sudo chown vialnex:vialnex package-lock.json
  if [ "$DEPS" = 1 ]; then sudo -u vialnex npm ci; fi
  sudo systemctl restart vialnex-api
  sleep 6
  echo "Servicio tras volver atrás: $(systemctl is-active vialnex-api)"
  rm -f "$0"
  exit 1
}

cd "$API" || { echo "No existe $API"; exit 1; }
sudo -v || exit 1

echo "== Respaldo"
BK="src dist package.json"; [ -f package-lock.json ] && BK="$BK package-lock.json"
sudo tar -czf "$RESP" $BK || { echo "No se pudo respaldar: no se tocó nada."; exit 1; }
echo "Respaldo en $RESP"

echo "== Instalando código nuevo"
sudo rm -rf src
sudo tar -xzf "$PAQ" -C "$API" || volver "no se pudo descomprimir el paquete"
sudo chown -R vialnex:vialnex src package.json
[ -f package-lock.json ] && sudo chown vialnex:vialnex package-lock.json

if [ "$DEPS" = 1 ]; then
  echo "== npm ci (dependencias)"
  sudo -u vialnex npm ci || volver "npm ci falló"
fi

echo "== Compilando como vialnex"
sudo rm -f dist/tsconfig.tsbuildinfo
sudo -u vialnex npm run build || volver "la compilación falló"
[ -f dist/main.js ] || volver "no se generó dist/main.js"

echo "== Reiniciando servicio"
sudo systemctl restart vialnex-api
sleep 8
systemctl is-active --quiet vialnex-api || volver "el servicio no quedó activo"

if sudo journalctl -u vialnex-api --since "-12 s" --no-pager | grep -iE 'error|exception'; then
  echo "AVISO: hay líneas de error en el arranque (arriba). El servicio está activo; revisa si importan."
fi

# Dejar solo los 5 respaldos más recientes
ls -1t /tmp/respaldo-api-*.tar.gz 2>/dev/null | tail -n +6 | xargs -r sudo rm -f
rm -f "$PAQ" "$0"
echo
echo "OK: API desplegada y activa. Respaldo: $RESP"
'@
$remoto = $remoto.Replace('__DEPS__', $(if ($ConDependencias) { '1' } else { '0' })) -replace "`r`n", "`n"
$scriptLocal = Join-Path $env:TEMP 'desplegar_api.sh'
[IO.File]::WriteAllText($scriptLocal, $remoto, (New-Object Text.UTF8Encoding $false))

# 4. Subir y ejecutar
Paso "Subiendo a $Servidor"
scp $paquete "${Servidor}:/tmp/api-deploy.tar.gz"
if ($LASTEXITCODE -ne 0) { throw 'scp falló al subir el paquete.' }
scp $scriptLocal "${Servidor}:/tmp/desplegar_api.sh"
if ($LASTEXITCODE -ne 0) { throw 'scp falló al subir el script.' }

Paso 'Desplegando en el servidor (pedirá la clave de sudo)'
ssh -t $Servidor 'bash /tmp/desplegar_api.sh'
$rc = $LASTEXITCODE
Remove-Item $paquete, $scriptLocal -ErrorAction SilentlyContinue

if ($rc -eq 0) {
  Write-Host "`nDespliegue terminado." -ForegroundColor Green
} else {
  Write-Host "`nEl despliegue falló y se volvió a la versión anterior. Revisa los mensajes de arriba." -ForegroundColor Red
  exit 1
}
