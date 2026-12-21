import { assertAdmittedTree } from "./languagePlan";
import { structuralHash } from "./documentIdentity";
import { parseSessionProgram, type SyntaxNode } from "./languageParser";
import { describePanel } from "./languagePanel";

export const notebookActions = ["NotebookPut", "CreateDocument", "NotebookWrite"];
type Cell = { style: "Title" | "Text"; text: string };
export type Book = {
  id: string;
  name: string;
  revision: number;
  cells: Cell[];
  cursor: number;
  replace: boolean;
};
const handler = "math3d.notebook/1";
export type NotebookReceipt = Readonly<{
  handler: string;
  source: string;
  before: Book | null;
  after: Book;
  checksum: string;
}>;
const validName = (s: string) => typeof s === "string" && /^[a-z][a-zA-Z0-9]{0,62}$/.test(s);
function cells(source: string) {
  const root = describePanel(source).root;
  const nodes = root.kind === "Notebook" ? root.children : [root];
  return nodes.map((node): Cell => {
    if (node.kind !== "Cell" || !["Title", "Text"].includes(node.style))
      throw Error("Only Title and Text string cells are admitted.");
    return { text: node.text, style: node.style as Cell["style"] };
  });
}
function validate(book: Book) {
  if (
    !book ||
    typeof book.id !== "string" ||
    !book.id ||
    book.id.length > 128 ||
    !validName(book.name) ||
    !Number.isSafeInteger(book.revision) ||
    book.revision < 1 ||
    !Array.isArray(book.cells) ||
    book.cells.length > 128 ||
    book.cells.some(
      (c) => !c || typeof c.text !== "string" || c.text.length > 1024 || !["Title", "Text"].includes(c.style),
    ) ||
    typeof book.replace !== "boolean" ||
    !Number.isInteger(book.cursor) ||
    book.cursor < 0 ||
    book.cursor > book.cells.length - Number(book.replace)
  )
    throw Error("Invalid notebook revision or selection");
}
function freeze<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
export function notebookProgram(source: string) {
  const parsed = parseSessionProgram(source);
  return parsed.root.args.some(
    (node) =>
      notebookActions.includes(node.text) ||
      (node.text === "=" && notebookActions.includes(node.args[1]?.text)),
  );
}
export function runNotebook(
  source: string,
  active: Book | null,
  expected: number,
  identity: string,
): NotebookReceipt {
  if (expected !== (active?.revision ?? 0)) throw Error("Stale notebook revision");
  if (active) validate(active);
  const text = (n: SyntaxNode) => source.slice(n.span.start, n.span.end);
  let book = structuredClone(active),
    created = false;
  const { root } = parseSessionProgram(source);
  assertAdmittedTree(root);
  for (const statement of root.args) {
    const assigned = statement.kind === "binary" && statement.text === "=";
    const node = assigned ? statement.args[1] : statement;
    const [arg, cell] = node.args;
    if (node.kind !== "call" || !notebookActions.includes(node.text) || !arg)
      throw Error("Expected notebook operation");
    if (node.text === "NotebookWrite") {
      if (
        assigned ||
        !book ||
        arg.kind !== "symbol" ||
        arg.text !== book.name ||
        node.args.length !== 2 ||
        cell.text !== "Cell"
      )
        throw Error("Write requires the active notebook and one Cell");
      const [next] = cells(text(cell));
      book.cells.splice(book.cursor, Number(book.replace), next);
      book.cursor++;
      book.replace = false;
      book.revision++;
    } else {
      const name = assigned ? statement.args[0].text : "nb";
      if (
        created ||
        !validName(name) ||
        (assigned && statement.args[0].kind !== "symbol") ||
        node.args.length !== 1 ||
        (node.text === "NotebookPut" ? arg.text !== "Notebook" : arg.kind !== "list")
      )
        throw Error("Expected one notebook of string cells");
      const rows = cells(node.text === "NotebookPut" ? text(arg) : "Notebook[" + text(arg) + "]");
      book = { id: identity, name, cells: rows, revision: 1, cursor: rows.length, replace: false };
      created = true;
    }
    validate(book);
  }
  if (!book || !root.args.length) throw Error("No notebook");
  const data = { handler, source, before: structuredClone(active), after: book };
  return freeze({ ...data, checksum: structuralHash(data) });
}

/** Inspect saved data without running the stored source. Strict replay is a separate user action. */
export function readNotebook(text: string): NotebookReceipt[] {
  if (text.length > 1048576) throw Error("Notebook history limit");
  const rows = JSON.parse(text);
  if (!Array.isArray(rows) || rows.length > 64) throw Error("Notebook history limit");
  for (const row of rows) {
    const { checksum, ...data } = row;
    if (
      data.handler !== handler ||
      typeof data.source !== "string" ||
      data.source.length > 1024 ||
      structuralHash(data) !== checksum
    )
      throw Error("Notebook evidence changed");
    validate(data.after);
    if (data.before !== null) validate(data.before);
  }
  return freeze(rows);
}
export function replayNotebook(receipt: NotebookReceipt) {
  const [checked] = readNotebook(JSON.stringify([receipt]));
  const replay = runNotebook(checked.source, checked.before, checked.before?.revision ?? 0, checked.after.id);
  if (replay.checksum !== checked.checksum) throw Error("Replay differs from saved revision");
  return replay;
}
