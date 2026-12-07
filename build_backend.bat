@echo off
echo ============================================
echo Building Native C++ Backend (Serial/OpenMP)
echo ============================================
if not exist backend\build mkdir backend\build
pushd backend\build
cmake .. -DOpenCV_DIR="C:/opencv/build/x64/vc16/lib"
if %errorlevel% neq 0 (popd & exit /b 1)
cmake --build . --config Release
if %errorlevel% neq 0 (popd & exit /b 1)
copy /Y "C:\opencv\build\x64\vc16\bin\opencv_world490.dll" "Release\" >nul
popd

echo.
echo ============================================
echo Building WSL2 OpenMPI + Hybrid Backend
echo ============================================
wsl -e bash -c "cd /mnt/c/Users/suche/OneDrive/Documents/Resume_projects/Satellite/backend && mkdir -p build_wsl && cd build_wsl && cmake .. -DCMAKE_BUILD_TYPE=Release && make -j4 change_detect_mpi"
echo Done!
