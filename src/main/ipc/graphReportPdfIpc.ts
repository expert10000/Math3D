import { BrowserWindow, dialog, ipcMain } from "electron";
import { writeFile } from "node:fs/promises";

/** No paths, preloads, scripts or external resources are accepted by the PDF renderer. */
export function registerGraphReportPdfIpc(): void {
  const pending = new Set<number>();
  for (const kind of ["graph", "mesh", "curve"] as const) ipcMain.handle(`${kind}Report:pdf`, async (event, html: unknown, save: unknown = false) => {
    const owner = BrowserWindow.fromWebContents(event.sender);
    if (!owner || owner.isDestroyed() || event.senderFrame !== event.sender.mainFrame || pending.has(event.sender.id)) throw new Error("PDF export is unavailable or already running.");
    if (typeof save !== "boolean" || typeof html !== "string" || Buffer.byteLength(html) > (kind === "graph" ? 2 : 4) * 1024 * 1024 || !html.startsWith("<!doctype html>")) throw new Error("Invalid or oversized publication layout.");
    pending.add(event.sender.id);
    const print = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true,
      javascript: false, webSecurity: true, partition: `${kind}-pdf-${event.sender.id}-${Date.now()}` } });
    print.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    print.webContents.session.webRequest.onBeforeRequest((request, callback) => callback({ cancel: !request.url.startsWith("data:") }));
    print.webContents.on("will-navigate", event => event.preventDefault());
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const render = async () => {
        // Enforce a host CSP before all renderer-provided markup; JavaScript is also disabled at the engine level.
        await print.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html.replace("<head>", "<head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'\">"))}`);
        const pdf = await print.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, generateTaggedPDF: true,
          displayHeaderFooter: true, headerTemplate: kind !== "graph"
            ? `<div style="font:9px sans-serif;width:100%;padding:0 14mm;color:#64748b">MATH3D / ${kind.toUpperCase()} SCIENTIFIC REPORT</div>` : "<span></span>",
          footerTemplate: '<div style="font:9px sans-serif;width:100%;text-align:center;color:#64748b">Math3D · <span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
        if (pdf.length > 16 * 1024 * 1024) throw new Error("PDF exceeds 16 MiB. Select fewer result cards.");
        return new Uint8Array(pdf);
      };
      const bytes = await Promise.race([render(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("PDF rendering exceeded 20 seconds.")), 20000); })]);
      clearTimeout(timer);
      if (!save) return { bytes, saved: false, cancelled: false };
      if (owner.isDestroyed()) throw new Error("The source window closed before PDF saving.");
      const choice = await dialog.showSaveDialog(owner, { title: `Export ${kind === "mesh" ? "Mesh" : kind === "curve" ? "Curves" : "Graph"} Report PDF`, defaultPath: `${kind}-report.pdf`, filters: [{ name: "PDF document", extensions: ["pdf"] }] });
      if (choice.canceled || !choice.filePath) return { bytes, saved: false, cancelled: true };
      await writeFile(choice.filePath, bytes);
      return { bytes, saved: true, cancelled: false };
    } finally { clearTimeout(timer); if (!print.isDestroyed()) print.destroy(); pending.delete(event.sender.id); }
  });
}
