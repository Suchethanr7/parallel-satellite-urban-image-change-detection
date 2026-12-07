cmake_minimum_required(VERSION 3.14)
project(SatelliteParallelPlatform LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(OpenCV REQUIRED)
include_directories(${OpenCV_INCLUDE_DIRS})
include_directories(${CMAKE_SOURCE_DIR}/include)

find_package(OpenMP)
find_package(MPI)

set(CORE_SOURCES
    src/image_loader.cpp
    src/preprocessing.cpp
    src/postprocessing.cpp
    src/metrics.cpp
    src/serial_engine.cpp
    src/openmp_engine.cpp
)

# ── Main CLI Executable (Serial + OpenMP) ──────────────────
add_executable(change_detect src/main.cpp ${CORE_SOURCES})
target_link_libraries(change_detect ${OpenCV_LIBS})

if(OpenMP_CXX_FOUND)
    target_link_libraries(change_detect OpenMP::OpenMP_CXX)
endif()

# ── MPI + Hybrid Executable (built automatically if MPI found)
if(MPI_CXX_FOUND)
    add_executable(change_detect_mpi mpi/mpi_main.cpp ${CORE_SOURCES})
    target_link_libraries(change_detect_mpi ${OpenCV_LIBS} MPI::MPI_CXX)
    if(OpenMP_CXX_FOUND)
        target_link_libraries(change_detect_mpi OpenMP::OpenMP_CXX)
    endif()
    message(STATUS "MPI found: building change_detect_mpi")
else()
    message(STATUS "MPI not found: skipping change_detect_mpi")
endif()

# ── C++ Test Suite ──────────────────────────────────────────
add_executable(test_suite tests/test_suite.cpp ${CORE_SOURCES})
target_link_libraries(test_suite ${OpenCV_LIBS})
if(OpenMP_CXX_FOUND)
    target_link_libraries(test_suite OpenMP::OpenMP_CXX)
endif()
