/** Capture styles with a bounded SVG, then rasterize persisted snapshots without executable SVG markup. */
export function captureGraphReportFigure(): string | null {
      const svg = globalThis.document.querySelector<SVGSVGElement>('[data-testid="graph2d-plot"]');
      let svgText = "";
      if (svg && svg.querySelectorAll("*").length <= 20000) {
        const copy = svg.cloneNode(true) as SVGSVGElement;
        // Percentage SVG dimensions otherwise rasterize at the browser's 300×150 default.
        const bounds = svg.getBoundingClientRect();
        copy.setAttribute("width", String(Math.max(1, Math.ceil(bounds.width))));
        copy.setAttribute("height", String(Math.max(1, Math.ceil(bounds.height))));
        const originals = [svg, ...svg.querySelectorAll<SVGElement>("*")];
        const copies = [copy, ...copy.querySelectorAll<SVGElement>("*")];
        originals.forEach((element, index) => {
          const computed = getComputedStyle(element);
          for (const property of ["fill", "stroke", "stroke-width", "stroke-dasharray", "opacity", "font-family", "font-size", "font-weight"])
            copies[index]!.style.setProperty(property, computed.getPropertyValue(property));
        });
        copy.style.backgroundColor = getComputedStyle(svg.closest(".graph2d-workspace")!).getPropertyValue("--graph2d-chart-bg").trim();
        svgText = new XMLSerializer().serializeToString(copy);
      }
      return svgText && new TextEncoder().encode(svgText).length <= 2 * 1024 * 1024 ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}` : null;
}
export async function graphReportRaster(source: string | null): Promise<string | null> {
  if (!source) return null;
  return new Promise(resolve => {
    const image = new Image();
    const timer = setTimeout(() => resolve(null), 3000);
    image.onerror = () => { clearTimeout(timer); resolve(null); };
    image.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = globalThis.document.createElement("canvas");
        const scale = Math.min(1, 900 / Math.max(1, image.naturalWidth), 550 / Math.max(1, image.naturalHeight));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d"); if (!context) { resolve(null); return; }
        context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height);
        for (const quality of [.8, .55, .3]) { const raster = canvas.toDataURL("image/jpeg", quality); if (raster.length <= 96 * 1024) { resolve(raster); return; } }
        resolve(null);
      } catch { resolve(null); }
    };
    image.src = source;
  });
}
