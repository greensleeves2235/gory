@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo Сборка не найдена — собираю игру...
  call npm run build
)
echo.
echo Открой в браузере: http://127.0.0.1:4173/
echo Чтобы остановить сервер, закрой это окно или нажми Ctrl+C.
echo.
node serve.mjs
pause
