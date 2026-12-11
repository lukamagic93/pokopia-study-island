@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PORT=8765"
set "URL=http://127.0.0.1:%PORT%/web/v3/index.html"

echo ==============================================================
echo    积木特工队 · 生态岛学习工作台（Windows 一键启动）
echo ==============================================================
echo.

netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul 2>nul
if not errorlevel 1 goto :already_running

where node >nul 2>nul
if not errorlevel 1 goto :run_node

if exist "C:\Program Files\Adobe\Adobe Creative Cloud Experience\libs\node.exe" goto :run_adobe_node

py -3 -V >nul 2>nul
if not errorlevel 1 goto :run_py3

python -c "import sys; raise SystemExit(0 if sys.version_info[0]>=3 else 1)" >nul 2>nul
if not errorlevel 1 goto :run_python

echo [提示] 未检测到 Node.js 或 Python 3，请先安装 Node.js v20+ 或 Python 3 后重试！
pause
goto :eof

:already_running
echo [提示] %PORT% 端口服务已在运行，正在为你打开浏览器...
start "" "%URL%"
goto :eof

:run_node
echo [已检测到 Node.js，正在启动生态岛服务，保持此窗口打开即可游玩...]
start "" /b cmd /c "timeout /t 1 /nobreak >nul & start "" %URL%"
node scripts\serve-v3.js %PORT%
goto :eof

:run_adobe_node
echo [已检测到内置 Node.js，正在启动生态岛服务，保持此窗口打开即可游玩...]
start "" /b cmd /c "timeout /t 1 /nobreak >nul & start "" %URL%"
"C:\Program Files\Adobe\Adobe Creative Cloud Experience\libs\node.exe" scripts\serve-v3.js %PORT%
goto :eof

:run_py3
echo [已检测到 Python 3，正在启动生态岛服务，保持此窗口打开即可游玩...]
start "" /b cmd /c "timeout /t 1 /nobreak >nul & start "" %URL%"
py -3 scripts\serve-v3.py %PORT%
goto :eof

:run_python
echo [已检测到 Python 3，正在启动生态岛服务，保持此窗口打开即可游玩...]
start "" /b cmd /c "timeout /t 1 /nobreak >nul & start "" %URL%"
python scripts\serve-v3.py %PORT%
goto :eof
