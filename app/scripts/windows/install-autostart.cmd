@echo off
rem Double-click to install the family server.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0bayit.ps1" install
echo.
pause
