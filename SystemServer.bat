@echo off
setlocal
cd /d "%~dp0"
title SDE_GHOST_SERVER
echo ========================================
echo  Smart Data Enterprise - Central Core
echo  Port 5000 - Live Crawl Terminal
echo ========================================
echo.
node server.js
pause
