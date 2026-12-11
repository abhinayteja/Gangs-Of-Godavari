"""Unit tests for CV line crossing, density math, homography, dense stub, and --mock ramp."""

from services.cv_counter import (
    CentroidTracker,
    compute_density,
    compute_homography_matrix,
    generate_mock_samples,
    project_point,
)


def test_line_crossing_and_occupancy_math():
    tracker = CentroidTracker(counting_line=[[0, 200], [500, 200]], initial_occupancy=100)
    # Two people above the line
    tracker.update([(100, 150), (200, 160)])
    assert tracker.entries == 0
    assert tracker.exits == 0

    # Both cross downward (entries)
    tracker.update([(102, 220), (198, 230)])
    assert tracker.entries == 2
    assert tracker.exits == 0
    assert tracker.occupancy == 102

    # One exits upward
    tracker.update([(102, 180), (198, 240)])
    assert tracker.entries == 2
    assert tracker.exits == 1
    assert tracker.occupancy == 101


def test_density_homography_and_dense_stub():
    poly = [[0, 0], [100, 0], [100, 100], [0, 100]]
    pts = [(20, 20), (40, 40), (60, 60), (150, 150)]  # 3 inside, 1 outside
    count, density, conf = compute_density(pts, poly, area_m2=10.0, dense_threshold=10)
    assert count == 3
    assert density == 0.3
    assert conf == "HIGH"

    # Dense mode stub when count > dense_threshold
    many_pts = [(10 + (i % 80), 10 + (i % 80)) for i in range(15)]
    d_count, d_density, d_conf = compute_density(many_pts, poly, area_m2=10.0, dense_threshold=10)
    assert d_count > 15
    assert d_density > 1.5
    assert "dense mode stub" in d_conf

    # Homography projection check
    H = compute_homography_matrix(
        [[0, 0], [100, 0], [100, 100], [0, 100]],
        [[0.0, 0.0], [20.0, 0.0], [20.0, 20.0], [0.0, 20.0]],
    )
    gx, gy = project_point(H, (50.0, 50.0))
    assert abs(gx - 10.0) < 1e-4
    assert abs(gy - 10.0) < 1e-4


def test_mock_mode_reaches_orange_then_red():
    samples = generate_mock_samples(duration_s=60.0, step_s=2.0, time_scale=0.5, area_m2=400.0)
    statuses = [s["status"] for s in samples]
    assert "GREEN" in statuses
    assert "ORANGE" in statuses
    assert "RED" in statuses
    assert statuses.index("ORANGE") < statuses.index("RED")
