@echo off
chcp 65001 >nul
title A Ultima Escolha - Servidor do Jogo
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  O Node.js nao esta instalado neste computador.
  echo  Baixe e instale a versao LTS em: https://nodejs.org
  echo  Depois feche esta janela e clique de novo em INICIAR.bat
  echo.
  start https://nodejs.org
  pause
  exit /b
)
if not exist node_modules (
  echo Instalando componentes pela primeira vez, aguarde...
  call npm install --omit=dev
)
echo.
echo  ===============================================
echo    A ULTIMA ESCOLHA esta ligando...
echo    Painel:  http://localhost:3000/admin
echo    Jogo:    http://localhost:3000
echo    NAO feche esta janela durante a live.
echo  ===============================================
echo.
start "" http://localhost:3000/admin
node server.js
pause
