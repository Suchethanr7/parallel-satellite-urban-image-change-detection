@echo off
echo Starting GeoParallel Satellite Change Detection Platform...
start "GeoParallel Backend API" cmd /k "call start_backend.bat"
timeout /t 3 /nobreak >nul
start "GeoParallel React UI" cmd /k "call start_frontend.bat"
echo Both servers started! Open http://localhost:5173 in your browser.
