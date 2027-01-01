@echo off
title CircleUp
cd /d "%~dp0"
echo Starting CircleUp. This can take a minute or two...

docker info >nul 2>&1
if not errorlevel 1 goto run
echo Opening Docker Desktop...
if exist "%LOCALAPPDATA%\Programs\DockerDesktop\Docker Desktop.exe" start "" "%LOCALAPPDATA%\Programs\DockerDesktop\Docker Desktop.exe"
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
set tries=0
:waitdocker
set /a tries+=1
if %tries% gtr 60 goto failed
ping -n 4 127.0.0.1 >nul
docker info >nul 2>&1
if errorlevel 1 goto waitdocker

:run
docker compose up -d
if errorlevel 1 goto failed
set tries=0
:waitsite
set /a tries+=1
if %tries% gtr 60 goto failed
rem 401 means the login service is up and asking for a login
curl -s -m 3 -o nul -w "%%{http_code}" http://localhost:3080/api/users/me 2>nul | findstr 401 >nul
if not errorlevel 1 goto ready
ping -n 3 127.0.0.1 >nul
goto waitsite

:ready
start "" http://localhost:3080
echo CircleUp is open in your browser: http://localhost:3080
ping -n 6 127.0.0.1 >nul
exit /b 0

:failed
echo.
echo CircleUp did not start. Take a picture of this window and ask for help.
pause
exit /b 1
