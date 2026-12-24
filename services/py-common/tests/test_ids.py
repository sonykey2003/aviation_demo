from straits_common.ids import fnv1a32


def test_fnv_vectors():
    assert fnv1a32("") == 2166136261
    assert fnv1a32("K7Q2XZ") == 2802742022
    assert fnv1a32("SX318|2026-12-28") == 31329473
    assert fnv1a32("SX318|2026-12-28|value") == 3738803164
