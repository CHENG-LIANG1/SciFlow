@echo off
setlocal
if /I "%SCIFLOW_LANG%"=="zh" chcp 65001 >nul
cd /d "%~dp0"
if "%SCIFLOW_PORT%"=="" set "SCIFLOW_PORT=8000"
docker compose up -d --build --wait
if errorlevel 1 (
  endlocal
  exit /b 1
)
start "" http://127.0.0.1:%SCIFLOW_PORT%
if /I "%SCIFLOW_LANG%"=="zh" (
  echo SciFlow 已启动：http://127.0.0.1:%SCIFLOW_PORT%
) else (
  echo SciFlow is running at http://127.0.0.1:%SCIFLOW_PORT%
)
endlocal
