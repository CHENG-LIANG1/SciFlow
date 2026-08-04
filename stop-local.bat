@echo off
setlocal
if /I "%SCIFLOW_LANG%"=="zh" chcp 65001 >nul
cd /d "%~dp0"
docker compose down
if errorlevel 1 (
  endlocal
  exit /b 1
)
if /I "%SCIFLOW_LANG%"=="zh" (
  echo SciFlow 已停止，本机 Docker 卷中的数据会继续保留。
) else (
  echo SciFlow stopped. Local data is preserved in Docker volumes.
)
endlocal
