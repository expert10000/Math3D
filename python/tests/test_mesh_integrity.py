"""Exercise the production worker handlers without starting a subprocess."""
import unittest
from unittest.mock import patch

import numpy as np
from python.worker import worker_impl as worker


class MeshIntegrityTests(unittest.TestCase):
    def setUp(self):
        self.positions = np.array([[0, 0, 0], [2, 0, 0], [1, .1, 0], [0, -3, 1]], dtype=np.float32)
        self.faces = np.array([[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]], dtype=np.uint32)

    def payload(self, positions=None, faces=None):
        return {"positions": (self.positions if positions is None else positions).tobytes(),
                "indices": (self.faces if faces is None else faces).tobytes()}

    def validate(self, payload, **options):
        with patch.object(worker, "send") as send:
            worker.handle_validate_mesh({"jobId": "test", "options": options}, payload)
        return send.call_args.args[0]

    def remesh(self, **options):
        with patch.object(worker, "send"), patch.object(worker, "send_binary") as send:
            worker.handle_remesh_mesh({"jobId": "test", "options": options}, self.payload())
        summary, parts = send.call_args.args
        return summary, dict(parts)

    def test_conforming_splits_preserve_closure_and_winding(self):
        for iterations in (1, 2, 6):
            with self.subTest(iterations=iterations):
                summary, output = self.remesh(targetEdgeLength=1, iterations=iterations, smoothIterations=0)
                validation = self.validate(output)
                self.assertEqual(validation["boundaryEdgeCount"], 0)
                self.assertTrue(validation["manifold"])
                self.assertTrue(validation["oriented"])
                self.assertLessEqual(summary["triCount"], len(self.faces) * 8)
                positions = np.frombuffer(output["positions"], dtype=np.float32).reshape(-1, 3)
                np.testing.assert_array_equal(positions[:4], self.positions)
                self.assertEqual(summary["remesh"]["smoothedVertices"], 0)

    def test_zero_iterations_are_no_op(self):
        summary, output = self.remesh(targetEdgeLength=.01, iterations=0, smoothIterations=0)
        self.assertEqual(summary["remesh"]["iterations"], 0)
        self.assertEqual(output["positions"], self.payload()["positions"])
        self.assertEqual(output["indices"], self.payload()["indices"])

    def test_preserves_sharp_closed_edges(self):
        _, output = self.remesh(targetEdgeLength=100, iterations=0, smoothIterations=3, preserveSharpEdges=True)
        self.assertEqual(output["positions"], self.payload()["positions"])

    def test_geometric_degeneracy_and_nonfinite_coordinates(self):
        faces = np.array([[0, 1, 2]], dtype=np.uint32)
        collinear = np.array([[0, 0, 0], [1, 0, 0], [2, 0, 0]], dtype=np.float32)
        result = self.validate(self.payload(collinear, faces))
        self.assertEqual(result["degenerateFaceCount"], 1)
        self.assertFalse(result["manifold"])
        for value in (np.nan, np.inf):
            positions = self.positions.copy()
            positions[0, 0] = value
            result = self.validate(self.payload(positions))
            self.assertGreater(result["invalidFaceCount"], 0)
            self.assertFalse(result["watertight"])

    def test_rejects_incomplete_buffers(self):
        payload = self.payload()
        payload["indices"] += np.array([0], dtype=np.uint32).tobytes()
        with self.assertRaisesRegex(RuntimeError, "complete"):
            self.validate(payload)

    def test_pinched_vertex_is_not_manifold(self):
        positions = np.array([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1],
                              [-1, 0, 0], [0, -1, 0], [0, 0, -1]], dtype=np.float32)
        faces = np.array([[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3],
                          [0, 4, 5], [0, 6, 4], [0, 5, 6], [4, 6, 5]], dtype=np.uint32)
        result = self.validate(self.payload(positions, faces))
        self.assertEqual(result["nonManifoldEdgeCount"], 0)
        self.assertFalse(result["manifold"])
        self.assertFalse(result["watertight"])

    def test_sampled_intersections_never_claim_certification(self):
        positions = np.array([[0, 0, 0], [2, 0, 0], [0, 2, 0],
                              [.2, .2, 0], [1.2, .2, 0], [.2, 1.2, 0]], dtype=np.float32)
        faces = np.array([[0, 1, 2], [3, 4, 5]], dtype=np.uint32)
        result = self.validate(self.payload(positions, faces))
        self.assertFalse(result["selfIntersection"]["complete"])
        self.assertIn("numpy", result["selfIntersection"]["method"])
        self.assertTrue(any("Coplanar" in warning for warning in result["warnings"]))
        self.assertFalse(self.validate(self.payload(), selfIntersectionSampleLimit=0)["selfIntersection"]["checked"])


if __name__ == "__main__":
    unittest.main()
