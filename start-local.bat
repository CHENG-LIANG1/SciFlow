@echo off
if "%SCIFLOW_PORT%"=="" set "SCIFLOW_PORT=8000"
docker compose up -d --build --wait
if errorlevel 1 exit /b 1
start "" http://127.0.0.1:%SCIFLOW_PORT%
echo SciFlow is running at http://127.0.0.1:%SCIFLOW_PORT%
