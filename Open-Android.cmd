@echo off
setlocal
cd /d "%~dp0"
set EXPO_NO_TELEMETRY=1
echo SPARK OS - Android preview
echo Use Expo Go on Android on the same trusted Wi-Fi network as this PC.
echo The development server will be available on the local network until you press Ctrl+C.
call npm.cmd run android
if errorlevel 1 pause
