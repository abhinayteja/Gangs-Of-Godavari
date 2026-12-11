# Operations Standard Operating Procedures (SOP)

1. **Operator Training**: All command & field officers complete a 15-minute tabletop drill using `/api/simulate/scenario/crowd_build` and `/api/simulate/fail/officer` before shift start.
2. **Two-Line Field Order Format**: Field orders sent to `/field` are capped at two concise lines in Telugu/Hindi/English (e.g., *"Meter entry at Gate 3A. Keep all exits open."*).
3. **Radio Fallback**: If cellular/Wi-Fi degrades (`network_down`), dashboard enters Cached Mode, Field App queues taps in `localStorage`, and zone officers fall back to VHF radio Channel 3.
4. **UPS & Manual Headcount**: On mains power loss (`power_ups_mode`), ghat stewards enter 5-minute manual headcounts via `/field` -> Manual Count.
5. **PA Speaker Placement & Accessibility**: Position directional horn speakers 40 m upstream of bottlenecks; keep accessible/elderly lanes clear at Ghat 4 & Ghat 5.
6. **Cross-Agency Contact Matrix**: Maintain shift contacts for Police Command (112), District Medical (108), NDRF River Rescue (1070), APSRTC Shuttle Control, and Dowleswaram Barrage Duty Engineer.
