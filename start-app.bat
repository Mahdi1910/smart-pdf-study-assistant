@echo off
setlocal
cd /d "%~dp0"

set "PORT=8000"
set "URL=http://127.0.0.1:%PORT%"

echo Starting Smart PDF Study Assistant server...
echo Folder: %CD%
echo URL:    %URL%
echo.
echo Press Ctrl+C in this window to stop the server.
echo.

where python >nul 2>&1
if %errorlevel%==0 (
    start "" cmd /c "timeout /t 1 /nobreak >nul && start "" "%URL%""
    python -m http.server %PORT% --bind 127.0.0.1
    goto :end
)

where py >nul 2>&1
if %errorlevel%==0 (
    start "" cmd /c "timeout /t 1 /nobreak >nul && start "" "%URL%""
    py -m http.server %PORT% --bind 127.0.0.1
    goto :end
)

echo [Error] Python was not found on PATH.
echo Opening index.html directly in your browser instead...
start "" "%~dp0index.html"
pause

:end
endlocal
