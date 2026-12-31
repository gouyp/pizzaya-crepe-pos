@echo off
chcp 65001 >nul
set "APP_FILE=%~dp0index.html"
set "APP_URL=file:///%APP_FILE:\=/%"

:: Launch as a standalone Desktop App window (no browser tabs or address bar)
where msedge >nul 2>nul
if %errorlevel%==0 (
  start "" msedge --app="%APP_URL%" --window-size=1366,820
  exit /b 0
)

if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app="%APP_URL%" --window-size=1366,820
  exit /b 0
)

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app="%APP_URL%" --window-size=1366,820
  exit /b 0
)

if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" --app="%APP_URL%" --window-size=1366,820
  exit /b 0
)

start "" "%APP_FILE%"
