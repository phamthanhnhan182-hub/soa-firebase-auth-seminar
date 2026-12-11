@echo off
REM Chay demo tren Windows: nhap dup file nay (hoac go: run.bat)
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] Chua cai Node.js. Tai ban LTS tai https://nodejs.org roi chay lai.
  pause
  exit /b 1
)
node -e "process.exit(+process.versions.node.split('.')[0] < 22 ? 1 : 0)"
if errorlevel 1 (
  echo [LOI] Can Node.js 22 tro len. Ban dang dung:
  node -v
  echo Tai ban LTS moi tai https://nodejs.org roi chay lai.
  pause
  exit /b 1
)

if not exist node_modules (
  echo ^>^> Cai thu vien lan dau, chi mat khoang 1 phut...
  call npm ci || call npm install
)

if "%PORT%"=="" set PORT=3000
start "" cmd /c "timeout /t 2 >nul & start http://localhost:%PORT%"
call npm start
pause
