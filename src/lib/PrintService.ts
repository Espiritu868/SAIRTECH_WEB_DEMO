// @ts-ignore
import qz from 'qz-tray';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

export type PrintMode = 'BROWSER' | 'PDF' | 'QZTRAY';
export type PaperWidth = '58mm' | '80mm';

export interface PrintSettings {
  mode: PrintMode;
  receiptPrinter: string;
  stickerPrinter: string;
  paperWidth?: PaperWidth;
}

export const defaultPrintSettings: PrintSettings = {
  mode: 'BROWSER',
  receiptPrinter: '',
  stickerPrinter: '',
  paperWidth: '80mm'
};

export const getPrintSettings = (): PrintSettings => {
  if (typeof window === 'undefined') return defaultPrintSettings;
  const stored = localStorage.getItem('sairtech_print_settings');
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      return {
        ...defaultPrintSettings,
        ...parsed,
        paperWidth: (parsed.paperWidth === '58mm') ? '58mm' : '80mm'
      };
    } catch (e) {
      console.error('Error parsing print settings', e);
    }
  }
  return defaultPrintSettings;
};

export const savePrintSettings = (settings: PrintSettings) => {
  if (typeof window === 'undefined') return;
  localStorage.setItem('sairtech_print_settings', JSON.stringify(settings));
};

// ==========================================
// QZ TRAY CERTIFICATE SETUP
// The certificate is at /qz-cert.txt (public folder)
// The private key is loaded from the API route /api/qz-sign
// ==========================================
const setupQZSecurity = () => {
  qz.security.setCertificatePromise((_resolve: (cert: string) => void, reject: (err: any) => void) => {
    fetch('/qz-cert.txt')
      .then(res => res.text())
      .then(cert => _resolve(cert))
      .catch(err => reject(err));
  });

  qz.security.setSignatureAlgorithm("SHA512");

  qz.security.setSignaturePromise((toSign: string) => {
    return (resolve: (sig: string) => void, reject: (err: any) => void) => {
      fetch(`/api/qz-sign?request=${encodeURIComponent(toSign)}`)
        .then(res => res.text())
        .then(sig => resolve(sig))
        .catch(err => reject(err));
    };
  });
};

// ==========================================
// QZ TRAY FUNCTIONS
// ==========================================
let qzConnected = false;

export const connectQZ = async (): Promise<boolean> => {
  if (qzConnected) return true;
  try {
    setupQZSecurity();
    if (!qz.websocket.isActive()) {
      await qz.websocket.connect();
    }
    qzConnected = true;
    return true;
  } catch (error) {
    console.error("No se pudo conectar a QZ Tray. Asegúrese de que esté ejecutándose.", error);
    qzConnected = false;
    return false;
  }
};


export const findPrinters = async (): Promise<string[]> => {
  try {
    const connected = await connectQZ();
    if (!connected) throw new Error("QZ Tray no está conectado");
    const printers = await qz.printers.find();
    return printers;
  } catch (error) {
    console.error("Error buscando impresoras:", error);
    return [];
  }
};

export const printHTMLSilent = async (printerName: string, elementIdOrHtml: string): Promise<boolean> => {
  let measureHost: HTMLDivElement | null = null;

  try {
    const connected = await connectQZ();
    if (!connected) throw new Error("QZ Tray no está conectado");
    if (!printerName) throw new Error("No hay impresora seleccionada");

    const settings = getPrintSettings();
    const is80 = settings.paperWidth !== '58mm';

    // Área imprimible real para térmicas ESC/POS 203 DPI (ej. 3nStar RPT004 / POS-80C):
    // Rollo 80mm -> 72mm imprimibles (576 dots @ 203 DPI ≈ 272px @ 96 DPI)
    // Rollo 58mm -> 48mm imprimibles (384 dots @ 203 DPI ≈ 181px @ 96 DPI)
    const printableWidthMm = is80 ? 72 : 48;
    const printableWidthCss = `${printableWidthMm}mm`;
    const measureWidthPx = is80 ? 272 : 181;

    let htmlData = '';
    let domHeight = 600;

    const element = document.getElementById(elementIdOrHtml);
    if (element) {
      // Clonar el ticket fuera del layout del ERP (sin heredar w-screen, flex-1, max-w-7xl)
      // para medir su altura exacta a 272px (72mm @ 96 DPI) o 181px (48mm @ 96 DPI) sin parpadeos en pantalla
      const clone = element.cloneNode(true) as HTMLElement;
      clone.classList.remove('hidden');
      clone.style.display = 'block';
      clone.style.position = 'static';
      clone.style.width = printableWidthCss;
      clone.style.maxWidth = printableWidthCss;
      clone.style.margin = '0';
      clone.style.padding = '0';
      clone.style.border = 'none';
      clone.style.boxShadow = 'none';
      clone.style.borderRadius = '0';

      // Forzar atributos SVG explícitos (fill="none", stroke puro, stroke-width grueso y crispEdges)
      // para evitar que el motor rasterizador de QZ Tray rellene en negro o difumine los iconos de lucide-react
      const svgs = clone.querySelectorAll('svg:not(.pattern-svg)');
      svgs.forEach((svg) => {
        const isInverted = !!svg.closest('.tk-banner-inverted, .pl-banner-inverted, .inverted-icon');
        const strokeColor = isInverted ? '#ffffff' : '#000000';
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', strokeColor);
        svg.setAttribute('stroke-width', '2.75');
        svg.setAttribute('shape-rendering', 'crispEdges');
        (svg as SVGElement).style.fill = 'none';
        (svg as SVGElement).style.stroke = strokeColor;
        (svg as SVGElement).style.shapeRendering = 'crispEdges';

        const shapes = svg.querySelectorAll('path, rect, circle, ellipse, line, polyline, polygon');
        shapes.forEach((shape) => {
          shape.setAttribute('fill', 'none');
          shape.setAttribute('stroke', strokeColor);
          shape.setAttribute('stroke-width', '2.75');
          shape.setAttribute('shape-rendering', 'crispEdges');
          (shape as SVGElement).style.fill = 'none';
          (shape as SVGElement).style.stroke = strokeColor;
          (shape as SVGElement).style.shapeRendering = 'crispEdges';
        });
      });

      // Medir altura real en un contenedor aislado fijado exactamente a 272px (72mm @ 96 DPI)
      measureHost = document.createElement('div');
      measureHost.style.position = 'fixed';
      measureHost.style.left = '-9999px';
      measureHost.style.top = '0';
      measureHost.style.width = `${measureWidthPx}px`;
      measureHost.style.maxWidth = `${measureWidthPx}px`;
      measureHost.style.margin = '0';
      measureHost.style.padding = '11px 0 0 0'; // 3mm top padding ≈ 11px @ 96 DPI
      measureHost.style.boxSizing = 'border-box';
      measureHost.style.visibility = 'hidden';
      measureHost.style.pointerEvents = 'none';

      // Override local durante medición para que .ticket-container use 100% de los 272px sin padding lateral extra
      const innerTickets = clone.querySelectorAll<HTMLElement>('.ticket-container, .tarjeta-receipt-container, .cuenta-receipt-container');
      innerTickets.forEach((t) => {
        t.style.width = '100%';
        t.style.maxWidth = '100%';
        t.style.padding = '0';
        t.style.margin = '0';
      });

      measureHost.appendChild(clone);
      document.body.appendChild(measureHost);

      domHeight = Math.max(measureHost.scrollHeight, clone.scrollHeight, clone.offsetHeight) || 600;
      htmlData = clone.outerHTML;
    } else if (elementIdOrHtml.trim().startsWith('<')) {
      htmlData = elementIdOrHtml;
    } else {
      throw new Error("No se encontró el elemento a imprimir");
    }

    // Cálculo exacto de altura en mm desde 96 DPI (1px = 25.4 / 96 ≈ 0.264583 mm) + 12mm de margen de corte seguro
    const calculatedHeightMm = Math.ceil(domHeight * 0.264583) + 12;
    const dynamicHeightMm = Math.max(60, calculatedHeightMm);

    const config = qz.configs.create(printerName, {
      units: 'mm',
      size: { width: printableWidthMm, height: dynamicHeightMm },
      margins: 0,
      density: 203,
      scaleContent: true, // Emparejado 1:1 con options.pageWidth === size.width (72mm === 72mm) para mapear 96 DPI -> 203 DPI sin encoger
      rasterize: true,
      colorType: 'blackwhite',
      interpolation: 'nearest-neighbor'
    });

    const data = [{
      type: 'pixel',
      format: 'html',
      flavor: 'plain',
      options: {
        pageWidth: printableWidthMm
      },
      data: `<!DOCTYPE html>
<html lang="es" style="margin:0;padding:0;width:${printableWidthCss};max-width:${printableWidthCss};">
<head>
  <meta charset="utf-8" />
  <style>
    @page {
      size: ${printableWidthCss} auto;
      margin: 0;
    }
    *, *::before, *::after {
      box-sizing: border-box !important;
      zoom: 1 !important;
      transform: none !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      -webkit-font-smoothing: none !important;
      -moz-osx-font-smoothing: grayscale !important;
      font-smooth: never !important;
      text-rendering: optimizeSpeed !important;
    }
    html, body {
      width: ${printableWidthCss} !important;
      max-width: ${printableWidthCss} !important;
      margin: 0 !important;
      padding: 0 !important;
      overflow: hidden !important;
      box-sizing: border-box !important;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
      background: #ffffff !important;
      color: #000000 !important;
      line-height: 1.25 !important;
      zoom: 1 !important;
      transform: none !important;
      -webkit-font-smoothing: none !important;
    }
    img {
      image-rendering: pixelated !important;
      image-rendering: crisp-edges !important;
    }
    svg {
      shape-rendering: crispEdges !important;
      image-rendering: pixelated !important;
    }
    svg:not(.pattern-svg),
    svg:not(.pattern-svg) path,
    svg:not(.pattern-svg) rect,
    svg:not(.pattern-svg) circle,
    svg:not(.pattern-svg) ellipse,
    svg:not(.pattern-svg) line,
    svg:not(.pattern-svg) polyline,
    svg:not(.pattern-svg) polygon {
      fill: none !important;
      stroke-width: 2.75px !important;
      shape-rendering: crispEdges !important;
    }
  </style>
</head>
<body style="margin:0;padding:0;width:${printableWidthCss};max-width:${printableWidthCss};overflow:hidden;background:#ffffff;color:#000000;">
  <div id="qz-print-wrapper" style="width:${printableWidthCss};max-width:${printableWidthCss};margin:0;padding:3mm 0 0 0;box-sizing:border-box;">
    ${htmlData}
  </div>
  <style>
    /* Reglas finales de máxima precedencia para QZ Tray JavaFX WebView */
    html, body {
      width: ${printableWidthCss} !important;
      max-width: ${printableWidthCss} !important;
      margin: 0 !important;
      padding: 0 !important;
      overflow: hidden !important;
    }
    #qz-print-wrapper {
      display: block !important;
      position: static !important;
      width: ${printableWidthCss} !important;
      max-width: ${printableWidthCss} !important;
      margin: 0 !important;
      padding: 3mm 0 0 0 !important;
      box-sizing: border-box !important;
    }
    #print-root,
    #print-root-factura,
    #print-root-poliza,
    #print-root-tarjeta,
    #print-root-cuenta,
    #print-receipt,
    #print-orden-taller,
    #print-orden-historial,
    #print-reporte-caja,
    #print-recibo-prestamo,
    .print-ticket,
    .ticket-container,
    .tarjeta-receipt-container,
    .cuenta-receipt-container {
      display: block !important;
      position: static !important;
      width: ${printableWidthCss} !important;
      max-width: ${printableWidthCss} !important;
      margin: 0 !important;
      padding: 0 !important;
      border: none !important;
      box-shadow: none !important;
      border-radius: 0 !important;
      box-sizing: border-box !important;
      zoom: 1 !important;
      transform: none !important;
    }
  </style>
</body>
</html>`
    }];

    await qz.print(config, data);
    return true;
  } catch (error) {
    console.error("Error imprimiendo silenciosamente:", error);
    return false;
  } finally {
    if (measureHost && measureHost.parentNode) {
      measureHost.parentNode.removeChild(measureHost);
    }
  }
};

/**
 * Imprime un ticket térmico en modo Navegador usando un <iframe> dedicado y limpio,
 * completamente aislado del layout del ERP (Sidebar, Header, modales, grids).
 * Fuerza @page { size: 80mm auto; margin: 0; } y ancho imprimible exacto de 72mm (o 48mm para 58mm)
 * para evitar que el navegador encoja el ticket en miniatura en la esquina izquierda.
 */
export const printHTMLBrowserClean = async (elementIdOrHtml: string): Promise<boolean> => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;

  try {
    const settings = getPrintSettings();
    const is80 = settings.paperWidth !== '58mm';
    const pageSizeWidth = is80 ? '80mm' : '58mm';
    const printableWidth = is80 ? '72mm' : '48mm';

    let htmlData = '';
    const element = document.getElementById(elementIdOrHtml);

    if (element) {
      const originalDisplay = element.style.display;
      const hadHiddenClass = element.classList.contains('hidden');
      if (hadHiddenClass) element.classList.remove('hidden');
      element.style.display = 'block';

      const svgs = element.querySelectorAll('svg:not(.pattern-svg)');
      svgs.forEach((svg) => {
        const isInverted = !!svg.closest('.tk-banner-inverted, .pl-banner-inverted, .inverted-icon');
        const strokeColor = isInverted ? '#ffffff' : '#000000';
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', strokeColor);
        svg.setAttribute('stroke-width', '2.75');
        svg.setAttribute('shape-rendering', 'crispEdges');
        (svg as SVGElement).style.fill = 'none';
        (svg as SVGElement).style.stroke = strokeColor;
        (svg as SVGElement).style.shapeRendering = 'crispEdges';
      });

      htmlData = element.outerHTML;
      element.style.display = originalDisplay;
      if (hadHiddenClass) element.classList.add('hidden');
    } else if (elementIdOrHtml.trim().startsWith('<')) {
      htmlData = elementIdOrHtml;
    } else {
      window.print();
      return true;
    }

    const existingIframe = document.getElementById('sairtech-clean-print-iframe');
    if (existingIframe) existingIframe.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'sairtech-clean-print-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentWindow?.document;
    if (!iframeDoc || !iframe.contentWindow) {
      iframe.remove();
      window.print();
      return true;
    }

    iframeDoc.open();
    iframeDoc.write(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Impresión Térmica SairTech</title>
  <style>
    @page {
      size: ${pageSizeWidth} auto;
      margin: 0;
    }
    *, *::before, *::after {
      box-sizing: border-box !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      -webkit-font-smoothing: none !important;
      font-smooth: never !important;
    }
    html, body {
      width: ${printableWidth} !important;
      max-width: ${printableWidth} !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      color: #000000 !important;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
      line-height: 1.25 !important;
      zoom: 1 !important;
      transform: none !important;
    }
    .no-print,
    .print\\:hidden {
      display: none !important;
    }
    img {
      image-rendering: pixelated !important;
      image-rendering: crisp-edges !important;
    }
    svg {
      shape-rendering: crispEdges !important;
    }
  </style>
</head>
<body>
  <div id="sairtech-print-wrapper">
    ${htmlData}
  </div>
  <style>
    /* Reglas finales de máxima precedencia (sobreescriben cualquier <style> interno del ticket) */
    @page {
      size: ${pageSizeWidth} auto;
      margin: 0;
    }
    html, body {
      width: ${printableWidth} !important;
      max-width: ${printableWidth} !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      color: #000000 !important;
      zoom: 1 !important;
      transform: none !important;
    }
    #sairtech-print-wrapper {
      display: block !important;
      position: static !important;
      width: ${printableWidth} !important;
      max-width: ${printableWidth} !important;
      margin: 0 !important;
      padding: 3mm 0 0 0 !important;
      box-sizing: border-box !important;
      zoom: 1 !important;
      transform: none !important;
    }
    #print-root,
    #print-root-factura,
    #print-root-poliza,
    #print-root-tarjeta,
    #print-root-cuenta,
    #print-receipt,
    #print-orden-taller,
    #print-orden-historial,
    #print-reporte-caja,
    #print-recibo-prestamo,
    .print-ticket,
    .ticket-container,
    .tarjeta-receipt-container,
    .cuenta-receipt-container {
      display: block !important;
      position: static !important;
      width: ${printableWidth} !important;
      max-width: ${printableWidth} !important;
      margin: 0 !important;
      padding: 0 !important;
      border: none !important;
      box-shadow: none !important;
      border-radius: 0 !important;
      box-sizing: border-box !important;
      zoom: 1 !important;
      transform: none !important;
    }
  </style>
</body>
</html>`);
    iframeDoc.close();

    // Esperar a que carguen imágenes (logo binarizado y código QR) antes de abrir el diálogo de impresión
    await new Promise<void>((resolve) => {
      const imgs = Array.from(iframeDoc.querySelectorAll('img'));
      if (imgs.length === 0) return setTimeout(resolve, 60);

      let pending = imgs.length;
      const done = () => {
        pending -= 1;
        if (pending <= 0) resolve();
      };

      imgs.forEach((img) => {
        if (img.complete) {
          done();
        } else {
          img.onload = done;
          img.onerror = done;
        }
      });

      // Fallback de seguridad por si alguna imagen tarda
      setTimeout(resolve, 450);
    });

    const iframeWin = iframe.contentWindow;
    const cleanup = () => {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 500);
    };

    iframeWin.onafterprint = cleanup;
    iframeWin.focus();
    iframeWin.print();

    // Limpieza de respaldo si el navegador no dispara onafterprint
    setTimeout(cleanup, 60000);
    return true;
  } catch (error) {
    console.error("Error en printHTMLBrowserClean:", error);
    window.print();
    return false;
  }
};

import { generateSingleStickerPDFBase64, StickerProps } from "@/app/inventario/LabelGenerator";

export const printLabelSilent = async (
  printerName: string,
  propsOrBase64: StickerProps | string,
  copies: number = 1
): Promise<boolean> => {
  try {
    const connected = await connectQZ();
    if (!connected) throw new Error("QZ Tray no está conectado");
    if (!printerName) throw new Error("No hay impresora seleccionada");

    const base64PDF =
      typeof propsOrBase64 === "string"
        ? propsOrBase64
        : await generateSingleStickerPDFBase64(propsOrBase64);

    const config = qz.configs.create(printerName, {
      margins: 0,
      size: { width: 50, height: 25 },
      units: 'mm',
      copies: copies,
      colorType: 'blackwhite' 
    });

    const data = [{
      type: 'pixel',
      format: 'pdf',
      flavor: 'base64',
      data: base64PDF
    }];

    await qz.print(config, data);
    return true;
  } catch (error) {
    console.error("Error imprimiendo etiqueta PDF:", error);
    return false;
  }
};

// ==========================================
// PDF GENERATION
// ==========================================
export const generatePDF = async (elementId: string, filename: string = 'Recibo.pdf') => {
  try {
    const element = document.getElementById(elementId);
    if (!element) throw new Error("Elemento no encontrado");

    const settings = getPrintSettings();
    const is80 = settings.paperWidth !== '58mm';
    const paperWidthMm = is80 ? 80 : 58;

    // We must ensure the element is visible for html2canvas
    // Since we hide #print-root normally, we temporarily show it
    const originalDisplay = element.style.display;
    element.style.display = 'block';
    
    // Give it an exact pixel width matching the roll width at 96 DPI (80mm ≈ 302px, 58mm ≈ 219px)
    element.style.width = is80 ? '302px' : '219px';
    element.style.position = 'absolute';
    element.style.left = '-9999px';

    // Protección anti-crash de memoria (OOM): adaptar el factor de escala a la altura del ticket
    // En tickets de 200+ ítems, un scale fijo de 2 genera un canvas de más de 20,000px desbordando los límites del navegador
    const domHeight = element.offsetHeight || 1000;
    let adaptiveScale = 2;
    if (domHeight > 6000) {
      adaptiveScale = 1;
    } else if (domHeight > 3000) {
      adaptiveScale = 1.25;
    } else if (domHeight > 1500) {
      adaptiveScale = 1.5;
    }

    const canvas = await html2canvas(element, { 
      scale: adaptiveScale,
      logging: false,
      useCORS: true,
      backgroundColor: '#ffffff'
    });
    
    // Restore
    element.style.display = originalDisplay;
    element.style.position = '';
    element.style.left = '';
    element.style.width = '';

    const imgData = canvas.toDataURL('image/png');
    const pdfHeightMm = (canvas.height * paperWidthMm) / canvas.width;

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [paperWidthMm, pdfHeightMm]
    });

    pdf.addImage(imgData, 'PNG', 0, 0, paperWidthMm, pdfHeightMm);
    pdf.save(filename);
    return true;
  } catch (error) {
    console.error("Error generando PDF:", error);
    return false;
  }
};
