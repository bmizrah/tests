@echo off
rem Double-click to status the family server.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0bayit.ps1" status
echo.
pause
