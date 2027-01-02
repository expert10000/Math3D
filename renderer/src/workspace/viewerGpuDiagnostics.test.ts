import { expect, it } from "vitest";
import { describeWebGLAdapter, normalizeViewerGpuPreference } from "./viewerGpuCapabilities";

it("reports only exposed WebGL identities and distinguishes hardware from software fallback", () => {
  expect(describeWebGLAdapter("ANGLE (NVIDIA, GeForce RTX 3080 Direct3D11)", true)).toBe("NVIDIA hardware");
  expect(describeWebGLAdapter("ANGLE (Intel, Intel(R) UHD Graphics 770 Direct3D11)", true)).toBe("Intel integrated hardware");
  expect(describeWebGLAdapter("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))", true)).toBe("Software rendering");
  expect(describeWebGLAdapter("WebKit WebGL", false)).toBe("Adapter identity unavailable");
  expect(normalizeViewerGpuPreference("unsupported")).toBe("default");
  expect(normalizeViewerGpuPreference("high-performance")).toBe("high-performance");
});
