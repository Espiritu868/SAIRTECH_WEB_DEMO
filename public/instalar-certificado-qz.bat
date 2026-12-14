@echo off
:: =====================================================
:: Instalador de Certificado QZ Tray - SairTech OS
:: Doble clic para instalar
:: =====================================================

:: Verificar si tiene privilegios de administrador
net session >nul 2>&1
if %errorLevel% NEQ 0 (
    echo Solicitando permisos de administrador...
    powershell -Command "Start-Process cmd -ArgumentList '/c \"%~f0\"' -Verb RunAs"
    exit /b
)

echo.
echo =============================================
echo    Instalador de Certificado QZ Tray
echo    SairTech OS - OrionSys
echo =============================================
echo.

set QZ_PATH=C:\Program Files\QZ Tray
set OVERRIDE=%QZ_PATH%\override

:: Verificar que QZ Tray esta instalado
if not exist "%QZ_PATH%" (
    echo [ERROR] No se encontro QZ Tray en: %QZ_PATH%
    echo Por favor instale QZ Tray desde: https://qz.io/download/
    pause
    exit /b 1
)

echo [1/4] Descargando certificado desde el servidor...
set CERT_TEMP=%TEMP%\qz-cert-temp.txt

:: Intentar desde localhost primero
powershell -Command "try { Invoke-WebRequest -Uri 'http://localhost:3000/digital-certificate.txt' -OutFile '%CERT_TEMP%' -TimeoutSec 5; Write-Host 'OK localhost' } catch { Write-Host 'FAIL' }" >nul 2>&1

if not exist "%CERT_TEMP%" (
    echo        Localhost no disponible, intentando Cloudflare...
    powershell -Command "try { Invoke-WebRequest -Uri 'https://busy-answered-addition-manga.trycloudflare.com/digital-certificate.txt' -OutFile '%CERT_TEMP%' -TimeoutSec 10; Write-Host 'OK' } catch { Write-Host 'FAIL' }" >nul 2>&1
)

if not exist "%CERT_TEMP%" (
    echo [ERROR] No se pudo descargar el certificado.
    echo Asegurate de que el servidor SairTech este corriendo.
    pause
    exit /b 1
)
echo        Certificado descargado correctamente!

echo [2/4] Cerrando QZ Tray si esta abierto...
taskkill /f /im qz-tray.exe >nul 2>&1
timeout /t 2 /nobreak >nul
echo        Listo.

echo [3/4] Instalando certificado...
if exist "%OVERRIDE%" (
    copy /Y "%OVERRIDE%" "%OVERRIDE%.backup" >nul 2>&1
    echo        Backup del certificado anterior creado.
)
copy /Y "%CERT_TEMP%" "%OVERRIDE%" >nul 2>&1
if %errorLevel% NEQ 0 (
    echo [ERROR] No se pudo copiar el certificado.
    pause
    exit /b 1
)
del "%CERT_TEMP%" >nul 2>&1
echo        Certificado instalado correctamente!

echo [4/4] Reiniciando QZ Tray...
if exist "%QZ_PATH%\qz-tray.exe" (
    start "" "%QZ_PATH%\qz-tray.exe"
    timeout /t 2 /nobreak >nul
    echo        QZ Tray iniciado!
) else (
    echo        Por favor abra QZ Tray manualmente.
)

echo.
echo =============================================
echo    INSTALACION COMPLETADA EXITOSAMENTE
echo =============================================
echo.
echo A partir de ahora QZ Tray confiara en SairTech
echo desde cualquier URL, sin ningun popup.
echo.
pause
