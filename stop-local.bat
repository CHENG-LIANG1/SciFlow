@echo off
docker compose down
if errorlevel 1 exit /b 1
echo SciFlow stopped. Local data is preserved in Docker volumes.
