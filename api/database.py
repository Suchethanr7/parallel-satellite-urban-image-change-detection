import json
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "results" / "experiments.db"


def get_conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_conn()
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS experiments (
            id TEXT PRIMARY KEY,
            created_at TEXT NOT NULL,
            mode TEXT NOT NULL,
            image_a_name TEXT NOT NULL,
            image_b_name TEXT NOT NULL,
            gt_name TEXT,
            image_a_path TEXT NOT NULL,
            image_b_path TEXT NOT NULL,
            gt_path TEXT,
            width INTEGER DEFAULT 0,
            height INTEGER DEFAULT 0,
            config_json TEXT NOT NULL,
            regions_json TEXT DEFAULT '[]',
            partitions_json TEXT DEFAULT '[]',
            warning TEXT DEFAULT '',
            status TEXT NOT NULL,
            output_dir TEXT NOT NULL
        )
    """)
    cur.execute("""
        CREATE TABLE IF NOT EXISTS benchmark_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            experiment_id TEXT NOT NULL,
            method TEXT NOT NULL,
            backend_type TEXT NOT NULL,
            width INTEGER NOT NULL,
            height INTEGER NOT NULL,
            pixels INTEGER NOT NULL,
            threads INTEGER NOT NULL,
            mpi_procs INTEGER NOT NULL,
            cuda_block_size INTEGER DEFAULT 0,
            used_threshold INTEGER NOT NULL,
            preprocess_ms REAL DEFAULT 0,
            compute_ms REAL DEFAULT 0,
            comm_ms REAL DEFAULT 0,
            h2d_ms REAL DEFAULT 0,
            d2h_ms REAL DEFAULT 0,
            postprocess_ms REAL DEFAULT 0,
            total_ms REAL NOT NULL,
            mean_ms REAL DEFAULT 0,
            std_ms REAL DEFAULT 0,
            speedup REAL DEFAULT 1,
            efficiency REAL DEFAULT 0,
            exact_match INTEGER DEFAULT 1,
            mismatched_pixels INTEGER DEFAULT 0,
            max_pixel_diff INTEGER DEFAULT 0,
            mean_abs_error REAL DEFAULT 0,
            regions_count INTEGER DEFAULT 0,
            precision REAL,
            recall REAL,
            f1 REAL,
            iou REAL,
            pixel_accuracy REAL,
            FOREIGN KEY(experiment_id) REFERENCES experiments(id)
        )
    """)
    conn.commit()
    conn.close()


def create_experiment(exp: Dict[str, Any]) -> None:
    conn = get_conn()
    conn.execute("""
        INSERT INTO experiments (
            id, created_at, mode, image_a_name, image_b_name, gt_name,
            image_a_path, image_b_path, gt_path, width, height,
            config_json, status, output_dir
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        exp["id"], exp["created_at"], exp["mode"],
        exp["image_a_name"], exp["image_b_name"], exp.get("gt_name"),
        exp["image_a_path"], exp["image_b_path"], exp.get("gt_path"),
        exp.get("width", 0), exp.get("height", 0),
        json.dumps(exp["config"]), exp["status"], exp["output_dir"],
    ))
    conn.commit()
    conn.close()


def update_experiment_result(exp_id: str, width: int, height: int,
                             regions: List[Dict[str, Any]],
                             partitions: List[Dict[str, Any]],
                             warning: str, status: str) -> None:
    conn = get_conn()
    conn.execute("""
        UPDATE experiments
        SET width = ?, height = ?, regions_json = ?, partitions_json = ?,
            warning = ?, status = ?
        WHERE id = ?
    """, (width, height, json.dumps(regions), json.dumps(partitions), warning, status, exp_id))
    conn.commit()
    conn.close()


def insert_benchmark_runs(exp_id: str, runs: List[Dict[str, Any]]) -> None:
    conn = get_conn()
    for r in runs:
        acc = r.get("accuracy") or {}
        conn.execute("""
            INSERT INTO benchmark_runs (
                experiment_id, method, backend_type, width, height, pixels,
                threads, mpi_procs, cuda_block_size, used_threshold,
                preprocess_ms, compute_ms, comm_ms, h2d_ms, d2h_ms, postprocess_ms,
                total_ms, mean_ms, std_ms, speedup, efficiency,
                exact_match, mismatched_pixels, max_pixel_diff, mean_abs_error,
                regions_count, precision, recall, f1, iou, pixel_accuracy
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            exp_id, r["method"], r["backend_type"], r["width"], r["height"], r["pixels"],
            r["threads"], r.get("mpi_procs", 1), r.get("cuda_block_size", 0), r.get("used_threshold", 30),
            r.get("preprocess_ms", 0.0), r.get("compute_ms", 0.0), r.get("comm_ms", 0.0),
            r.get("h2d_ms", 0.0), r.get("d2h_ms", 0.0), r.get("postprocess_ms", 0.0),
            r["total_ms"], r.get("mean_ms", 0.0), r.get("std_ms", 0.0),
            r.get("speedup", 1.0), r.get("efficiency", 0.0),
            1 if r.get("exact_match", True) else 0,
            r.get("mismatched_pixels", 0), r.get("max_pixel_diff", 0), r.get("mean_abs_error", 0.0),
            r.get("regions_count", 0),
            acc.get("precision"), acc.get("recall"), acc.get("f1"), acc.get("iou"), acc.get("pixel_accuracy"),
        ))
    conn.commit()
    conn.close()


def list_experiments(limit: int = 100) -> List[Dict[str, Any]]:
    conn = get_conn()
    rows = conn.execute("""
        SELECT e.*,
               COUNT(b.id) AS run_count,
               MIN(b.total_ms) AS fastest_ms,
               MAX(b.speedup) AS max_speedup
        FROM experiments e
        LEFT JOIN benchmark_runs b ON e.id = b.experiment_id
        GROUP BY e.id
        ORDER BY e.created_at DESC
        LIMIT ?
    """, (limit,)).fetchall()
    conn.close()
    out = []
    for r in rows:
        d = dict(r)
        d["config"] = json.loads(d.pop("config_json", "{}"))
        d["regions"] = json.loads(d.pop("regions_json", "[]"))
        d["partitions"] = json.loads(d.pop("partitions_json", "[]"))
        out.append(d)
    return out


def get_experiment(exp_id: str) -> Optional[Dict[str, Any]]:
    conn = get_conn()
    row = conn.execute("SELECT * FROM experiments WHERE id = ?", (exp_id,)).fetchone()
    if not row:
        conn.close()
        return None
    runs = conn.execute(
        "SELECT * FROM benchmark_runs WHERE experiment_id = ? ORDER BY id ASC",
        (exp_id,),
    ).fetchall()
    conn.close()
    d = dict(row)
    d["config"] = json.loads(d.pop("config_json", "{}"))
    d["regions"] = json.loads(d.pop("regions_json", "[]"))
    d["partitions"] = json.loads(d.pop("partitions_json", "[]"))
    d["runs"] = [dict(x) for x in runs]
    return d


def get_all_benchmark_runs(limit: int = 500) -> List[Dict[str, Any]]:
    conn = get_conn()
    rows = conn.execute("""
        SELECT b.*, e.created_at, e.image_a_name, e.image_b_name
        FROM benchmark_runs b
        JOIN experiments e ON b.experiment_id = e.id
        ORDER BY b.id DESC
        LIMIT ?
    """, (limit,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]
