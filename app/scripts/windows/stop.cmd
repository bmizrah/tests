@echo off
rem Double-click to stop the family server.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0bayit.ps1" stop
echo.
pause
