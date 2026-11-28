#Requires -Version 5.1
<#
    vialNex - Construir el APK de la app movil
    ------------------------------------------
    Corre las comprobaciones que fallan RAPIDO antes de encolar el build,
    porque la cola de EAS tarda entre 15 y 25 minutos y un error de tipos
    recien se descubre al final de ese rato.

    Uso:   .\construir-apk.ps1
           .\construir-apk.ps1 -SinRevisar     (se salta tsc y expo-doctor)
           .\construir-apk.ps1 -Produccion     (genera .aab para Play Store)

    No borra ni modifica nada por su cuenta: lo unico que escribe es el
    commit, y solo si lo confirmas.
#>

param(
    [switch]$SinRevisar,
    [switch]$Produccion
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

$perfil = if ($Produccion) { 'production' } else { 'preview' }
$salida = if ($Produccion) { 'app-bundle (.aab, para Play Store)' } else { 'APK (para instalar en los telefonos)' }

function Paso([string]$n, [string]$t) {
    Write-Host ''
    Write-Host "[$n] $t" -ForegroundColor Cyan
}
function Bien([string]$t) { Write-Host "     OK   $t" -ForegroundColor Green }
function Ojo ([string]$t) { Write-Host "     ojo  $t" -ForegroundColor Yellow }
function Alto([string]$t) { Write-Host "     ALTO $t" -ForegroundColor Red }

Write-Host ''
Write-Host '  vialNex - build de la app movil' -ForegroundColor White
Write-Host "  perfil: $perfil  ->  $salida" -ForegroundColor DarkGray
Write-Host '  ----------------------------------------------------' -ForegroundColor DarkGray

# ---------------------------------------------------------------- 1
Paso 1 'Herramientas'

try {
    $nodeV = (& node --version) 2>$null
    Bien "node $nodeV"
} catch {
    Alto 'No se encontro node. Instalalo antes de seguir.'
    exit 1
}

if (-not (Test-Path '.\app.json')) {
    Alto 'Este script tiene que estar DENTRO de la carpeta vialnex-movil.'
    exit 1
}
Bien 'app.json encontrado'

if (-not (Test-Path '.\node_modules')) {
    Ojo 'Falta node_modules. Instalando...'
    & npm install
    if ($LASTEXITCODE -ne 0) { Alto 'npm install fallo.'; exit 1 }
}
Bien 'node_modules presente'

# ---------------------------------------------------------------- 2
Paso 2 'Cuenta de EAS'

$quien = (& npx --yes eas-cli whoami) 2>&1 | Out-String
if ($quien -match 'Not logged in' -or $LASTEXITCODE -ne 0) {
    Ojo 'No hay sesion de EAS. Se abre el login ahora.'
    & npx --yes eas-cli login
    if ($LASTEXITCODE -ne 0) { Alto 'No se pudo iniciar sesion.'; exit 1 }
} else {
    Bien ("sesion de " + $quien.Trim())
}

# ---------------------------------------------------------------- 3
if (-not $SinRevisar) {
    Paso 3 'Revision de tipos (lo que evita perder la cola)'

    & npx tsc --noEmit
    if ($LASTEXITCODE -ne 0) {
        Alto 'Hay errores de tipos. El build va a fallar igual: corrigelos primero.'
        exit 1
    }
    Bien 'sin errores de tipos'

    Paso 4 'expo-doctor'
    & npx --yes expo-doctor
    if ($LASTEXITCODE -ne 0) {
        Ojo 'expo-doctor reporto observaciones (arriba).'
        $r = Read-Host '     Seguir igual? (s/N)'
        if ($r -ne 's' -and $r -ne 'S') { exit 1 }
    } else {
        Bien 'expo-doctor sin observaciones'
    }
} else {
    Ojo 'Revisiones omitidas por -SinRevisar'
}

# ---------------------------------------------------------------- 5
Paso 5 'Estado del repositorio'

$sucio = (& git status --porcelain) 2>$null
if ($LASTEXITCODE -ne 0) {
    Ojo 'Esta carpeta no es un repositorio git. Se sigue sin commit.'
} elseif ([string]::IsNullOrWhiteSpace($sucio)) {
    Bien 'todo commiteado'
} else {
    $n = ($sucio -split "`n" | Where-Object { $_.Trim() }).Count
    Ojo "$n archivos sin commit. El APK se construye desde lo que hay en disco,"
    Ojo 'asi que el build funciona igual, pero si el equipo se cae pierdes el trabajo.'
    Write-Host ''
    & git status --short
    Write-Host ''
    $r = Read-Host '     Hacer commit ahora? (S/n)'
    if ($r -ne 'n' -and $r -ne 'N') {
        $msg = Read-Host '     Mensaje (Enter = "SDK 58, marca nueva y cierre de ruta")'
        if ([string]::IsNullOrWhiteSpace($msg)) {
            $msg = 'SDK 58, marca nueva y cierre de ruta'
        }
        & git add -A
        & git commit -m $msg
        if ($LASTEXITCODE -eq 0) { Bien 'commit hecho' } else { Ojo 'el commit no se completo' }
    }
}

# ---------------------------------------------------------------- 6
Paso 6 'Build en EAS'

Write-Host ''
Write-Host "     Se va a encolar un build $perfil para Android." -ForegroundColor White
Write-Host '     Tarda entre 15 y 25 minutos. Podes cerrar la ventana:' -ForegroundColor DarkGray
Write-Host '     el build sigue en el servidor y el enlace queda en expo.dev.' -ForegroundColor DarkGray
Write-Host ''
$r = Read-Host '     Encolar? (S/n)'
if ($r -eq 'n' -or $r -eq 'N') {
    Write-Host '     Cancelado.' -ForegroundColor DarkGray
    exit 0
}

& npx --yes eas-cli build --platform android --profile $perfil

if ($LASTEXITCODE -ne 0) {
    Write-Host ''
    Alto 'El build fallo o se cancelo. El detalle completo esta en expo.dev.'
    exit 1
}

Write-Host ''
Write-Host '  Listo. Descarga el archivo desde el enlace que quedo arriba,' -ForegroundColor Green
Write-Host '  o con:  npx eas-cli build:list --platform android --limit 1' -ForegroundColor Green
Write-Host ''
Write-Host '  Para instalarlo en el telefono: abri el enlace desde el propio' -ForegroundColor DarkGray
Write-Host '  telefono y permiti la instalacion de origenes desconocidos.' -ForegroundColor DarkGray
Write-Host ''
