@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0\.."

set "HOST_DIR=%CD%\native-host"
set "NODE=%ProgramFiles%\nodejs\node.exe"
if not exist "%NODE%" set "NODE=node"

set "BOOT_CMD=%HOST_DIR%\boot-wrapper.cmd"
echo @echo off>"%BOOT_CMD%"
echo "%NODE%" "%HOST_DIR%\boot-host.js" >>"%BOOT_CMD%"

echo Installing Native Messaging host...
echo Host path: %BOOT_CMD%

reg add "HKCU\Software\Google\Chrome\NativeMessagingHosts\com.smartdata.enterprise.boot" /ve /t REG_SZ /d "%HOST_DIR%\com.smartdata.enterprise.boot.json" /f

powershell -NoProfile -Command ^
  "$json = Get-Content '%HOST_DIR%\com.smartdata.enterprise.boot.json' -Raw | ConvertFrom-Json; ^
   $json.path = '%BOOT_CMD:\=\\%'; ^
   $json | ConvertTo-Json | Set-Content '%HOST_DIR%\com.smartdata.enterprise.boot.json'"

echo.
echo Native host registered. Reload the Chrome extension, then use Boot button.
pause
