import {it,expect} from "vitest";
import {typedExample as book,typedWorkbook,evaluateTypedNotebook} from "./mathTypedNotebook";
it("recomputes named equations and carries assumptions, interval and exclusions in the same Workbook block",()=>{
  const results=evaluateTypedNotebook(book);
  expect(results[2].value).toMatchObject({status:"unique",particular:[{value:"2"},{value:"1"}]});
  const copy=JSON.parse(JSON.stringify(book));
  copy.cells[6].conditions=[];
  copy.cells[6].value="bogus";
  const text=typedWorkbook(copy).stages[1].blocks[6].text!;
  for(const s of ["Assuming x > 0","excluded","within","abs"])expect(text).toContain(s);
  copy.cells[5].bounds=["-1","1"];
  expect(evaluateTypedNotebook(copy)[6].value?.status).toBe("excluded");
  copy.cells.reverse();
  expect(()=>evaluateTypedNotebook(copy)).toThrow();
});
