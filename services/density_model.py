"""Dense-crowd density-map estimation stub (roadmap: CSRNet / crowd-counting CNN)."""

from __future__ import annotations

from typing import Any, Tuple


def count(frame: Any, yolo_count: int) -> Tuple[int, str]:
    """
    Estimate crowd count when occlusion exceeds YOLOv8n reliable detection threshold.
    This is a deterministic roadmap stub scaling YOLO detections by an occlusion factor.
    """
    scaled = int(round(yolo_count * 1.35))
    return scaled, "LOW (dense mode stub)"
