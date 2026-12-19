@echo off
rem TRAZEAI: double-click this file. It sets up everything inside this folder and opens the website.
setlocal
title TRAZEAI
cd /d "%~dp0"
set "UV=%~dp0.tools\uv.exe"
if exist "%UV%" goto env
echo Getting the installer (uv) into this folder...
set "UV_INSTALL_DIR=%~dp0.tools"
set "UV_NO_MODIFY_PATH=1"
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol='Tls12'; irm https://astral.sh/uv/install.ps1 | iex"
if not exist "%UV%" goto bad
:env
if exist ".venv\Scripts\python.exe" goto run
echo Making a Python 3.12 environment in .venv...
"%UV%" venv --clear --python cpython-3.12-windows-x86_64-none .venv
if errorlevel 1 goto bad
:run
".venv\Scripts\python.exe" scripts\start.py %*
if errorlevel 1 goto bad
exit /b 0
:bad
echo.
echo Something went wrong. Check the internet connection and start this file again.
if not defined CI pause
exit /b 1
