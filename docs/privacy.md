# Privacy & Data Protection Governance

1. **Zero Biometric / PII Video Storage**: `services/cv_counter.py` processes frames strictly in volatile memory for `person` class bounding boxes and short-lived anonymous centroid IDs. No raw video frames, faces, or vehicle number plates are saved to disk or transmitted over the API.
2. **Telemetry & Audit Retention**: Only aggregated counts, density estimates, error bands, and operational audit logs (`data/audit.db`) are retained. Production retention policy: 30 days rolling purge for operational audit logs.
3. **Reunification Minimization**: Lost & Found records (`/api/reunification`) store only `type`, `contact_number`, `home_village`, `ghat_id`, and `age_group` — no names, Aadhaar IDs, or photographs.
4. **Notice Signage & Legal Compliance**: Physical ghat deployments must display multilingual camera-analytics notice boards and undergo legal review under India's Digital Personal Data Protection (DPDP) Act.
