@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Instalando dependencias por primera vez...
  call npm install
)
if not exist build\icon.ico call npm run icono
call npm run instalador
echo.
echo Instalador creado en la carpeta dist-instalador
pause
