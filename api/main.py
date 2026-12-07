import csv
import io
import json
import uuid
from pathlib import Path
from typing import List

import cv2
from fastapi import BackgroundTasks, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from api.database import (
    get_all_benchmark_runs,
    get_experiment,
    init_db,
    list_experiments,
)
from api.runner import (
    JOBS,
    ROOT,
    execute_benchmark_job,
    execute_detection_experiment,
    get_system_capabilities,
    resolve_safe_path,
)
from api.schemas import (
    BenchmarkSuiteRequest,
    DatasetSelectRequest,
    DetectionRequest,
    PreprocessPreviewRequest,
)

app = FastAPI(
    title="Parallel Satellite Change Detection API",
    version="2.0.0",
    description="FastAPI backend for Serial, OpenMP, MPI, and Hybrid MPI+OpenMP satellite image change detection.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

RESULTS_DIR = ROOT / "results"
DATASET_DIR = ROOT / "dataset"
UPLOADS_DIR = RESULTS_DIR / "uploads"
RESULTS_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

app.mount("/static/results", StaticFiles(directory=str(RESULTS_DIR)), name="results")
if DATASET_DIR.exists():
    app.mount("/static/dataset", StaticFiles(directory=str(DATASET_DIR)), name="dataset")


@app.on_event("startup")
def on_startup() -> None:
    init_db()


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/system/info")
def system_info():
    return get_system_capabilities()


@app.get("/api/system/capabilities")
def system_capabilities():
    return get_system_capabilities()["backends"]


@app.get("/api/datasets/samples")
def list_dataset_samples():
    img_a_dir = DATASET_DIR / "image_A"
    img_b_dir = DATASET_DIR / "image_B"
    gt_dir = DATASET_DIR / "ground_truth"
    samples = []
    if img_a_dir.exists():
        for f in sorted(img_a_dir.iterdir()):
            if f.suffix.lower() in {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff"}:
                b_file = img_b_dir / f.name
                if b_file.exists():
                    gt_file = gt_dir / f.name
                    img = cv2.imread(str(f))
                    h, w = img.shape[:2] if img is not None else (0, 0)
                    samples.append({
                        "name": f.name,
                        "width": w,
                        "height": h,
                        "has_gt": gt_file.exists(),
                        "image_a_path": f"dataset/image_A/{f.name}",
                        "image_b_path": f"dataset/image_B/{f.name}",
                        "gt_path": f"dataset/ground_truth/{f.name}" if gt_file.exists() else None,
                        "image_a_url": f"/static/dataset/image_A/{f.name}",
                        "image_b_url": f"/static/dataset/image_B/{f.name}",
                        "gt_url": f"/static/dataset/ground_truth/{f.name}" if gt_file.exists() else None,
                    })
    return {"samples": samples}


@app.post("/api/datasets/select")
def select_dataset_sample(req: DatasetSelectRequest):
    all_samples = list_dataset_samples()["samples"]
    match = next((s for s in all_samples if s["name"] == req.sample_name), None)
    if not match:
        raise HTTPException(status_code=404, detail=f"Sample '{req.sample_name}' not found")
    return match


@app.post("/api/images/upload")
async def upload_images(
    image_a: UploadFile = File(...),
    image_b: UploadFile = File(...),
    ground_truth: UploadFile | None = File(default=None),
):
    session_id = str(uuid.uuid4())[:8]
    dest_dir = UPLOADS_DIR / session_id
    dest_dir.mkdir(parents=True, exist_ok=True)

    path_a = dest_dir / f"A_{Path(image_a.filename or 'a.png').name}"
    path_b = dest_dir / f"B_{Path(image_b.filename or 'b.png').name}"
    path_a.write_bytes(await image_a.read())
    path_b.write_bytes(await image_b.read())

    img_a = cv2.imread(str(path_a))
    img_b = cv2.imread(str(path_b))
    if img_a is None or img_b is None:
        raise HTTPException(status_code=400, detail="Uploaded file is not a valid image.")

    path_gt = None
    gt_url = None
    if ground_truth is not None:
        path_gt = dest_dir / f"GT_{Path(ground_truth.filename or 'gt.png').name}"
        path_gt.write_bytes(await ground_truth.read())
        gt_url = f"/static/results/uploads/{session_id}/{path_gt.name}"

    return {
        "session_id": session_id,
        "width_a": img_a.shape[1],
        "height_a": img_a.shape[0],
        "width_b": img_b.shape[1],
        "height_b": img_b.shape[0],
        "dimension_mismatch": img_a.shape[:2] != img_b.shape[:2],
        "image_a_path": f"results/uploads/{session_id}/{path_a.name}",
        "image_b_path": f"results/uploads/{session_id}/{path_b.name}",
        "gt_path": f"results/uploads/{session_id}/{path_gt.name}" if path_gt else None,
        "image_a_url": f"/static/results/uploads/{session_id}/{path_a.name}",
        "image_b_url": f"/static/results/uploads/{session_id}/{path_b.name}",
        "gt_url": gt_url,
    }


@app.post("/api/images/preprocess")
def preprocess_preview(req: PreprocessPreviewRequest):
    path_a = resolve_safe_path(req.image_a_path)
    path_b = resolve_safe_path(req.image_b_path)
    img_a = cv2.imread(str(path_a))
    img_b = cv2.imread(str(path_b))
    if img_a is None or img_b is None:
        raise HTTPException(status_code=400, detail="Invalid image paths.")

    if req.crop_w > 0 and req.crop_h > 0:
        x = max(0, min(req.crop_x, img_a.shape[1] - 1))
        y = max(0, min(req.crop_y, img_a.shape[0] - 1))
        w = min(req.crop_w, img_a.shape[1] - x)
        h = min(req.crop_h, img_a.shape[0] - y)
        img_a = img_a[y:y + h, x:x + w]
        img_b = img_b[y:y + h, x:x + w]

    if req.target_size > 0:
        img_a = cv2.resize(img_a, (req.target_size, req.target_size), interpolation=cv2.INTER_AREA)
        img_b = cv2.resize(img_b, (req.target_size, req.target_size), interpolation=cv2.INTER_AREA)

    if req.gaussian_ksize >= 3:
        k = req.gaussian_ksize + 1 if req.gaussian_ksize % 2 == 0 else req.gaussian_ksize
        img_a = cv2.GaussianBlur(img_a, (k, k), 0)
        img_b = cv2.GaussianBlur(img_b, (k, k), 0)

    prev_dir = UPLOADS_DIR / "preview"
    prev_dir.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(prev_dir / "preview_a.png"), img_a)
    cv2.imwrite(str(prev_dir / "preview_b.png"), img_b)
    return {
        "width": img_a.shape[1],
        "height": img_a.shape[0],
        "preview_a_url": "/static/results/uploads/preview/preview_a.png",
        "preview_b_url": "/static/results/uploads/preview/preview_b.png",
    }


@app.post("/api/detection/run")
def run_detection(req: DetectionRequest):
    try:
        res = execute_detection_experiment(req.model_dump())
        exp = get_experiment(res["experiment_id"])
        return exp
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/benchmark/run")
def run_benchmark(req: BenchmarkSuiteRequest, background_tasks: BackgroundTasks):
    job_id = str(uuid.uuid4())[:8]
    JOBS[job_id] = {
        "job_id": job_id,
        "status": "queued",
        "progress": 0,
        "message": "Queued benchmark suite...",
        "experiment_id": None,
        "error": None,
    }
    background_tasks.add_task(execute_benchmark_job, job_id, req.model_dump())
    return JOBS[job_id]


@app.get("/api/jobs/{job_id}")
def get_job_status(job_id: str):
    if job_id not in JOBS:
        raise HTTPException(status_code=404, detail="Job not found")
    return JOBS[job_id]


@app.get("/api/benchmark/results")
def benchmark_results(limit: int = 500):
    return {"runs": get_all_benchmark_runs(limit=limit)}


@app.get("/api/benchmark/history")
def benchmark_history(limit: int = 100):
    return {"experiments": list_experiments(limit=limit)}


@app.get("/api/benchmark/{experiment_id}")
def benchmark_detail(experiment_id: str):
    exp = get_experiment(experiment_id)
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found")
    return exp


@app.get("/api/benchmark/{experiment_id}/compare")
def benchmark_compare(experiment_id: str):
    exp = get_experiment(experiment_id)
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found")
    runs = exp["runs"]
    fastest = min(runs, key=lambda r: r["total_ms"]) if runs else None
    return {
        "experiment_id": experiment_id,
        "fastest": fastest,
        "runs": runs,
    }


@app.get("/api/benchmark/{experiment_id}/export")
def export_experiment(experiment_id: str, fmt: str = "csv"):
    exp = get_experiment(experiment_id)
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found")
    if fmt == "json":
        return JSONResponse(content=exp)

    buf = io.StringIO()
    runs = exp["runs"]
    if runs:
        writer = csv.DictWriter(buf, fieldnames=list(runs[0].keys()))
        writer.writeheader()
        writer.writerows(runs)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=experiment_{experiment_id}.csv"},
    )


@app.get("/api/results/{experiment_id}/images")
def experiment_images(experiment_id: str):
    exp = get_experiment(experiment_id)
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found")
    outdir = Path(exp["output_dir"])
    urls = {}
    for name in ["difference", "binary_mask", "refined_mask", "overlay", "regions_overlay"]:
        f = outdir / f"{name}.png"
        if f.exists():
            urls[name] = f"/static/results/experiments/{experiment_id}/{name}.png"

    def to_static(p_str: str | None):
        if not p_str:
            return None
        p = Path(p_str).resolve()
        try:
            rel = p.relative_to(RESULTS_DIR.resolve()).as_posix()
            return f"/static/results/{rel}"
        except ValueError:
            pass
        try:
            rel = p.relative_to(DATASET_DIR.resolve()).as_posix()
            return f"/static/dataset/{rel}"
        except ValueError:
            return None

    urls["image_a"] = to_static(exp.get("image_a_path"))
    urls["image_b"] = to_static(exp.get("image_b_path"))
    urls["ground_truth"] = to_static(exp.get("gt_path"))
    return urls
