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
