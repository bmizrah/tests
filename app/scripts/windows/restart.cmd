@echo off
rem Double-click to restart the family server.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0bayit.ps1" restart
echo.
pause
