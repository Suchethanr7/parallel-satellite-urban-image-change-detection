import base64
import json
import os
import platform
import shutil
import subprocess
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from api.database import create_experiment, insert_benchmark_runs, update_experiment_result

ROOT = Path(__file__).resolve().parent.parent
NATIVE_EXE = ROOT / "backend" / "build" / "Release" / "change_detect.exe"
NATIVE_MPI_EXE = ROOT / "backend" / "build" / "Release" / "change_detect_mpi.exe"
WSL_MPI_BIN = ROOT / "backend" / "build_wsl" / "change_detect_mpi"
TEMP_ROOT = Path(tempfile.gettempdir()) / "orbital_satellite"
EXPERIMENTS_DIR = TEMP_ROOT / "latest_output"

JOBS: Dict[str, Dict[str, Any]] = {}


def to_wsl_path(p: Path) -> str:
    resolved = str(p.resolve()).replace("\\", "/")
    if len(resolved) >= 2 and resolved[1] == ":":
        drive = resolved[0].lower()
        return f"/mnt/{drive}{resolved[2:]}"
    return resolved


def resolve_safe_path(path_str: str) -> Path:
    p = Path(path_str)
    if not p.is_absolute():
        p = ROOT / p
    p = p.resolve()
    if not p.exists():
        raise FileNotFoundError(f"File not found: {path_str}")
    return p


def detect_mpi_backend() -> Dict[str, Any]:
    if NATIVE_MPI_EXE.exists() and shutil.which("mpiexec"):
        return {"available": True, "mode": "msmpi_native", "version": "Microsoft MPI"}
    if WSL_MPI_BIN.exists():
        try:
            res = subprocess.run(
                ["wsl", "-e", "mpirun", "--version"],
                capture_output=True, text=True, timeout=15,
            )
            if res.returncode == 0:
                first_line = res.stdout.strip().splitlines()[0] if res.stdout.strip() else "OpenMPI (WSL2)"
                return {"available": True, "mode": "wsl_openmpi", "version": first_line}
        except Exception:
            pass
    return {
        "available": False,
        "mode": "none",
        "version": "Unavailable (Install MS-MPI on Windows or OpenMPI in WSL2)",
    }


def get_system_capabilities() -> Dict[str, Any]:
    native_info: Dict[str, Any] = {
        "opencv_version": "Not built",
        "openmp_available": False,
        "max_threads": os.cpu_count() or 1,
    }
    if NATIVE_EXE.exists():
        try:
            proc = subprocess.run(
                [str(NATIVE_EXE), "--info"],
                capture_output=True, text=True, timeout=5, cwd=str(ROOT),
            )
            if proc.returncode == 0 and proc.stdout.strip():
                native_info = json.loads(proc.stdout.strip())
        except Exception:
            pass

    mpi_info = detect_mpi_backend()

    # Hardware specs (Windows / generic)
    cpu_name = platform.processor() or "Unknown CPU"
    ram_gb = 0.0
    gpu_adapter = "Unknown"
    physical_cores = os.cpu_count() or 1
    logical_cores = os.cpu_count() or 1
    try:
        ps = subprocess.run(
            ["powershell", "-NoProfile", "-Command",
             "(Get-CimInstance Win32_Processor | Select-Object -First 1 | ConvertTo-Json); "
             "Write-Output '---'; "
             "(Get-CimInstance Win32_ComputerSystem | Select-Object TotalPhysicalMemory | ConvertTo-Json); "
             "Write-Output '---'; "
             "(Get-CimInstance Win32_VideoController | Select-Object -First 1 Name | ConvertTo-Json)"],
            capture_output=True, text=True, timeout=6,
        )
        if ps.returncode == 0:
            parts = ps.stdout.split("---")
            if len(parts) >= 1 and parts[0].strip():
                cpu_j = json.loads(parts[0])
                cpu_name = cpu_j.get("Name", cpu_name).strip()
                physical_cores = cpu_j.get("NumberOfCores", physical_cores)
                logical_cores = cpu_j.get("NumberOfLogicalProcessors", logical_cores)
            if len(parts) >= 2 and parts[1].strip():
                mem_j = json.loads(parts[1])
                ram_gb = round(float(mem_j.get("TotalPhysicalMemory", 0)) / (1024 ** 3), 1)
            if len(parts) >= 3 and parts[2].strip():
                gpu_j = json.loads(parts[2])
                gpu_adapter = gpu_j.get("Name", gpu_adapter)
    except Exception:
        pass

    return {
        "os": f"{platform.system()} {platform.release()}",
        "cpu_model": cpu_name,
        "physical_cores": physical_cores,
        "logical_processors": logical_cores,
        "ram_gb": ram_gb,
        "display_gpu": gpu_adapter,
        "native_binary_ready": NATIVE_EXE.exists(),
        "opencv_version": native_info.get("opencv_version"),
        "compiler": "MSVC (Visual Studio Build Tools)",
        "backends": {
            "serial": {"available": NATIVE_EXE.exists(), "status": "Ready" if NATIVE_EXE.exists() else "Not built"},
            "openmp": {
                "available": bool(native_info.get("openmp_available")),
                "max_threads": native_info.get("max_threads", logical_cores),
                "status": "Ready (OpenMP 2.0)" if native_info.get("openmp_available") else "Unavailable",
            },
            "mpi": mpi_info,
            "hybrid_mpi_openmp": {
                "available": mpi_info["available"] and bool(native_info.get("openmp_available")),
                "status": "Ready" if mpi_info["available"] else "Requires MPI",
            },
        },
    }


def _invoke_native(image_a: Path, image_b: Path, gt_path: Optional[Path],
                   outdir: Path, method: str, cfg: Dict[str, Any],
                   no_images: bool = False) -> Dict[str, Any]:
    cmd = [
        str(NATIVE_EXE),
        "--imageA", str(image_a),
        "--imageB", str(image_b),
        "--method", method,
        "--size", str(cfg.get("target_size", 0)),
        "--crop-x", str(cfg.get("crop_x", 0)),
        "--crop-y", str(cfg.get("crop_y", 0)),
        "--crop-w", str(cfg.get("crop_w", 0)),
        "--crop-h", str(cfg.get("crop_h", 0)),
        "--diff-mode", str(cfg.get("diff_mode", "grayscale")),
        "--thresh-mode", str(cfg.get("thresh_mode", "manual")),
        "--threshold", str(cfg.get("threshold", 30)),
        "--gaussian", str(cfg.get("gaussian_ksize", 0)),
        "--open-ksize", str(cfg.get("open_ksize", 3)),
        "--close-ksize", str(cfg.get("close_ksize", 5)),
        "--min-area", str(cfg.get("min_area", 0)),
        "--threads", str(cfg.get("threads", 4)),
        "--schedule", str(cfg.get("omp_schedule", "static")),
        "--warmup", str(cfg.get("warmup_runs", 2)),
        "--repeats", str(cfg.get("repeats", 5)),
        "--outdir", str(outdir),
    ]
    if gt_path:
        cmd += ["--gt", str(gt_path)]
    if no_images:
        cmd.append("--no-images")

    proc = subprocess.run(cmd, capture_output=True, text=True, cwd=str(ROOT), timeout=180)
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr or proc.stdout or "Native execution failed")
    return json.loads(proc.stdout.strip())


def _invoke_mpi(image_a: Path, image_b: Path, gt_path: Optional[Path],
                outdir: Path, procs: int, threads: int,
                cfg: Dict[str, Any], hybrid: bool = False,
                no_images: bool = False) -> Dict[str, Any]:
    mpi_info = detect_mpi_backend()
    if not mpi_info["available"]:
        raise RuntimeError("MPI backend is not available on this host.")

    if mpi_info["mode"] == "msmpi_native":
        cmd = [
            "mpiexec", "-n", str(procs), str(NATIVE_MPI_EXE),
            "--imageA", str(image_a), "--imageB", str(image_b),
            "--size", str(cfg.get("target_size", 0)),
            "--threshold", str(cfg.get("threshold", 30)),
            "--threads", str(threads),
            "--open-ksize", str(cfg.get("open_ksize", 3)),
            "--close-ksize", str(cfg.get("close_ksize", 5)),
            "--min-area", str(cfg.get("min_area", 0)),
            "--warmup", str(cfg.get("warmup_runs", 2)),
            "--repeats", str(cfg.get("repeats", 5)),
            "--outdir", str(outdir),
        ]
        if gt_path:
            cmd += ["--gt", str(gt_path)]
        if hybrid:
            cmd.append("--hybrid")
        if no_images:
            cmd.append("--no-images")
    else:
        cmd = [
            "wsl", "-e", "mpirun", "--oversubscribe", "-np", str(procs),
            to_wsl_path(WSL_MPI_BIN),
            "--imageA", to_wsl_path(image_a), "--imageB", to_wsl_path(image_b),
            "--size", str(cfg.get("target_size", 0)),
            "--threshold", str(cfg.get("threshold", 30)),
            "--threads", str(threads),
            "--open-ksize", str(cfg.get("open_ksize", 3)),
            "--close-ksize", str(cfg.get("close_ksize", 5)),
            "--min-area", str(cfg.get("min_area", 0)),
            "--warmup", str(cfg.get("warmup_runs", 2)),
            "--repeats", str(cfg.get("repeats", 5)),
            "--outdir", to_wsl_path(outdir),
        ]
        if gt_path:
            cmd += ["--gt", to_wsl_path(gt_path)]
        if hybrid:
            cmd.append("--hybrid")
        if no_images:
            cmd.append("--no-images")

    proc = subprocess.run(cmd, capture_output=True, text=True, cwd=str(ROOT), timeout=180)
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr or proc.stdout or "MPI execution failed")
    return json.loads(proc.stdout.strip())


def _read_images_as_data_urls(outdir: Path) -> Dict[str, str]:
    urls: Dict[str, str] = {}
    for name in ["difference", "binary_mask", "refined_mask", "overlay", "regions_overlay"]:
        f = outdir / f"{name}.png"
        if f.exists():
            b64 = base64.b64encode(f.read_bytes()).decode("ascii")
            urls[name] = f"data:image/png;base64,{b64}"
    return urls


def execute_detection_experiment(req_dict: Dict[str, Any]) -> Dict[str, Any]:
    exp_id = str(uuid.uuid4())[:8]
    now = datetime.now(timezone.utc).isoformat()

    path_a = resolve_safe_path(req_dict["image_a_path"])
    path_b = resolve_safe_path(req_dict["image_b_path"])
    path_gt = resolve_safe_path(req_dict["gt_path"]) if req_dict.get("gt_path") else None

    outdir = EXPERIMENTS_DIR
    outdir.mkdir(parents=True, exist_ok=True)

    create_experiment({
        "id": exp_id,
        "created_at": now,
        "mode": req_dict["backend"],
        "image_a_name": path_a.name,
        "image_b_name": path_b.name,
        "gt_name": path_gt.name if path_gt else None,
        "image_a_path": str(path_a),
        "image_b_path": str(path_b),
        "gt_path": str(path_gt) if path_gt else None,
        "config": req_dict,
        "status": "running",
    })

    backend = req_dict["backend"]
    all_runs: List[Dict[str, Any]] = []
    regions: List[Dict[str, Any]] = []
    partitions: List[Dict[str, Any]] = []
    warning = ""
    width = 0
    height = 0

    try:
        if backend in ("serial", "openmp", "all"):
            data = _invoke_native(path_a, path_b, path_gt, outdir, backend, req_dict, no_images=False)
            width = data["width"]
            height = data["height"]
            warning = data.get("warning", "")
            regions = data.get("regions", [])
            all_runs.extend(data.get("results", []))

        if backend == "mpi" or (backend == "all" and detect_mpi_backend()["available"]):
            mpi_data = _invoke_mpi(
                path_a, path_b, path_gt, outdir,
                procs=req_dict.get("mpi_procs", 2),
                threads=1, cfg=req_dict, hybrid=False,
                no_images=(len(all_runs) > 0),
            )
            width = width or mpi_data["width"]
            height = height or mpi_data["height"]
            partitions = mpi_data.get("partitions", [])
            if not regions:
                regions = mpi_data.get("regions", [])
            all_runs.extend(mpi_data.get("results", []))

        if backend == "hybrid_mpi_openmp" or (backend == "all" and detect_mpi_backend()["available"]):
            hyb_data = _invoke_mpi(
                path_a, path_b, path_gt, outdir,
                procs=req_dict.get("mpi_procs", 2),
                threads=req_dict.get("threads", 2),
                cfg=req_dict, hybrid=True,
                no_images=(len(all_runs) > 0),
            )
            width = width or hyb_data["width"]
            height = height or hyb_data["height"]
            if not partitions:
                partitions = hyb_data.get("partitions", [])
            if not regions:
                regions = hyb_data.get("regions", [])
            all_runs.extend(hyb_data.get("results", []))

        # Recompute speedup relative to serial if both exist
        serial_run = next((r for r in all_runs if r["backend_type"] == "serial"), None)
        if serial_run and serial_run["total_ms"] > 0:
            s_ms = serial_run["total_ms"]
            for r in all_runs:
                r["speedup"] = s_ms / r["total_ms"] if r["total_ms"] > 0 else 1.0
                if r["backend_type"] == "openmp":
                    r["efficiency"] = r["speedup"] / max(1, r["threads"])
                elif r["backend_type"] == "mpi":
                    r["efficiency"] = r["speedup"] / max(1, r.get("mpi_procs", 1))
                elif r["backend_type"] == "hybrid_mpi_openmp":
                    r["efficiency"] = r["speedup"] / max(1, r.get("mpi_procs", 1) * r["threads"])

        insert_benchmark_runs(exp_id, all_runs)
        images_data = _read_images_as_data_urls(outdir)
        update_experiment_result(exp_id, width, height, regions, partitions, warning, "completed", images_data=images_data)
    except Exception as exc:
        update_experiment_result(exp_id, width, height, regions, partitions, str(exc), "failed")
        raise

    return {"experiment_id": exp_id}


def execute_benchmark_job(job_id: str, req_dict: Dict[str, Any]) -> None:
    try:
        JOBS[job_id]["status"] = "running"
        JOBS[job_id]["progress"] = 5
        JOBS[job_id]["message"] = "Initializing benchmark suite..."

        exp_id = str(uuid.uuid4())[:8]
        now = datetime.now(timezone.utc).isoformat()
        path_a = resolve_safe_path(req_dict["image_a_path"])
        path_b = resolve_safe_path(req_dict["image_b_path"])
        path_gt = resolve_safe_path(req_dict["gt_path"]) if req_dict.get("gt_path") else None

        outdir = EXPERIMENTS_DIR
        outdir.mkdir(parents=True, exist_ok=True)

        create_experiment({
            "id": exp_id,
            "created_at": now,
            "mode": "benchmark_suite",
            "image_a_name": path_a.name,
            "image_b_name": path_b.name,
            "gt_name": path_gt.name if path_gt else None,
            "image_a_path": str(path_a),
            "image_b_path": str(path_b),
            "gt_path": str(path_gt) if path_gt else None,
            "config": req_dict,
            "status": "running",
        })

        backends = req_dict.get("backends", ["serial", "openmp"])
        resolutions = req_dict.get("resolutions", [256, 512, 1024])
        thread_counts = req_dict.get("thread_counts", [1, 2, 4, 8])
        mpi_counts = req_dict.get("mpi_proc_counts", [1, 2, 4])
        mpi_avail = detect_mpi_backend()["available"]

        all_runs: List[Dict[str, Any]] = []
        regions: List[Dict[str, Any]] = []
        partitions: List[Dict[str, Any]] = []
        saved_first = False

        total_steps = max(1, len(resolutions) * (
            (1 if "serial" in backends else 0)
            + (len(thread_counts) if "openmp" in backends else 0)
            + (len(mpi_counts) if ("mpi" in backends and mpi_avail) else 0)
            + (1 if ("hybrid_mpi_openmp" in backends and mpi_avail) else 0)
        ))
        step = 0

        for res_px in resolutions:
            base_cfg = dict(req_dict)
            base_cfg["target_size"] = res_px
            serial_ms = None

            if "serial" in backends or "openmp" in backends:
                JOBS[job_id]["message"] = f"Running Serial baseline ({res_px}×{res_px})..."
                s_data = _invoke_native(path_a, path_b, path_gt, outdir, "serial", base_cfg, no_images=saved_first)
                saved_first = True
                if not regions:
                    regions = s_data.get("regions", [])
                s_run = s_data["results"][0]
                serial_ms = s_run["total_ms"]
                if "serial" in backends:
                    all_runs.append(s_run)
                step += 1
                JOBS[job_id]["progress"] = min(95, int(step / total_steps * 90) + 5)

            if "openmp" in backends:
                for t in thread_counts:
                    JOBS[job_id]["message"] = f"Running OpenMP {t}t ({res_px}×{res_px})..."
                    c2 = dict(base_cfg)
                    c2["threads"] = t
                    o_data = _invoke_native(path_a, path_b, path_gt, outdir, "openmp", c2, no_images=True)
                    o_run = o_data["results"][0]
                    if serial_ms and o_run["total_ms"] > 0:
                        o_run["speedup"] = serial_ms / o_run["total_ms"]
                        o_run["efficiency"] = o_run["speedup"] / max(1, t)
                    all_runs.append(o_run)
                    step += 1
                    JOBS[job_id]["progress"] = min(95, int(step / total_steps * 90) + 5)

            if "mpi" in backends and mpi_avail:
                for p in mpi_counts:
                    JOBS[job_id]["message"] = f"Running MPI {p}p ({res_px}×{res_px})..."
                    m_data = _invoke_mpi(path_a, path_b, path_gt, outdir, procs=p, threads=1,
                                         cfg=base_cfg, hybrid=False, no_images=True)
                    if not partitions:
                        partitions = m_data.get("partitions", [])
                    m_run = m_data["results"][0]
                    if serial_ms and m_run["total_ms"] > 0:
                        m_run["speedup"] = serial_ms / m_run["total_ms"]
                        m_run["efficiency"] = m_run["speedup"] / max(1, p)
                    all_runs.append(m_run)
                    step += 1
                    JOBS[job_id]["progress"] = min(95, int(step / total_steps * 90) + 5)

            if "hybrid_mpi_openmp" in backends and mpi_avail:
                JOBS[job_id]["message"] = f"Running Hybrid MPI+OpenMP ({res_px}×{res_px})..."
                h_data = _invoke_mpi(path_a, path_b, path_gt, outdir, procs=2, threads=2,
                                     cfg=base_cfg, hybrid=True, no_images=True)
                h_run = h_data["results"][0]
                if serial_ms and h_run["total_ms"] > 0:
                    h_run["speedup"] = serial_ms / h_run["total_ms"]
                    h_run["efficiency"] = h_run["speedup"] / 4.0
                all_runs.append(h_run)
                step += 1
                JOBS[job_id]["progress"] = min(95, int(step / total_steps * 90) + 5)

        max_res = max(resolutions) if resolutions else 0
        insert_benchmark_runs(exp_id, all_runs)
        images_data = _read_images_as_data_urls(outdir)
        update_experiment_result(exp_id, max_res, max_res, regions, partitions, "", "completed", images_data=images_data)

        JOBS[job_id]["status"] = "completed"
        JOBS[job_id]["progress"] = 100
        JOBS[job_id]["experiment_id"] = exp_id
        JOBS[job_id]["message"] = "Benchmark suite completed."
    except Exception as exc:
        JOBS[job_id]["status"] = "failed"
        JOBS[job_id]["error"] = str(exc)
        JOBS[job_id]["message"] = f"Failed: {exc}"
