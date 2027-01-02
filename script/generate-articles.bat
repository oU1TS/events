@echo off
setlocal

where node >nul 2>nul
if errorlevel 1 (
    echo [Error] Node.js was not found in PATH. Please install Node.js and try again.
    pause
    exit /b 1
)

node "%~dp0generate-articles.js"
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
    echo.
    echo [Error] Article generation failed with exit code %EXIT_CODE%.
)

echo.
pause
exit /b %EXIT_CODE%
