# Limitations & Known Constraints

1. **Simulation Only**: All telemetry, arrivals, river levels, and crowd ramps in this repository are simulated (`demo_data: true`). Not certified for live emergency operations without field commissioning.
2. **Dense-Crowd Counting**: Standard YOLOv8n bounding-box detection degrades under heavy occlusion (>3.5 people/m²). `services/density_model.py` provides a roadmap stub; production deployment requires a calibrated density-map model (e.g., CSRNet) validated against manual steward counts.
3. **Planning Thresholds**: `HIGH_LOAD_PCT = 85%`, `LOW_FLOW_SPEED = 0.2 m/s`, and `PREFLIGHT_ALT_MAX_PCT = 80%` are planning defaults and must be tuned per ghat geometry by district authorities.
4. **Provisional Geo Data**: All coordinates in `data/*.geojson` are marked `verified: false` ("provisional") and require DGPS/field survey verification before live rollout.
