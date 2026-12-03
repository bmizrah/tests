@echo off
rem Double-click to update the family server.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0bayit.ps1" update
echo.
pause
