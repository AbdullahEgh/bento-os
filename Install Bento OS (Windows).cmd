@echo off
rem Bento OS - installer for Windows. Double-click this file: a setup window opens.
rem (The plain console installer is still there: mod\installer\install-windows.ps1)
start "" powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0mod\installer\setup-windows.ps1"
