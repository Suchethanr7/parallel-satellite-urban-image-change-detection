# ORBITAL — Satellite Intelligence & Parallel Computing Workstation

**Performance Analysis of CPU and Distributed Parallelization Techniques for Satellite Image Change Detection**

ORBITAL is a full-stack scientific workstation for multi-temporal satellite image change detection comparing **Sequential CPU**, **OpenMP Multicore**, **MPI Distributed-Memory**, and **Hybrid MPI + OpenMP** architectures.

## Architecture

| Layer | Technology | Purpose |
|---|---|---|
| **Computational Engine** | C++17, OpenCV, OpenMP, OpenMPI | Serial baseline, OpenMP (`static`/`dynamic`/`guided`), MPI (`Scatterv`/`Gatherv`/`Sendrecv` halo exchange), Hybrid MPI+OpenMP, Connected Components |
| **Backend API & Store** | Python FastAPI, Uvicorn, SQLite | REST endpoints, image upload/preprocessing, job orchestration, SQLite experiment registry, CSV/JSON export |
| **Frontend Workstation** | React, TypeScript, Tailwind CSS, Recharts | 10-page dark aerospace UI (Overview, GIS Workspace, Change Detection, Parallel Lab, Benchmark Studio, Distributed Visualizer, Analytics, Accuracy, Archive, Diagnostics) |

## Quick Start

### 1. Build C++ Backends
```bat
.\build_backend.bat
```
Builds:
- Native Windows (`backend/build/Release/change_detect.exe` & `test_suite.exe`) with Serial + OpenMP
- WSL2 OpenMPI (`backend/build_wsl/change_detect_mpi`) with MPI + Hybrid MPI+OpenMP

### 2. Launch the Application
```bat
.\start_application.bat
```
- **Frontend UI:** http://localhost:5173
- **Backend API:** http://127.0.0.1:8000

### 3. Dataset (LEVIR-CD)
A `1024×1024` sample pair (`dataset/*/sample_test.png`) is included for immediate testing.
To add LEVIR-CD images (`https://justchenhao.github.io/LEVIR/`):
- `A/*` → `dataset/image_A/`
- `B/*` → `dataset/image_B/`
- `label/*` → `dataset/ground_truth/`

## Project Structure

```text
Satellite/
├── backend/              # Modular C++17 engines (Serial, OpenMP, MPI, Hybrid) + CMake + tests
├── api/                  # FastAPI REST server + SQLite database
├── frontend/             # ORBITAL React + TypeScript + Tailwind CSS UI
├── dataset/              # Input satellite image pairs & ground truth masks
├── results/              # Experiment outputs & SQLite DB
├── build_backend.bat
├── start_backend.bat
├── start_frontend.bat
└── start_application.bat
```
