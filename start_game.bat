@echo off
setlocal
title Lumenweave - local server
cd /d "%~dp0"

echo.
echo    L U M E N W E A V E
echo    ------------------------------------------
echo    weaving a local server for the game...
echo.

rem ---------------------------------------------------------------
rem  find a runtime: Python preferred, then Node.js
rem ---------------------------------------------------------------
set "RUNTIME="

where python >nul 2>nul
if not errorlevel 1 set "RUNTIME=python"

if not defined RUNTIME (
    where py >nul 2>nul
    if not errorlevel 1 set "RUNTIME=py"
)

if not defined RUNTIME (
    where node >nul 2>nul
    if not errorlevel 1 set "RUNTIME=node"
)

if not defined RUNTIME (
    echo    [X] No runtime found.
    echo        Install Python 3 or Node.js, then run this launcher again.
    echo.
    pause
    exit /b 1
)

if "%RUNTIME%"=="node" (
    echo    [OK] Node.js detected - starting server via serve.js
    echo.
    node serve.js
    goto :end
)

echo    [OK] Python detected - starting server via serve.py
echo.
python serve.py
if errorlevel 1 py serve.py

:end
echo.
pause