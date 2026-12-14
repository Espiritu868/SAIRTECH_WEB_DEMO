# =====================================================
# Instalador de Certificado QZ Tray - SairTech OS
# Ejecutar con doble clic en la computadora destino
# =====================================================

# Auto-elevar a administrador si no lo es
if (-NOT ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "Solicitando permisos de administrador..." -ForegroundColor Yellow
    Start-Process PowerShell -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"" -Verb RunAs
    Exit
}

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "   Instalador de Certificado QZ Tray" -ForegroundColor Cyan
Write-Host "   SairTech OS - OrionSys" -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host ""

# Ruta destino del certificado en QZ Tray
$qzTrayPath = "C:\Program Files\QZ Tray"
$overridePath = "$qzTrayPath\override"

# Verificar que QZ Tray esta instalado
if (-NOT (Test-Path $qzTrayPath)) {
    Write-Host "[ERROR] No se encontro QZ Tray en: $qzTrayPath" -ForegroundColor Red
    Write-Host "Por favor, instale QZ Tray primero desde: https://qz.io/download/" -ForegroundColor Yellow
    Read-Host "Presione ENTER para salir"
    Exit 1
}

Write-Host "[1/4] Descargando certificado desde el servidor..." -ForegroundColor Green

# Intentar descargar desde localhost primero, luego desde Cloudflare
$certContent = $null
$urls = @(
    "http://localhost:3000/digital-certificate.txt",
    "https://busy-answered-addition-manga.trycloudflare.com/digital-certificate.txt"
)

foreach ($url in $urls) {
    try {
        Write-Host "       Intentando: $url" -ForegroundColor Gray
        $certContent = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5 | Select-Object -ExpandProperty Content
        Write-Host "       Descarga exitosa!" -ForegroundColor Green
        break
    } catch {
        Write-Host "       No disponible, intentando siguiente..." -ForegroundColor Yellow
    }
}

if (-NOT $certContent) {
    Write-Host "[ERROR] No se pudo descargar el certificado." -ForegroundColor Red
    Write-Host "Asegurate de que el servidor SairTech este corriendo." -ForegroundColor Yellow
    Read-Host "Presione ENTER para salir"
    Exit 1
}

Write-Host "[2/4] Cerrando QZ Tray si esta abierto..." -ForegroundColor Green
try {
    $qzProcess = Get-Process -Name "qz-tray" -ErrorAction SilentlyContinue
    if ($qzProcess) {
        $qzProcess | Stop-Process -Force
        Start-Sleep -Seconds 2
        Write-Host "       QZ Tray cerrado correctamente." -ForegroundColor Green
    } else {
        Write-Host "       QZ Tray no estaba abierto." -ForegroundColor Gray
    }
} catch {
    Write-Host "       No se pudo cerrar QZ Tray." -ForegroundColor Yellow
}

Write-Host "[3/4] Instalando certificado..." -ForegroundColor Green
try {
    if (Test-Path $overridePath) {
        Copy-Item -Path $overridePath -Destination "$overridePath.backup" -Force
        Write-Host "       Backup del certificado anterior creado." -ForegroundColor Gray
    }
    Set-Content -Path $overridePath -Value $certContent -Encoding UTF8 -Force
    Write-Host "       Certificado instalado en: $overridePath" -ForegroundColor Green
} catch {
    Write-Host "[ERROR] No se pudo instalar el certificado: $_" -ForegroundColor Red
    Read-Host "Presione ENTER para salir"
    Exit 1
}

Write-Host "[4/4] Reiniciando QZ Tray..." -ForegroundColor Green
try {
    $qzExe = "$qzTrayPath\qz-tray.exe"
    if (Test-Path $qzExe) {
        Start-Process -FilePath $qzExe
        Start-Sleep -Seconds 2
        Write-Host "       QZ Tray iniciado correctamente." -ForegroundColor Green
    } else {
        Write-Host "       Por favor abra QZ Tray manualmente." -ForegroundColor Yellow
    }
} catch {
    Write-Host "       Por favor abra QZ Tray manualmente." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "   INSTALACION COMPLETADA EXITOSAMENTE" -ForegroundColor Green
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "A partir de ahora, QZ Tray confiara automaticamente" -ForegroundColor White
Write-Host "en el sistema SairTech desde cualquier URL." -ForegroundColor White
Write-Host ""
Read-Host "Presione ENTER para cerrar"
