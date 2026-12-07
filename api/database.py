from typing import Any, Dict, List, Optional

# In-memory store (zero local disk persistence)
_EXPERIMENTS: Dict[str, Dict[str, Any]] = {}
_BENCHMARK_RUNS: List[Dict[str, Any]] = []
_RUN_SEQ = 0


def init_db() -> None:
    pass


def create_experiment(exp: Dict[str, Any]) -> None:
    _EXPERIMENTS[exp["id"]] = {
        "id": exp["id"],
        "created_at": exp["created_at"],
        "mode": exp["mode"],
        "image_a_name": exp["image_a_name"],
        "image_b_name": exp["image_b_name"],
        "gt_name": exp.get("gt_name"),
        "image_a_path": exp["image_a_path"],
        "image_b_path": exp["image_b_path"],
        "gt_path": exp.get("gt_path"),
        "width": exp.get("width", 0),
        "height": exp.get("height", 0),
        "config": exp["config"],
        "regions": [],
        "partitions": [],
        "images_data": {},
        "warning": "",
        "status": exp["status"],
    }


def update_experiment_result(exp_id: str, width: int, height: int,
                             regions: List[Dict[str, Any]],
                             partitions: List[Dict[str, Any]],
                             warning: str, status: str,
                             images_data: Optional[Dict[str, str]] = None) -> None:
    exp = _EXPERIMENTS.get(exp_id)
    if not exp:
        return
    exp["width"] = width
    exp["height"] = height
    exp["regions"] = regions
    exp["partitions"] = partitions
    exp["warning"] = warning
    exp["status"] = status
    if images_data is not None:
        exp["images_data"] = images_data


def insert_benchmark_runs(exp_id: str, runs: List[Dict[str, Any]]) -> None:
    global _RUN_SEQ
    exp = _EXPERIMENTS.get(exp_id)
    for r in runs:
        _RUN_SEQ += 1
        acc = r.get("accuracy") or {}
        _BENCHMARK_RUNS.append({
            "id": _RUN_SEQ,
            "experiment_id": exp_id,
            "method": r["method"],
            "backend_type": r["backend_type"],
            "width": r["width"],
            "height": r["height"],
            "pixels": r["pixels"],
            "threads": r["threads"],
            "mpi_procs": r.get("mpi_procs", 1),
            "used_threshold": r.get("used_threshold", 30),
            "preprocess_ms": r.get("preprocess_ms", 0.0),
            "compute_ms": r.get("compute_ms", 0.0),
            "comm_ms": r.get("comm_ms", 0.0),
            "h2d_ms": r.get("h2d_ms", 0.0),
            "d2h_ms": r.get("d2h_ms", 0.0),
            "postprocess_ms": r.get("postprocess_ms", 0.0),
            "total_ms": r["total_ms"],
            "mean_ms": r.get("mean_ms", 0.0),
            "std_ms": r.get("std_ms", 0.0),
            "speedup": r.get("speedup", 1.0),
            "efficiency": r.get("efficiency", 0.0),
            "exact_match": 1 if r.get("exact_match", True) else 0,
            "mismatched_pixels": r.get("mismatched_pixels", 0),
            "max_pixel_diff": r.get("max_pixel_diff", 0),
            "mean_abs_error": r.get("mean_abs_error", 0.0),
            "regions_count": r.get("regions_count", 0),
            "precision": acc.get("precision"),
            "recall": acc.get("recall"),
            "f1": acc.get("f1"),
            "iou": acc.get("iou"),
            "pixel_accuracy": acc.get("pixel_accuracy"),
            "created_at": exp["created_at"] if exp else "",
            "image_a_name": exp["image_a_name"] if exp else "",
            "image_b_name": exp["image_b_name"] if exp else "",
        })


def list_experiments(limit: int = 100) -> List[Dict[str, Any]]:
    out = []
    for exp in sorted(_EXPERIMENTS.values(), key=lambda e: e["created_at"], reverse=True)[:limit]:
        runs = [r for r in _BENCHMARK_RUNS if r["experiment_id"] == exp["id"]]
        d = {k: v for k, v in exp.items() if k != "images_data"}
        d["run_count"] = len(runs)
        d["fastest_ms"] = min((r["total_ms"] for r in runs), default=None)
        d["max_speedup"] = max((r["speedup"] for r in runs), default=None)
        out.append(d)
    return out


def get_experiment(exp_id: str) -> Optional[Dict[str, Any]]:
    exp = _EXPERIMENTS.get(exp_id)
    if not exp:
        return None
    d = dict(exp)
    d["runs"] = [r for r in _BENCHMARK_RUNS if r["experiment_id"] == exp_id]
    return d


def get_all_benchmark_runs(limit: int = 500) -> List[Dict[str, Any]]:
    return list(reversed(_BENCHMARK_RUNS[-limit:]))
