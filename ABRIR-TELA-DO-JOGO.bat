@echo off
rem Abre a tela do jogo numa janela propria (9:16) para capturar no TikTok LIVE Studio
set URL=http://localhost:3000
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app=%URL% --window-size=540,990 --autoplay-policy=no-user-gesture-required
) else if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app=%URL% --window-size=540,990 --autoplay-policy=no-user-gesture-required
) else (
  start "" %URL%
)
