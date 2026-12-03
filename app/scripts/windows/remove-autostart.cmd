@echo off
rem Double-click to remove the family server.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0bayit.ps1" remove
echo.
pause
