@echo off
cd /d "%~dp0tests"
echo AI Blocker Pro test page: http://127.0.0.1:8765/demo.html
echo Press Ctrl+C to stop the local server.
where py >nul 2>nul
if %errorlevel%==0 (
    start "" "http://127.0.0.1:8765/demo.html"
    py -3 -m http.server 8765 --bind 127.0.0.1
) else (
    where python >nul 2>nul
    if errorlevel 1 (
        echo Python 3 is needed only for the demo server, not the extension.
        pause
        exit /b 1
    )
    start "" "http://127.0.0.1:8765/demo.html"
    python -m http.server 8765 --bind 127.0.0.1
)
pause
