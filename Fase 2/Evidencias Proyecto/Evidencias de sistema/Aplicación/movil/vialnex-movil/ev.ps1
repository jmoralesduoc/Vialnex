#Requires -Version 5.1
<#
    vialNex - Evidencia de la prueba en emulador
    --------------------------------------------
    Captura, graba y lleva la cuenta de los 48 casos mientras pruebas,
    que es la única forma de que al terminar tengas el anexo listo en
    vez de una tarde de trabajo por delante.

    Uso:

      .\ev.ps1 foto 2.4 "tres codigos seguidos con lector"
      .\ev.ps1 video 5.3 "entrega completa con firma"
      .\ev.ps1 ok 2.4
      .\ev.ps1 falla 5.4 "la firma sale en blanco"
      .\ev.ps1 na 4.3 "sin ventas con ventana horaria"
      .\ev.ps1 resumen

    Todo queda en .\evidencia\ junto a un resultados.csv.
#>

param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet('foto', 'video', 'ok', 'falla', 'na', 'resumen', 'ayuda')]
    [string]$Accion,

    [Parameter(Position = 1)]
    [string]$Caso,

    [Parameter(Position = 2, ValueFromRemainingArguments = $true)]
    [string[]]$Texto
)

$ErrorActionPreference = 'Stop'
$CARPETA = Join-Path $PSScriptRoot 'evidencia'
$CSV     = Join-Path $CARPETA 'resultados.csv'
$nota    = ($Texto -join ' ').Trim()

if (-not (Test-Path $CARPETA)) { New-Item -ItemType Directory -Path $CARPETA | Out-Null }
if (-not (Test-Path $CSV)) {
    'caso;resultado;nota;archivo;momento' | Out-File $CSV -Encoding utf8
}

function Limpio([string]$s) {
    if (-not $s) { return '' }
    $s = $s -replace '[áàä]', 'a' -replace '[éèë]', 'e' -replace '[íìï]', 'i' `
            -replace '[óòö]', 'o' -replace '[úùü]', 'u' -replace 'ñ', 'n'
    ($s -replace '[^a-zA-Z0-9]+', '_').Trim('_').ToLower()
}

function HayDispositivo {
    $d = (& adb devices) 2>$null | Select-String -Pattern "`tdevice$"
    if (-not $d) {
        Write-Host '  No hay ningun emulador ni telefono conectado.' -ForegroundColor Red
        Write-Host '  Revisa con: adb devices' -ForegroundColor DarkGray
        exit 1
    }
}

function Anotar($caso, $resultado, $nota, $archivo) {
    $linea = '{0};{1};{2};{3};{4}' -f $caso, $resultado, $nota, $archivo,
             (Get-Date -Format 'yyyy-MM-dd HH:mm')
    $linea | Out-File $CSV -Encoding utf8 -Append
}

switch ($Accion) {

    'foto' {
        if (-not $Caso) { Write-Host '  Falta el numero del caso.' -ForegroundColor Red; exit 1 }
        HayDispositivo
        $nombre = "caso_$($Caso)_$(Limpio $nota).png" -replace '_\.png$', '.png'
        $destino = Join-Path $CARPETA $nombre
        & adb exec-out screencap -p > $destino
        if ((Get-Item $destino).Length -lt 1000) {
            Write-Host '  La captura salio vacia. El emulador puede estar bloqueado.' -ForegroundColor Yellow
        } else {
            Write-Host "  Guardada: evidencia\$nombre" -ForegroundColor Green
        }
    }

    'video' {
        if (-not $Caso) { Write-Host '  Falta el numero del caso.' -ForegroundColor Red; exit 1 }
        HayDispositivo
        $nombre = "caso_$($Caso)_$(Limpio $nota).mp4" -replace '_\.mp4$', '.mp4'
        $destino = Join-Path $CARPETA $nombre

        Write-Host ''
        Write-Host '  Grabando. Haz el caso en el emulador.' -ForegroundColor Cyan
        Write-Host '  Enter para cortar  (limite de adb: 3 minutos)' -ForegroundColor DarkGray
        Write-Host ''

        $job = Start-Job -ScriptBlock {
            & adb shell screenrecord --time-limit 180 /sdcard/ev_tmp.mp4
        }
        Read-Host | Out-Null

        # Ctrl-C al proceso del dispositivo: sin esto el mp4 queda sin cerrar
        & adb shell "pkill -INT screenrecord" 2>$null
        Start-Sleep -Seconds 3
        Stop-Job $job -ErrorAction SilentlyContinue
        Remove-Job $job -Force -ErrorAction SilentlyContinue

        & adb pull /sdcard/ev_tmp.mp4 $destino 2>$null | Out-Null
        & adb shell rm -f /sdcard/ev_tmp.mp4 2>$null

        if (Test-Path $destino) {
            $mb = [math]::Round((Get-Item $destino).Length / 1MB, 1)
            Write-Host "  Guardado: evidencia\$nombre  ($mb MB)" -ForegroundColor Green
        } else {
            Write-Host '  No se pudo traer el video.' -ForegroundColor Red
        }
    }

    { $_ -in 'ok', 'falla', 'na' } {
        if (-not $Caso) { Write-Host '  Falta el numero del caso.' -ForegroundColor Red; exit 1 }
        $archivos = Get-ChildItem $CARPETA -Filter "caso_$($Caso)_*" -ErrorAction SilentlyContinue
        $lista = ($archivos | ForEach-Object { $_.Name }) -join ' | '
        Anotar $Caso $Accion $nota $lista

        $color = switch ($Accion) { 'ok' { 'Green' } 'falla' { 'Red' } default { 'Yellow' } }
        $etiqueta = switch ($Accion) {
            'ok'    { 'APROBADO' }
            'falla' { 'FALLA' }
            'na'    { 'NO APLICA' }
        }
        Write-Host "  $Caso  ->  $etiqueta $(if($nota){": $nota"})" -ForegroundColor $color
    }

    'resumen' {
        if (-not (Test-Path $CSV)) { Write-Host '  Todavia no hay resultados.'; exit 0 }
        $filas = Import-Csv $CSV -Delimiter ';' | Where-Object { $_.caso }
        $ok = @($filas | Where-Object resultado -eq 'ok').Count
        $fa = @($filas | Where-Object resultado -eq 'falla').Count
        $na = @($filas | Where-Object resultado -eq 'na').Count

        Write-Host ''
        Write-Host '  RECORRIDO DE PRUEBA - vialNex' -ForegroundColor White
        Write-Host '  ----------------------------------------' -ForegroundColor DarkGray
        Write-Host ("  Aprobados   {0,3}" -f $ok) -ForegroundColor Green
        Write-Host ("  Fallidos    {0,3}" -f $fa) -ForegroundColor Red
        Write-Host ("  No aplican  {0,3}" -f $na) -ForegroundColor Yellow
        Write-Host ("  Sin probar  {0,3}  (de 48)" -f (48 - $ok - $fa - $na)) -ForegroundColor DarkGray
        Write-Host ''

        if ($fa) {
            Write-Host '  Lo que fallo:' -ForegroundColor Red
            $filas | Where-Object resultado -eq 'falla' | ForEach-Object {
                Write-Host ("    {0,-6} {1}" -f $_.caso, $_.nota)
            }
            Write-Host ''
        }
        $capturas = @(Get-ChildItem $CARPETA -Filter 'caso_*' -ErrorAction SilentlyContinue).Count
        Write-Host "  $capturas archivos de evidencia en evidencia\" -ForegroundColor DarkGray
        Write-Host ''
    }

    'ayuda' {
        Get-Help $PSCommandPath -Detailed
    }
}
