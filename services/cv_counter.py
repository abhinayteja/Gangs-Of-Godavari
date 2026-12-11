"""Anonymous YOLOv8n + OpenCV crowd counter, centroid line-crossing, density, and --mock emitter."""

from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import math
import os
import random
import time
from collections import deque
from typing import Any, Deque, Dict, List, Optional, Sequence, Tuple

import numpy as np
import requests

from services import density_model

CONFIG_PATH = os.path.join(os.path.dirname(__file__), "config.json")


def load_config(path: str = CONFIG_PATH) -> Dict[str, Any]:
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def point_in_polygon(point: Tuple[float, float], polygon: Sequence[Sequence[float]]) -> bool:
    x, y = point
    inside = False
    n = len(polygon)
    j = n - 1
    for i in range(n):
        xi, yi = polygon[i]
        xj, yj = polygon[j]
        intersects = ((yi > y) != (yj > y)) and (
            x < (xj - xi) * (y - yi) / ((yj - yi) if (yj - yi) != 0 else 1e-9) + xi
        )
        if intersects:
            inside = not inside
        j = i
    return inside


def compute_homography_matrix(
    src_pts: Sequence[Sequence[float]],
    dst_pts: Sequence[Sequence[float]],
) -> np.ndarray:
    """Compute 3x3 perspective homography matrix via DLT (no cv2 dependency required)."""
    A = []
    for (x, y), (u, v) in zip(src_pts, dst_pts):
        A.append([-x, -y, -1, 0, 0, 0, x * u, y * u, u])
        A.append([0, 0, 0, -x, -y, -1, x * v, y * v, v])
    A_np = np.asarray(A, dtype=np.float64)
    _, _, vt = np.linalg.svd(A_np)
    H = vt[-1].reshape(3, 3)
    return H / (H[2, 2] if abs(H[2, 2]) > 1e-12 else 1.0)


def project_point(H: np.ndarray, pt: Tuple[float, float]) -> Tuple[float, float]:
    vec = H @ np.array([pt[0], pt[1], 1.0], dtype=np.float64)
    w = vec[2] if abs(vec[2]) > 1e-12 else 1e-12
    return float(vec[0] / w), float(vec[1] / w)


def compute_error_band_and_confidence(density: float, boxes: Sequence[Sequence[float]]) -> Tuple[float, str]:
    """Error band grows with density; confidence drops when bounding boxes overlap (occlusion)."""
    error_band = round(0.08 + 0.06 * density, 3)
    overlaps = 0
    n = len(boxes)
    for i in range(n):
        x1, y1, x2, y2 = boxes[i]
        area_i = max(1.0, (x2 - x1) * (y2 - y1))
        for j in range(i + 1, n):
            ax1, ay1, ax2, ay2 = boxes[j]
            ix1, iy1 = max(x1, ax1), max(y1, ay1)
            ix2, iy2 = min(x2, ax2), min(y2, ay2)
            if ix2 > ix1 and iy2 > iy1:
                inter = (ix2 - ix1) * (iy2 - iy1)
                if inter / area_i > 0.25:
                    overlaps += 1
                    break

    occlusion_ratio = (overlaps / max(1, n)) if n > 0 else 0.0
    if occlusion_ratio > 0.35 or density >= 4.0:
        conf = "LOW"
    elif occlusion_ratio > 0.15 or density >= 2.5:
        conf = "MEDIUM"
    else:
        conf = "HIGH"
    return error_band, conf


class CentroidTracker:
    """Anonymous short-lived centroid tracker (never stores images, faces, or PII)."""

    def __init__(self, counting_line: Sequence[Sequence[float]], initial_occupancy: int = 0) -> None:
        self.next_id: int = 1
        self.tracks: Dict[int, Tuple[float, float]] = {}
        self.line_y: float = float(counting_line[0][1] + counting_line[1][1]) / 2.0
        self.entries: int = 0
        self.exits: int = 0
        self.initial_occupancy: int = initial_occupancy

    @property
    def occupancy(self) -> int:
        return max(0, self.initial_occupancy + self.entries - self.exits)

    def update(self, centroids: Sequence[Tuple[float, float]]) -> Dict[int, Tuple[float, float]]:
        if not self.tracks:
            for c in centroids:
                self.tracks[self.next_id] = c
                self.next_id += 1
            return dict(self.tracks)

        updated: Dict[int, Tuple[float, float]] = {}
        used_centroids = set()

        for tid, prev in list(self.tracks.items()):
            best_idx = None
            best_dist = 80.0
            for idx, cur in enumerate(centroids):
                if idx in used_centroids:
                    continue
                d = math.hypot(cur[0] - prev[0], cur[1] - prev[1])
                if d < best_dist:
                    best_dist = d
                    best_idx = idx
            if best_idx is not None:
                cur = centroids[best_idx]
                used_centroids.add(best_idx)
                # Line crossing detection (downward = entry into ghat, upward = exit)
                if prev[1] < self.line_y <= cur[1]:
                    self.entries += 1
                elif prev[1] >= self.line_y > cur[1]:
                    self.exits += 1
                updated[tid] = cur

        for idx, cur in enumerate(centroids):
            if idx not in used_centroids:
                updated[self.next_id] = cur
                self.next_id += 1

        self.tracks = updated
        return dict(self.tracks)


class StatusHysteresis:
    """Emits status color only after persisting for hysteresis_s."""

    def __init__(self, hysteresis_s: float = 20.0) -> None:
        self.hysteresis_s = hysteresis_s
        self.confirmed_status: str = "GREEN"
        self.candidate_status: Optional[str] = None
        self.candidate_since: Optional[float] = None

    def evaluate(self, density: float, now_ts: float) -> str:
        raw = "RED" if density >= 3.5 else ("ORANGE" if density >= 2.2 else "GREEN")
        if raw == self.confirmed_status:
            self.candidate_status = None
            self.candidate_since = None
            return self.confirmed_status

        if raw != self.candidate_status:
            self.candidate_status = raw
            self.candidate_since = now_ts
            return self.confirmed_status

        if self.candidate_since is not None and (now_ts - self.candidate_since) >= self.hysteresis_s:
            self.confirmed_status = raw
            self.candidate_status = None
            self.candidate_since = None
        return self.confirmed_status


def compute_density(
    centroids: Sequence[Tuple[float, float]],
    polygon: Sequence[Sequence[float]],
    area_m2: float,
    dense_threshold: int = 120,
    frame: Any = None,
) -> Tuple[int, float, str]:
    in_zone = [c for c in centroids if point_in_polygon(c, polygon)]
    count = len(in_zone)
    conf = "HIGH"
    if count > dense_threshold:
        count, conf = density_model.count(frame, count)
    density = round(count / max(1.0, area_m2), 3)
    return count, density, conf


def sign_payload(payload_bytes: bytes, secret: str) -> str:
    return hmac.new(secret.encode("utf-8"), payload_bytes, hashlib.sha256).hexdigest()


def generate_mock_samples(
    duration_s: float = 60.0,
    step_s: float = 2.0,
    time_scale: float = 1.0,
    area_m2: float = 400.0,
    seed: int = 42,
) -> List[Dict[str, Any]]:
    """Scripted mock density ramp 1.0 -> 4.5 over scaled duration, reaching ORANGE then RED."""
    rng = random.Random(seed)
    scaled_dur = max(step_s * 4, duration_s * time_scale)
    steps = max(5, int(round(scaled_dur / step_s)))
    hyst = StatusHysteresis(hysteresis_s=min(4.0, 20.0 * time_scale))
    samples: List[Dict[str, Any]] = []

    for i in range(steps + 1):
        frac = i / steps
        base_density = 1.0 + 3.5 * frac
        density = round(max(0.5, min(4.8, base_density + rng.uniform(-0.08, 0.08))), 3)
        count = int(round(density * area_m2))
        flow_speed = round(max(0.08, 1.0 - 0.92 * frac), 2)
        inflow_rate = round(15.0 + 60.0 * frac, 1)
        error_band = round(0.08 + 0.06 * density, 3)
        status = hyst.evaluate(density, now_ts=i * step_s)
        conf = "LOW" if density >= 4.0 else ("MEDIUM" if density >= 2.5 else "HIGH")
        samples.append(
            {
                "density": density,
                "count": count,
                "flow_speed": flow_speed,
                "inflow_rate": inflow_rate,
                "error_band": error_band,
                "confidence": conf,
                "status": status,
                "source": "SIMULATED",
            }
        )
    return samples


class ApiSender:
    """Buffered HMAC-signed POST sender (buffers last 100 payloads if API is unreachable)."""

    def __init__(self, api_url: str, hmac_secret: str) -> None:
        self.endpoint = f"{api_url.rstrip('/')}/api/ghat-update"
        self.hmac_secret = hmac_secret
        self.buffer: Deque[bytes] = deque(maxlen=100)

    def send(self, payload: Dict[str, Any]) -> bool:
        raw = json.dumps(payload).encode("utf-8")
        self.buffer.append(raw)
        sent_all = True
        while self.buffer:
            head = self.buffer[0]
            sig = sign_payload(head, self.hmac_secret)
            try:
                r = requests.post(
                    self.endpoint,
                    data=head,
                    headers={"Content-Type": "application/json", "X-Signature": sig},
                    timeout=2.0,
                )
                if r.status_code < 400:
                    self.buffer.popleft()
                else:
                    sent_all = False
                    break
            except Exception:
                sent_all = False
                break
        return sent_all


def run_mock(api_url: str, zone_id: str, hmac_secret: str, cfg: Dict[str, Any]) -> None:
    time_scale = float(os.getenv("DEMO_TIME_SCALE", "0.2"))
    sender = ApiSender(api_url, hmac_secret)
    area_m2 = float(cfg.get("area_m2", 400.0))
    step_s = 2.0

    print(f"[CV_COUNTER --mock] Streaming to {sender.endpoint} (DEMO_TIME_SCALE={time_scale})")
    while True:
        samples = generate_mock_samples(duration_s=60.0, step_s=step_s, time_scale=time_scale, area_m2=area_m2)
        for s in samples:
            payload = {
                "zone_id": zone_id,
                "count": s["count"],
                "density": s["density"],
                "error_band": s["error_band"],
                "confidence": s["confidence"],
                "source": "SIMULATED",
                "flow_speed": s["flow_speed"],
                "inflow_rate": s["inflow_rate"],
            }
            ok = sender.send(payload)
            print(
                f"[DEMO DATA] zone={zone_id} count={s['count']} density={s['density']}/m2 "
                f"status={s['status']} sent={ok} buffered={len(sender.buffer)}"
            )
            time.sleep(step_s)


def run_video(source: str, api_url: str, zone_id: str, hmac_secret: str, cfg: Dict[str, Any]) -> None:
    import cv2  # type: ignore
    from ultralytics import YOLO  # type: ignore

    model = YOLO("yolov8n.pt")
    cap_src: Any = int(source) if source.isdigit() else source
    cap = cv2.VideoCapture(cap_src)
    if not cap.isOpened():
        raise RuntimeError(f"Cannot open video source: {source}")

    polygon = cfg["zone_polygon"]
    line = cfg["counting_line"]
    area_m2 = float(cfg.get("area_m2", 400.0))
    dense_threshold = int(cfg.get("dense_threshold", 120))
    tracker = CentroidTracker(line, initial_occupancy=int(cfg.get("initial_occupancy", 0)))
    hyst = StatusHysteresis(hysteresis_s=float(cfg.get("hysteresis_s", 20.0)) * float(os.getenv("DEMO_TIME_SCALE", "1.0")))
    sender = ApiSender(api_url, hmac_secret)

    last_sent = 0.0
    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            results = model.predict(frame, classes=[0], verbose=False)  # class 0 = person only
            boxes: List[List[float]] = []
            centroids: List[Tuple[float, float]] = []
            for res in results:
                for b in res.boxes.xyxy.cpu().numpy():
                    x1, y1, x2, y2 = float(b[0]), float(b[1]), float(b[2]), float(b[3])
                    boxes.append([x1, y1, x2, y2])
                    centroids.append(((x1 + x2) / 2.0, (y1 + y2) / 2.0))

            tracker.update(centroids)
            count, density, dense_conf = compute_density(centroids, polygon, area_m2, dense_threshold, frame=frame)
            error_band, box_conf = compute_error_band_and_confidence(density, boxes)
            conf = dense_conf if "dense" in dense_conf else box_conf
            now = time.monotonic()
            status_color = hyst.evaluate(density, now)

            if now - last_sent >= 2.0:
                sender.send(
                    {
                        "zone_id": zone_id,
                        "count": max(count, tracker.occupancy),
                        "density": density,
                        "error_band": error_band,
                        "confidence": conf,
                        "source": "CAMERA",
                    }
                )
                last_sent = now

            # Draw overlay (never write frames/faces to disk)
            color_bgr = (0, 0, 255) if status_color == "RED" else ((0, 165, 255) if status_color == "ORANGE" else (0, 255, 194))
            cv2.line(frame, tuple(map(int, line[0])), tuple(map(int, line[1])), (255, 255, 0), 2)
            cv2.putText(
                frame,
                f"DEMO DATA | IN:{tracker.entries} OUT:{tracker.exits} OCC:{tracker.occupancy} DENS:{density}/m2 [{status_color}]",
                (16, 32),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.65,
                color_bgr,
                2,
            )
            cv2.imshow("DRISHTI CV Counter (DEMO DATA)", frame)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break
    finally:
        cap.release()
        cv2.destroyAllWindows()


def main() -> None:
    parser = argparse.ArgumentParser(description="DRISHTI Anonymous Crowd Counter")
    parser.add_argument("--source", default="0", help="Video file path or camera index")
    parser.add_argument("--mock", action="store_true", help="Run scripted mock density stream")
    parser.add_argument("--zone", default="entry_staircase", help="Target zone_id")
    parser.add_argument("--api", default="http://localhost:8000", help="Backend API base URL")
    parser.add_argument("--hmac-secret", default=os.getenv("HMAC_SECRET", "godavari-2027-hmac"))
    args = parser.parse_args()

    cfg = load_config()
    if args.mock:
        run_mock(args.api, args.zone, args.hmac_secret, cfg)
    else:
        run_video(args.source, args.api, args.zone, args.hmac_secret, cfg)


if __name__ == "__main__":
    main()
