import { expect, it } from "vitest";
import { commandNotebookCell } from "./commandNotebook";
import { calculate, example } from "./mathNotebook";
it("recomputes native commands as editable notebook cells without losing order or bounds", async () => {
  for (const s of ["D[x^4,{x,2}]", "D[Sin[x],x]", "Integrate[x^2,{x,0,1}]", "Expand[x^16]", "N[1]"])
    expect(() => commandNotebookCell(s)).toThrow();
  const cells = ["D[x^3-3*x+1,x]", "Expand[(x+1)^2]", "Integrate[x^2,x]"].map((s, i) => {
    const { method, text } = commandNotebookCell(s);
    return { id: "c" + i, method, text };
  });
  const result = await calculate({ ...example, cells }, new AbortController().signal);
  expect(result.map((r) => r.formula)).toEqual(["3*x^2-3", "x^2+2*x+1", "1/3*x^3"]);
});
it("MK-I54 keeps Factor and Simplify editable and rejects loss of assumptions", async () => {
  const cells = ["Factor[x^2-1]", "Simplify[2*x+3*x]"].map((s, i) => {
    const { method, text } = commandNotebookCell(s);
    return { id: "u" + i, method, text };
  });
  expect(cells.map((c) => c.method)).toEqual(["factor", "simplify"]);
  const result = await calculate({ ...example, cells }, new AbortController().signal);
  expect(result[0].formula).toContain("x");
  expect(result[1].formula).toBe("5*x");
  expect(result[0].run.primary.evidence.check.status).toBe("proven");
  for (const s of [
    "Simplify[x,x>0]",
    "Simplify[Sqrt[x^2]]",
    "Factor[x^20-1]",
    "Graphics3D[Sphere[]]",
    "Button[1,Run[2]]",
  ])
    expect(() => commandNotebookCell(s)).toThrow();
});
