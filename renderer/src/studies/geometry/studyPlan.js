import { readConnection, spatialTube, portGuides } from "./spatialRoute.js";
import { combineVariants, resolveA } from "./tubeVariants.js";
import { inspectTube, tubeGuides } from "./tubeSections.js";
import {
  seq,
  PI,
  cos,
  sin,
  sqrt,
  hypot,
  T,
  add,
  sub,
  cross,
  unit,
  rect,
  circle,
  geometry,
  loft,
  sphere,
  trace,
  bend,
  plate,
  volume,
} from "./studyMeshes.js";
import { validate } from "./studyCatalog.js";
export const fmt = (x) => String(Number(x.toPrecision(6)));
const gcd = (x, y) => (y ? gcd(y, x % y) : x);
const box = (x, r) => loft([rect(r, -r, x), rect(r, r, x)], "Cube");
const frustum = (a, b, h) => (h * (a * a + a * b + b * b)) / 3;
const sample = (n, f) => seq(n + 1, (i) => f(i / n));
const draw = (input, sources) => {
  const [a, b, c, d, e] = input.values,
    s = input.stage;
  let parts = [],
    formula = "",
    finding = "",
    curve,
    inspection;
  switch (input.id) {
    case "bend": {
      const tube = bend(input);
      if (input.path && s >= 2) inspection = inspectTube(tube, input.path, sources);
      const { mesh, area, reference, expected } = tube,
        v = volume(mesh);
      if (Math.abs(v - expected) > expected * 2e-5)
        throw Error("The measured mesh and section integral disagree.");
      parts = [mesh];
      formula = input.path
        ? input.path.second
          ? "L = inlet + R₁|θ₁| + connector + R₂|θ₂| + outlet. Each arc contributes nR sin(|θ|/n) to the faceted length. Multiply by section area for volume."
          : "L = inlet + Rθ + outlet. The tangent is continuous at both joins. For n facets, V = A(inlet + nR sin(θ/n) + outlet), with θ in radians."
        : "V = A L along the material centroid. A faceted arc multiplies V by sin(θ/n)/(θ/n), with θ in radians.";
      finding =
        "Section " +
        fmt(area) +
        " u² · straight " +
        fmt(reference) +
        " u³ · mesh " +
        fmt(v) +
        " u³ · Δ " +
        fmt(v - reference) +
        " u³";
      if (inspection)
        finding +=
          (inspection.status ? " · " + inspection.status + " · sampled gap " : " · minimum gap ") +
          fmt(inspection.minimum) +
          " u";
      break;
    }
    case "vase": {
      if (e >= Math.min(a, b, c)) throw Error("Keep the inset smaller than each radius.");
      const m = d / 2,
        f = a + ((b - a) * e) / m,
        rings = [
          [a, 0],
          [b, m],
          [c, d],
        ];
      if (s >= 2) rings.push([c - e, d], [b - e, m], [f - e, e]);
      parts = [
        loft(
          rings.map(([r, z]) => circle(r, z, 40)),
          "Turned wall",
        ),
      ];
      formula = "Add the two interior frusta above the floor. V = πh(R² + Rr + r²)/3.";
      finding =
        (s >= 2
          ? "Capacity " + fmt(PI * (frustum(f - e, b - e, m - e) + frustum(b - e, c - e, m))) + " u³ · "
          : "") +
        "Material " +
        fmt(volume(parts[0])) +
        " u³";
      break;
    }
    case "hopper": {
      if (e >= Math.min(a, b)) throw Error("The inset closes an opening.");
      const x = s ? d : 0,
        rows = [rect(a, 0), rect(b, c, x)];
      if (s >= 2) rows.push(rect(b - e, c, x), rect(a - e, 0));
      parts = [loft(rows, "Tapered hopper", s < 2, s >= 2)];
      formula = "For square half-widths a and b, V = 4h(a² + ab + b²)/3. A horizontal shear preserves it.";
      finding =
        "Material " +
        fmt(volume(parts[0])) +
        " u³" +
        (s >= 2 ? " · sealed capacity " + fmt(4 * frustum(a - e, b - e, c)) + " u³" : "");
      break;
    }
    case "plate": {
      let n = s >= 2 ? e : 1,
        R = s ? c : b,
        h = s ? d : 0;
      if ((h && (R <= b || h >= a)) || 2 * R >= 5 / n) throw Error("Check pocket width, depth and spacing.");
      parts = [
        plate(
          a,
          b,
          R,
          h,
          seq(n, (i) => ((i + 0.5) * 5) / n - 2.5),
        ),
      ];
      finding =
        "Removed " +
        fmt(PI * n * (b * b * a + (R * R - b * b) * h)) +
        " u³ · web " +
        fmt(5 / n - 2 * R) +
        " u";
      formula = "V removed = nπ[r²H + (R² − r²)d]. Mesh bores approximate circles with polygons.";
      break;
    }
    case "spring": {
      const n = s ? c : 1,
        p = d * (s >= 2 ? 1 - e / 100 : 1),
        gap = p - 2 * a;
      if (gap <= 0) throw Error("Turns overlap axially. Reduce the compression.");
      parts = [
        trace(
          sample(28 * n, (t) => [b * cos(T * t * n), b * sin(T * t * n), p * t * n]),
          a,
          "Spring",
        ),
      ];
      formula = "Wire length = N√((2πR)² + p²). Axial clearance = p − 2r. This is a geometric estimate.";
      finding = "Wire " + fmt(n * hypot(T * b, p)) + " u · axial gap " + fmt(gap) + " u";
      break;
    }
    case "cylinder": {
      const t = ((s ? c : 0) * PI) / 180;
      if (a * Math.tan(t) >= b) throw Error("The tilted plane reaches the base.");
      const n = s >= 2 ? d : 24,
        ring = circle(a, b, n).map(([x, y, z]) => [x, y, z + y * Math.tan(t)]);
      // Cover the tilted plane with strips between neighboring chords.
      // Long, nearly collinear fan triangles lose precision in the boundary test.
      const wall = loft([circle(a, 0, n), ring], "Oblique cut", false);
      const idx = [...wall.indices];
      for (let lo = 0, hi = n - 1; hi - lo > 1;) {
        const next = lo + hi === n - 1 ? lo + 1 : hi - 1;
        idx.push(lo, hi, next, n + lo, n + next, n + hi);
        if (next === lo + 1) lo++;
        else hi--;
      }
      wall.indices = Uint32Array.from(idx);
      parts = [wall];
      if (s >= 2) parts.push(trace([...ring, ring[0]]));
      formula = "The section has semiaxes r and r/cos θ. Its area is πr²/cos θ.";
      finding = "Section " + fmt((PI * a * a) / cos(t)) + " u² · axis ratio " + fmt(1 / cos(t));
      break;
    }
    case "torus": {
      const x = s ? c : 0,
        n = s >= 2 ? d : 32,
        inner = a - b,
        outer = a + b;
      const rows = seq(40, (i) =>
        seq(20, (j) => [
          (a + b * cos((T * j) / 20)) * cos((T * i) / 40),
          (a + b * cos((T * j) / 20)) * sin((T * i) / 40),
          b * sin((T * j) / 20),
        ]),
      );
      parts = [loft(rows, "Torus", false, true)];
      if (s && x < outer - 1e-8) {
        const angle = x <= inner ? PI : Math.acos((x - a) / b);
        for (let sign of [-1, 1])
          parts.push(
            trace(
              sample(n, (u) => {
                const t = angle * (2 * u - 1);
                return [x, sign * sqrt(Math.max(0, (a + b * cos(t)) ** 2 - x * x)), b * sin(t)];
              }),
            ),
          );
      } else if (s && Math.abs(x - outer) < 1e-8) parts.push(sphere(0.05, 6, PI, x));
      finding =
        Math.abs(x - inner) < 1e-8
          ? "Two loops touch"
          : Math.abs(x - outer) < 1e-8
            ? "One contact point"
            : x > outer
              ? "No intersection"
              : x < inner
                ? "Two loops"
                : "One loop";
      formula = "At x = d, y² = (R + r cos t)² − d² and z = r sin t. Tangency occurs at d = R ± r.";
      break;
    }
    case "fraction": {
      let low = 0,
        high = 1;
      for (let k = 0; k < (s >= 2 ? d : 0); k++) {
        const m = (low + high) / 2;
        if (m ** 3 < c / 100) low = m;
        else high = m;
      }
      let u = s ? (high + low) / 2 : 1;
      const ring = circle(a * u, b * u),
        points = [[0, 0, 0], ...ring],
        I = [];
      for (let i = 0; i < ring.length; i++) {
        I.push(0, 1 + ((i + 1) % ring.length), 1 + i);
        if (i > 0 && i < ring.length - 1) I.push(1, 1 + i, 2 + i);
      }
      parts = [geometry(points, I, "Tip")];
      if (s) parts.push(loft([circle(a * u, b * u + 0.15), circle(a, b + 0.15)], "Remainder"));
      formula = "Similar cones have Vtip/V = (h/H)³. Bisect h/H until the residual is small.";
      finding =
        "Height " +
        fmt(u * b) +
        " u · fraction " +
        fmt(100 * u ** 3) +
        "% · residual " +
        fmt(u ** 3 - c / 100);
      break;
    }
    case "cap": {
      let h = s ? (2 * a * b) / 100 : 2 * a,
        theta = Math.acos(1 - h / a);
      parts = [sphere(a, s >= 2 ? c : 12, theta)];
      formula = "Integrate disks through the cap. V = πh²(R − h/3).";
      finding = "Exact " + fmt(PI * h * h * (a - h / 3)) + " u³ · mesh " + fmt(volume(parts[0])) + " u³";
      break;
    }
    case "cavalieri": {
      const dx = s ? c : 0;
      for (const x of [-a, a])
        parts.push(loft([rect(a / 2, 0, x), rect(a / 2, b, x + (x > 0 ? dx : 0))], "Prism"));
      if (s >= 2)
        for (const x of [-a, a]) {
          let loop = rect(a / 2, (b * d) / 100, x + (x > 0 ? (dx * d) / 100 : 0));
          parts.push(trace([...loop, loop[0]]));
        }
      formula = "A horizontal shear preserves every parallel section. V = ∫A(z) dz = a²H.";
      finding = "Both sections " + fmt(a * a) + " u² · each volume " + fmt(a * a * b) + " u³";
      break;
    }
    case "rolling": {
      if (b >= a) throw Error("The rolling radius must be smaller than the fixed radius.");
      let turns = b / gcd(a, b),
        end = s ? T * turns * (s >= 2 ? d / 100 : 0.5) : 0;
      let R = a - b,
        point = (t) => [R * cos(t) + c * b * cos((t * R) / b), R * sin(t) - c * b * sin((t * R) / b), 0];
      parts = [
        trace(circle(a, 0, 120).concat([[a, 0, 0]]), 0.035, "Fixed circle"),
        trace(
          sample(48, (t) => [R * cos(end) + b * cos(T * t), R * sin(end) + b * sin(T * t), 0]),
          0.04,
        ),
      ];
      if (s)
        parts.push(
          trace(
            sample(120 * turns, (t) => point(end * t)),
            0.055,
          ),
        );
      formula = "x + iy = (R−r) exp(it) + ρr exp(−i(R−r)t/r). The radii are integers.";
      finding =
        "Period " + turns + " revolutions · end gap " + fmt(hypot(...sub(point(end), point(0)))) + " u";
      break;
    }
    case "helix": {
      const w = s >= 2 ? 1 - d / 100 : 1,
        k = b / T,
        t = (T * 3 * c) / 100,
        f = (u) => (w ? [(a * (cos(u * w) - 1)) / w, (a * sin(u * w)) / w, k * u] : [0, a * u, k * u]),
        p = f(t),
        v = unit([-a * sin(t * w), a * cos(t * w), k]),
        n = [-cos(t * w), -sin(t * w), 0];
      parts = [
        trace(
          sample(100, (x) => f(T * 3 * x)),
          0.035,
          "Helix",
        ),
      ];
      if (s) for (let dir of [v, n, cross(v, n)]) parts.push(trace([p, add(p, dir, 0.7)], 0.025));
      formula =
        "Speed √(R² + (p/2π)²) is constant. The frame uses T, inward N and B = T × N. At the straight limit N is the limiting direction.";
      finding = "Length " + fmt(3 * hypot(T * a, b)) + " u · curvature " + fmt((w * a) / (a * a + k * k));
      break;
    }
    case "saddle": {
      const x = s ? b : 0,
        y = s ? c : 0,
        t = (d * PI) / 180,
        f = (x, y) => [x, y, a * (x * x - y * y)];
      parts = [
        loft(
          sample(20, (j) => sample(20, (i) => f(2 * i - 1, 2 * j - 1))),
          "Saddle",
          false,
          false,
          false,
        ),
      ];
      if (s) parts.push(trace([f(x, y), add(f(x, y), unit([-2 * a * x, 2 * a * y, 1]), 0.5)], 0.015));
      if (s >= 2) parts.push(trace(sample(60, (i) => f(x + (2 * i - 1) * cos(t), y + (2 * i - 1) * sin(t)))));
      const g = 1 + 4 * a * a * (x * x + y * y),
        h = 2 * a * (x * cos(t) - y * sin(t));
      formula = "z = a(x²−y²). K = −4a²/(1 + |∇z|²)². Normal curvature is II(v,v)/I(v,v).";
      finding =
        "K " +
        fmt((-4 * a * a) / g ** 2) +
        " · normal curvature " +
        fmt((2 * a * cos(2 * t)) / sqrt(g) / (1 + h * h));
      break;
    }
    case "mobius": {
      const twists = s ? b : 0,
        cut = s >= 2,
        N = 84;
      const rows = seq(N, (i) =>
        (cut ? [-a, -c, c, a] : [-a, a]).map((u) => {
          const t = (i * T) / N,
            r = 1.5 + u * cos((t * twists) / 2);
          return [r * cos(t), r * sin(t), u * sin((t * twists) / 2)];
        }),
      );
      const I = [],
        m = rows[0].length;
      rows.forEach((row, i) => {
        for (let j = 0; j < m; j += 2) {
          const p = i * m + j,
            q = (i + 1) % N ? p + m : twists % 2 ? m - j - 1 : j,
            r = i === N - 1 && twists % 2 ? q - 1 : q + 1;
          I.push(p, p + 1, r, p, r, q);
        }
      });
      parts = [geometry(rows.flat(), I, "Twisted band")];
      formula =
        "Closing an odd number of half-turns swaps the sides. A center cut therefore leaves one longer band.";
      finding =
        (twists % 2 ? "Nonorientable before cut" : "Orientable before cut") +
        (cut ? (twists % 2 ? " · one band" : " · two bands") : "");
      break;
    }
    case "route": {
      let u = (b * PI) / 180,
        n = s >= 2 ? c : 1,
        f = (t) => [a * cos(t * u), a * sin(t * u), 0];
      parts = [sphere(a)];
      if (s) parts.push(trace(sample(64, f), 0.02), trace(sample(n, f), 0.012));
      formula = "Great-circle length is Rθ. A chain of n equal chords has length 2nR sin(θ/2n).";
      finding = "Arc " + fmt(a * u) + " u · chords " + fmt(2 * n * a * sin(u / (2 * n))) + " u";
      break;
    }
    case "pythagoras": {
      const L = a + b,
        outer = [
          [0, 0],
          [L, 0],
          [L, L],
          [0, L],
        ],
        mid = [
          [a, 0],
          [L, a],
          [b, L],
          [0, b],
        ];
      function tile(path, z) {
        return loft(
          [z, z + 0.15].map((h) => path.map((p) => [...p, h])),
          "Tile",
        );
      }
      if (s >= 2 && c !== 4) throw Error("Arrange all four triangles before verifying.");
      parts = seq(s ? c : 1, (i) => tile([outer[i], mid[i], mid[(i + 3) % 4]], 0));
      if (s >= 2) parts.push(tile(mid, d));
      formula = "The remaining square has area (a+b)² − 4ab/2 = a²+b² = c².";
      finding = "Leg squares " + fmt(a * a + b * b) + " u² · hypotenuse " + fmt(hypot(a, b)) + " u";
      break;
    }
    case "euler": {
      let m = s && b ? plate(1, b, b, 0, [0], s >= 2 ? c : 12, a, a) : box(0, a);
      parts = [m];
      let V = m.positions.length / 3,
        F = m.indices.length / 3,
        E = new Set();
      m.indices.forEach((x, i, I) => {
        let y = I[i % 3 === 2 ? i - 2 : i + 1];
        E.add(Math.min(x, y) + "/" + Math.max(x, y));
      });
      formula = "For a closed connected orientable surface, χ = V − E + F = 2 − 2g.";
      finding = V + " vertices − " + E.size + " edges + " + F + " faces = " + (V - E.size + F);
      break;
    }
    case "dual": {
      parts = [box(0, a)];
      const x = 3 * a,
        r = a * b;
      if (s)
        parts.push(
          geometry(
            [...rect(1, 0)]
              .map((_, i) => [x + r * cos((i * PI) / 2), r * sin((i * PI) / 2), 0])
              .concat([
                [x, 0, r],
                [x, 0, -r],
              ]),
            seq(4, (i) => [4, i, (i + 1) % 4, 5, (i + 1) % 4, i]).flat(),
            "Octahedron",
          ),
        );
      if (s >= 2) parts.push(box(6 * a, (r * c) / 3));
      formula =
        "The dual exchanges faces and vertices. Each edge crosses its dual edge. Six face centers of the cube form an octahedron.";
      finding = "Vertices / faces · 8 / 6" + (s ? " → 6 / 8" : "") + (s >= 2 ? " → 8 / 6" : "");
      break;
    }
    case "mass": {
      const x = s ? b : 0,
        center = (-x * PI * a * a) / (10 - PI * a * a);
      parts = [
        plate(0.4, a, a, 0, [x]),
        trace(
          [
            [center, 0, 0.4],
            [center, 0, 1],
          ],
          0.04,
        ),
      ];
      if (s >= 2) parts.push(loft([rect(d, -0.4, c, 1), rect(d, 0, c, 1)], "Support"));
      formula = "For uniform density, subtract the missing disk moment. x̄ = −πr²x/(10 − πr²).";
      finding =
        "Ideal centroid X " +
        fmt(center) +
        (s >= 2 ? (Math.abs(center - c) <= d ? " · supported" : " · tipping") : "");
      break;
    }
    case "refine": {
      const exact = (4 * PI * a ** 3) / 3;
      const meshes = seq(s >= 2 ? c + 1 : 1, (i) => sphere(a, (s ? b : 5) * 2 ** i));
      parts = [meshes.at(-1)];
      curve = meshes.map((m) => Math.abs(volume(m) - exact));
      formula = "Compare V = 4πR³/3 with the signed tetrahedral sum Σ p · (q × r)/6.";
      finding = "Exact " + fmt(exact) + " u³ · absolute error " + fmt(curve.at(-1)) + " u³";
      break;
    }
  }
  return { parts, formula, finding, curve, inspection };
};
export function plan(input, edge, prepare, measure, sources = [], displayA = false) {
  try {
    if (input.variant !== undefined) {
      if (input.id !== "bend" || !input.path) throw Error("Only tangent tubes support linked variants.");
      const { variant, ...single } = input;
      const b = plan(single, edge, prepare, measure, sources);
      if (b.error) return b;
      const linked = resolveA(input);
      if (input.stage < 3) return { ...b, input };
      const a = plan(linked, b.rightEdge, prepare, measure, sources, true);
      if (a.error) throw Error("Variant A · " + a.error);
      return combineVariants(a, b, input);
    }
    const { title } = validate(input);
    let route;
    if (input.id === "ports") {
      readConnection(input);
      if (input.stage === 0) {
        const [a, b] = input.ports.map((p) => p.center),
          [x, y, z] = a.map((v, i) => (v + b[i]) / 2);
        return {
          input,
          title,
          edge,
          bodies: [],
          center: { x, y, z },
          radius: Math.hypot(...sub(a, b)),
          guides: portGuides(input.ports),
          formula: "Endpoint = face center + stand-off × directed unit normal.",
          finding: "Port spacing " + fmt(Math.hypot(...sub(a, b))) + " u",
        };
      }
      route = spatialTube(input);
    }
    const { parts, formula, finding, curve, inspection } = route
      ? {
          parts: [route.mesh],
          formula:
            "L = Σ straight lengths + Σ Rθ. Ideal swept volume A × L = " +
            fmt(route.profile.area * route.path.length) +
            " u³. The mesh uses straight chords between sections.",
          finding:
            fmt(route.path.length) +
            " u · " +
            route.path.bends.length +
            " bends · section " +
            fmt(route.profile.area) +
            " u²",
        }
      : draw(input, sources);
    const lo = [Infinity, Infinity, Infinity],
      hi = lo.map(() => -Infinity);
    parts.forEach((m) =>
      m.positions.forEach((x, i) => {
        const j = i % 3;
        lo[j] = Math.min(lo[j], x);
        hi[j] = Math.max(hi[j], x);
      }),
    );
    const placement = route ? { x: 0, y: 0, z: 0 } : input.path?.obstacle;
    const pos =
        !displayA && placement
          ? { x: placement.x, y: placement.y, z: placement.z }
          : { x: (displayA ? undefined : input.path?.lock?.[2]) ?? edge - lo[0] + 0.65, y: 0, z: 0 },
      colors = [0x087e78, 0xc1571b, 0x346cc4, 0x8c4eb4, 0x8397ad];
    const bodies = parts.map((p, i) => ({
      mesh: prepare(p),
      position: pos,
      rotation: 0,
      color: colors[i % 5],
      opacity: !i && ["torus", "cavalieri", "route", "saddle"].includes(input.id) ? 0.42 : 0.95,
    }));
    const { area, volume, volumeReason } = measure(bodies[0].mesh);
    if (
      [
        "ports",
        "bend",
        "vase",
        "hopper",
        "plate",
        "spring",
        "cylinder",
        "fraction",
        "cap",
        "cavalieri",
        "pythagoras",
        "euler",
        "dual",
        "mass",
        "refine",
      ].includes(input.id) &&
      volume === null
    )
      throw Error(volumeReason || "Unverified surface");
    const [x, y, z] = lo.map((p, i) => (p + hi[i]) / 2);
    return {
      input,
      inspection,
      route,
      guides: route ? route.guides : inspection ? tubeGuides(inspection, pos) : [],
      bodies,
      rightEdge: hi[0] + pos.x,
      center: { x: x + pos.x, y: y + pos.y, z: z + pos.z },
      radius: hypot(...hi.map((x, i) => x - lo[i])) / 2,
      title,
      description: finding,
      formula,
      finding,
      curve,
      area,
      volume,
      edge,
    };
  } catch (e) {
    return {
      error: e.message,
      ...(input?.id === "ports" && Array.isArray(input.ports) ? { guides: portGuides(input.ports) } : {}),
    };
  }
}
