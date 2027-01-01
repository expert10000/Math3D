import runpy
import unittest
from pathlib import Path

import mpmath as mp


provider = runpy.run_path(str(Path(__file__).with_name("rh-precision-probe.py")))
grid = provider["grid"]


class PrecisionGridTests(unittest.TestCase):
    def test_pole_and_basel_value(self):
        bounds = ["0", "2", "-1", "1"]
        rows = grid(bounds, 3, 50)["cells"]
        self.assertEqual(rows[4], {"sigma": "1", "t": "0", "status": "pole"})
        with mp.workdps(65):
            self.assertLess(abs(mp.mpf(rows[5]["re"]) - mp.pi**2 / 6), mp.mpf("1e-49"))
        cache = provider["cached_grid_point"]
        before = cache.cache_info().hits
        self.assertEqual(grid(bounds, 3, 50)["cells"], rows)
        self.assertEqual(cache.cache_info().hits - before, 8)

    def test_bounds_and_cancellation(self):
        bounds = ["0", "2", "-1", "1"]
        for size, digits in [(18, 50), (1, 50), (3, 500)]:
            with self.assertRaises(ValueError):
                grid(bounds, size, digits)
        calls = iter([False, True])
        with self.assertRaises(InterruptedError):
            grid(bounds, 3, 24, lambda: next(calls))


if __name__ == "__main__":
    unittest.main()
