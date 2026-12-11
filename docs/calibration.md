# Camera Zone Calibration Guide

1. **Measure Zone Area (`area_m2`)**: Physically measure the staircase/holding polygon length × width in meters and update `area_m2` in `services/config.json`.
2. **Pick 4 Homography Points**: Select 4 clearly visible ground corners on the camera frame (`image_points`) and record their real-world ground coordinates in meters (`ground_points_m`).
3. **Validate Counting Line**: Place `counting_line` perpendicular to primary pilgrim flow; verify upward vs downward crossing signs (`entries` vs `exits`).
4. **Steward Cross-Check**: Compare CV counts over a 10-minute window against two independent manual steward clicker counts; tune `dense_threshold` if error exceeds ±15%.
