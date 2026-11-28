
# ==========================================================
# VIALNEX - DEPLOY AUTOMATICO FRONTEND
# Windows PowerShell -> Ubuntu Server -> Nginx
# ==========================================================

$ErrorActionPreference = "Stop"

# CONFIGURACION
$PROJECT_DIR = "C:\Users\Javier Morales\Desktop\VialNex\web"
$SSH_USER = "admin1"
$SSH_HOST = "vialnex"
$SSH_KEY  = "$env:USERPROFILE\.ssh\vialnex_ed25519"
$REMOTE_DIR  = "/var/www/vialnex"
$DOMAIN      = "https://vialnex.app"

$VERSION     = Get-Date -Format "yyyyMMdd-HHmmss"
$PACKAGE     = "vialnex-web-$VERSION.tar.gz"
$PACKAGE_PATH = Join-Path $PROJECT_DIR $PACKAGE
$REMOTE_SCRIPT = Join-Path $env:TEMP "deploy-vialnex-$VERSION.sh"

function Check-ExitCode {
    param([string]$Step)
    if ($LASTEXITCODE -ne 0) {
        throw "ERROR: $Step (exit code $LASTEXITCODE)"
    }
}

try {
    Set-Location $PROJECT_DIR

    Write-Host "`n[1/7] Verificando proyecto..." -ForegroundColor Cyan

    if (!(Test-Path "package.json")) {
        throw "No se encontro package.json"
    }

    # Instalar dependencias usando lockfile
    Write-Host "`n[2/7] Instalando dependencias..." -ForegroundColor Cyan

    if (Test-Path "package-lock.json") {
        npm ci
    }
    else {
        npm install
    }
    Check-ExitCode "Instalacion npm"

    # Compilar Vite
    Write-Host "`n[3/7] Compilando frontend..." -ForegroundColor Cyan

    npm run build
    Check-ExitCode "Build frontend"

    if (!(Test-Path "dist/index.html")) {
        throw "No existe dist/index.html"
    }

    # Empaquetar
    Write-Host "`n[4/7] Generando paquete..." -ForegroundColor Cyan

    tar -czf $PACKAGE_PATH -C dist .
    Check-ExitCode "Empaquetado"

    # Verificar SSH
    Write-Host "`n[5/7] Verificando conexion SSH..." -ForegroundColor Cyan

    ssh "$SSH_USER@$SSH_HOST" "echo SSH_OK"
    Check-ExitCode "Conexion SSH"

    # Subir paquete
    Write-Host "`n[6/7] Subiendo archivos..." -ForegroundColor Cyan

    scp $PACKAGE_PATH "${SSH_USER}@${SSH_HOST}:/home/${SSH_USER}/"
    Check-ExitCode "Transferencia SCP"

    # Script remoto
    $REMOTE_CODE = @'
#!/usr/bin/env bash
set -Eeuo pipefail

PACKAGE="$1"
VERSION="$2"
WEB_DIR="$3"

ARCHIVE="/home/$USER/$PACKAGE"
STAGING="/home/$USER/vialnex-release-$VERSION"
BACKUP="/home/$USER/vialnex-backup-$VERSION.tar.gz"

echo "[SERVER] Comprobando herramientas..."
command -v rsync >/dev/null
command -v tar >/dev/null
sudo -v

test -f "$ARCHIVE"
test -d "$WEB_DIR"

echo "[SERVER] Verificando raiz Nginx..."
if ! sudo nginx -T 2>/dev/null | grep -Fq "root $WEB_DIR;"; then
    echo "ERROR: No se confirmo $WEB_DIR como root Nginx."
    echo "Verificar configuracion antes de publicar."
    exit 1
fi

echo "[SERVER] Preparando archivos..."
mkdir -p "$STAGING"
tar -xzf "$ARCHIVE" -C "$STAGING"
test -f "$STAGING/index.html"

echo "[SERVER] Verificando Nginx..."
sudo nginx -t

echo "[SERVER] Respaldando version actual..."
sudo tar -czf "$BACKUP" -C "$WEB_DIR" .

echo "[SERVER] Publicando version $VERSION..."
sudo rsync -a --delete "$STAGING/" "$WEB_DIR/"

echo "[SERVER] Recargando Nginx..."
if ! sudo nginx -t || ! sudo systemctl reload nginx; then
    echo "[SERVER] Error: restaurando respaldo..."
    RESTORE="/home/$USER/vialnex-restore-$VERSION"
    mkdir -p "$RESTORE"
    tar -xzf "$BACKUP" -C "$RESTORE"
    sudo rsync -a --delete "$RESTORE/" "$WEB_DIR/"
    sudo nginx -t
    sudo systemctl reload nginx
    exit 1
fi

echo "[SERVER] Estado Nginx:"
sudo systemctl is-active nginx

echo "[SERVER] Deploy finalizado."
echo "Version: $VERSION"
echo "Backup: $BACKUP"
'@

    # Crear script Bash temporal en UTF-8 sin BOM
    $UTF8 = New-Object System.Text.UTF8Encoding($false)
    $REMOTE_CODE = $REMOTE_CODE -replace "`r`n", "`n"
    [System.IO.File]::WriteAllText($REMOTE_SCRIPT, $REMOTE_CODE, $UTF8)

    # Subir script
    $REMOTE_SCRIPT_NAME = "deploy-vialnex-$VERSION.sh"

    scp $REMOTE_SCRIPT "${SSH_USER}@${SSH_HOST}:/home/${SSH_USER}/$REMOTE_SCRIPT_NAME"
    Check-ExitCode "Transferencia script"

    # Ejecutar en Ubuntu
    Write-Host "`n[7/7] Publicando en Ubuntu..." -ForegroundColor Cyan

    ssh -t "$SSH_USER@$SSH_HOST" "bash /home/$SSH_USER/$REMOTE_SCRIPT_NAME '$PACKAGE' '$VERSION' '$REMOTE_DIR'"
    Check-ExitCode "Despliegue remoto"

    # Verificar URL publica
    Write-Host "`nVerificando dominio..." -ForegroundColor Cyan

    $response = Invoke-WebRequest -Uri $DOMAIN -UseBasicParsing -TimeoutSec 30
    if ($response.StatusCode -ne 200) {
        throw "Respuesta HTTP inesperada: $($response.StatusCode)"
    }

    Write-Host "`n====================================" -ForegroundColor Green
    Write-Host "   VIALNEX DEPLOY COMPLETADO" -ForegroundColor Green
    Write-Host "====================================" -ForegroundColor Green
    Write-Host "Version: $VERSION"
    Write-Host "URL: $DOMAIN"
    Write-Host "Servidor: $SSH_HOST"
    Write-Host "Directorio: $REMOTE_DIR"
    Write-Host "Backup: vialnex-backup-$VERSION.tar.gz"

}
catch {
    Write-Host "`nDEPLOY FALLIDO: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
finally {
    if (Test-Path $REMOTE_SCRIPT) {
        Remove-Item $REMOTE_SCRIPT -Force
    }
}
