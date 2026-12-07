@echo off
rem Arranque de CarSystem en Windows: doble clic o "iniciar.bat [opciones]".
rem Requiere Python 3.10+ instalado con la opcion "Add python.exe to PATH".
setlocal
cd /d "%~dp0"

rem El lanzador "py" viene con el instalador de python.org; si no esta, se usa "python".
where py >nul 2>nul
if %errorlevel%==0 (
    py -3 iniciar.py %*
) else (
    where python >nul 2>nul
    if errorlevel 1 (
        echo No se encontro Python. Instalelo desde https://www.python.org/downloads/
        echo y marque la opcion "Add python.exe to PATH" en la primera pantalla.
        pause
        exit /b 1
    )
    python iniciar.py %*
)

rem Deja la ventana abierta si algo fallo, para poder leer el error.
if errorlevel 1 pause
endlocal
