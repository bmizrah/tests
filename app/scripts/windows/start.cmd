@echo off
rem Double-click to start the family server.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0bayit.ps1" start
echo.
pause
