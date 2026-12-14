/**
 * LabelGenerator.ts
 * 
 * Genera etiquetas de inventario en formato 5x3cm (189x113 pts @96dpi aprox).
 * - Etiqueta Estándar: para productos generales del inventario
 * - Etiqueta Knijico:  para pantallas de la sección Knijico
 * 
 * Usa la API Canvas del navegador para dibujar el código de barras (JsBarcode)
 * y luego exporta como PDF vía jsPDF.
 */

import { jsPDF } from "jspdf";
import JsBarcode from "jsbarcode";
import { SAIRTECH_LOGO_BASE64 } from "@/lib/LogoBase64";

// ── Dimensiones de la etiqueta 5cm x 3cm a 72 DPI (unidades jsPDF = mm) ──────
const LABEL_W_MM = 50; // 5 cm
const LABEL_H_MM = 30; // 3 cm

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Genera el SVG de un código de barras CODE128 como dataURL PNG usando canvas */
function barcodeToDataURL(value: string): string {
  const canvas = document.createElement("canvas");
  JsBarcode(canvas, value, {
    format: "CODE128",
    width: 2,
    height: 40,
    displayValue: false,
    margin: 0,
    background: "#ffffff",
    lineColor: "#000000",
  });
  return canvas.toDataURL("image/png");
}

/** Trunca texto para que no desborde */
function truncateText(doc: jsPDF, text: string, maxWidth: number): string {
  const width = doc.getTextWidth(text);
  if (width <= maxWidth) return text;
  while (doc.getTextWidth(text + "…") > maxWidth && text.length > 0) {
    text = text.slice(0, -1);
  }
  return text + "…";
}

// ── Etiqueta ESTÁNDAR (Inventario General) ────────────────────────────────────

export interface StandardLabelData {
  id_producto: number;
  nombre_producto: string;
  precio_venta: number;
  ubicacion?: string;       // ej. "TABLA 4"
  storeName?: string;       // ej. "SAIRTECH SANTA BÁRBARA"
}

export function printStandardLabels(products: StandardLabelData[], copies: number = 1) {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: [LABEL_W_MM, LABEL_H_MM],
  });

  let isFirst = true;

  products.forEach((product) => {
    for (let c = 0; c < copies; c++) {
      if (!isFirst) doc.addPage([LABEL_W_MM, LABEL_H_MM], "landscape");
      isFirst = false;

      const id = product.id_producto;
      const barcodeValue = id.toString().padStart(12, "0");
      const barcodeImg = barcodeToDataURL(barcodeValue);

      // ── Fondo blanco ──
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 0, LABEL_W_MM, LABEL_H_MM, "F");

      // ── Borde fino ──
      doc.setDrawColor(180, 180, 180);
      doc.setLineWidth(0.2);
      doc.rect(0.5, 0.5, LABEL_W_MM - 1, LABEL_H_MM - 1);

      // ── Nombre tienda (top-left) ──
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(50, 50, 50);
      const store = (product.storeName || "SAIRTECH").toUpperCase();
      doc.text(store, 2, 4);

      // ── ID (top-right) con margen seguro ──
      doc.setFontSize(5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(80, 80, 80);
      doc.text(barcodeValue, LABEL_W_MM - 3.5, 4, { align: "right" });

      // ── Precio (debajo del ID, top-right) ──
      doc.setFontSize(6.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(0, 0, 0);
      doc.text(`L ${product.precio_venta.toFixed(2)}`, LABEL_W_MM - 3.5, 8.5, { align: "right" });

      // ── Nombre del producto (centro, bold, limpio sin corchetes) ──
      doc.setFontSize(7);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(0, 0, 0);
      let prodName = product.nombre_producto.trim();
      if (prodName.startsWith("[") && prodName.endsWith("]")) {
        prodName = prodName.slice(1, -1).trim();
      }
      const lines = doc.splitTextToSize(prodName.toUpperCase(), LABEL_W_MM - 6);
      const displayLines = lines.slice(0, 2);
      const nameY = 11.5;
      displayLines.forEach((line: string, i: number) => {
        doc.text(line, LABEL_W_MM / 2, nameY + i * 3.8, { align: "center" });
      });

      // ── Código de barras ──
      const barcodeY = 18;
      const barcodeH = 7;
      const barcodeW = LABEL_W_MM - 8;
      doc.addImage(barcodeImg, "PNG", 4, barcodeY, barcodeW, barcodeH);

      // ── Ubicación (bottom) ──
      if (product.ubicacion) {
        doc.setFontSize(5.5);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(60, 60, 60);
        doc.text(`UBICACIÓN: ${product.ubicacion.toUpperCase()}`, LABEL_W_MM / 2, LABEL_H_MM - 2, { align: "center" });
      }
    }
  });

  doc.save(`Etiquetas_Inventario_${new Date().toISOString().split("T")[0]}.pdf`);
}

// ── Etiqueta KNIJICO (Pantallas) ──────────────────────────────────────────────

export interface KnijicoLabelData {
  id_pantalla: number;
  modelo_equipo: string;
  codigo_barras?: string;
  precio_cliente?: number;
  precio_tecnico?: number;
  nombre_lote?: string;
  numero_caja?: number;
}

export function printKnijicoLabels(pantallas: KnijicoLabelData[], copies: number = 1) {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: [LABEL_W_MM, LABEL_H_MM],
  });

  let isFirst = true;

  pantallas.forEach((p) => {
    for (let c = 0; c < copies; c++) {
      if (!isFirst) doc.addPage([LABEL_W_MM, LABEL_H_MM], "landscape");
      isFirst = false;

      const barcodeValue = p.codigo_barras || ("7" + String(p.id_pantalla).padStart(12, "0"));
      const barcodeImg = barcodeToDataURL(barcodeValue);

      // ── Fondo ──
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 0, LABEL_W_MM, LABEL_H_MM, "F");

      // ── Franja superior (marca Knijico) ──
      doc.setFillColor(234, 88, 12); // orange-600
      doc.rect(0, 0, LABEL_W_MM, 5.5, "F");

      // ── Texto en la franja (margen seguro) ──
      doc.setFontSize(5.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(255, 255, 255);
      doc.text("KNIJICO", 3, 3.8);
      doc.setFont("helvetica", "bold");
      doc.text(`ID: ${barcodeValue}`, LABEL_W_MM - 3.5, 3.8, { align: "right" });

      // ── Modelo del equipo ──
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(0, 0, 0);
      const lines = doc.splitTextToSize(p.modelo_equipo.toUpperCase(), LABEL_W_MM - 6);
      const displayLines = lines.slice(0, 2);
      displayLines.forEach((line: string, i: number) => {
        doc.text(line, LABEL_W_MM / 2, 9.5 + i * 3.5, { align: "center" });
      });

      // ── Código de barras (ampliado al retirar precios) ──
      const barcodeW = LABEL_W_MM - 8;
      doc.addImage(barcodeImg, "PNG", 4, 16.5, barcodeW, 8);

      // ── Lote / Caja (bottom) ──
      if (p.nombre_lote || p.numero_caja) {
        doc.setFontSize(5.5);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(80, 80, 80);
        const loteText = [
          p.nombre_lote ? `LOTE: ${p.nombre_lote.toUpperCase()}` : "",
          p.numero_caja ? `CAJA: ${p.numero_caja}` : "",
        ]
          .filter(Boolean)
          .join("   |   ");
        doc.text(loteText, LABEL_W_MM / 2, LABEL_H_MM - 2, { align: "center" });
      }
    }
  });

  doc.save(`Etiquetas_Knijico_${new Date().toISOString().split("T")[0]}.pdf`);
}

// ── GENERACIÓN INDIVIDUAL PARA QZ TRAY ────────────────────────────────────────

export interface OptimizedLogoResult {
  dataUrl: string;
  width: number;
  height: number;
  aspectRatio: number;
}

/**
 * Procesa y optimiza el logo para impresoras térmicas monocromáticas:
 * - Fondo blanco sólido #FFFFFF para eliminar artefactos y fondos negros en PNG transparentes
 * - Binarización nítida píxel a píxel (luminancia < 215 y alpha > 50 => negro puro; resto => blanco)
 * - Retorna dataUrl, width, height y aspectRatio para dimensionamiento exacto y no cuadrado
 */
async function getThermalOptimizedLogo(logoSrc: string): Promise<OptimizedLogoResult | null> {
  return new Promise((resolve) => {
    try {
      if (typeof window === "undefined" || typeof document === "undefined" || !logoSrc) {
        return resolve(null);
      }
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width || 300;
          const h = img.naturalHeight || img.height || 300;
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) {
            return resolve({ dataUrl: logoSrc, width: w, height: h, aspectRatio: w / (h || 1) });
          }

          // 1. Fondo blanco sólido
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, w, h);

          // 2. Dibujar imagen completa al 100% de la escala sin recortes
          ctx.drawImage(img, 0, 0, w, h);

          // 3. Binarización nítida para impresora térmica
          const imgData = ctx.getImageData(0, 0, w, h);
          const data = imgData.data;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const a = data[i + 3];

            // Luminancia perceptual
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;

            // Si es transparente o casi blanco -> blanco puro
            if (a < 50 || lum > 215) {
              data[i] = 255;
              data[i + 1] = 255;
              data[i + 2] = 255;
              data[i + 3] = 255;
            } else {
              // Cualquier trazo visible -> negro puro sólido
              data[i] = 0;
              data[i + 1] = 0;
              data[i + 2] = 0;
              data[i + 3] = 255;
            }
          }
          ctx.putImageData(imgData, 0, 0);

          resolve({
            dataUrl: canvas.toDataURL("image/png"),
            width: w,
            height: h,
            aspectRatio: w / (h || 1)
          });
        } catch {
          resolve({ dataUrl: logoSrc, width: 100, height: 100, aspectRatio: 1 });
        }
      };
      img.onerror = () => {
        resolve(null);
      };
      img.src = logoSrc;
    } catch {
      resolve(null);
    }
  });
}

export interface StickerProps {
  barcodeValue: string;
  description: string;
  location?: string;
  type?: 'estandar' | 'knijico' | 'taller';
  orderNumber?: string;
  clientName?: string;
  technician?: string;
  password?: string;
  device?: string;
  problemDescription?: string;
  
  // Store / Company Active Logo & Name
  storeName?: string;
  logoBase64?: string | null;

  // Knijico specific (mantener opcionales para retrocompatibilidad)
  precio_cliente?: number;
  precio_tecnico?: number;
  nombre_lote?: string;
  numero_caja?: number;
}

export async function generateSingleStickerPDFBase64(props: StickerProps): Promise<string> {
  const w = 50;
  const h = 25;
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: [w, h],
  });

  let normalizedBarcode = props.barcodeValue || "000000000000";
  if (props.type === 'knijico') {
    // Si viene con el error de 13 dígitos empezando en 000, corregir para que inicie en 7 al imprimir
    if (/^000\d{10}$/.test(normalizedBarcode)) {
      normalizedBarcode = "7" + normalizedBarcode.substring(1);
    }
  }

  const barcodeImg = barcodeToDataURL(normalizedBarcode);

  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, w, h, "F");

  if (props.type === 'taller') {
      const effectiveStoreName =
        props.storeName ||
        (typeof window !== 'undefined' ? localStorage.getItem('label_company_name') : null) ||
        "SAIRTECH";

      const cleanClient = (props.clientName || 'CONSUMIDOR FINAL')
        .replace(/^CLIENTE:\s*/i, '')
        .replace(/\bnull\b|\bundefined\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();

      const cleanDevice = (props.device || props.description || 'EQUIPO')
        .replace(/^EQ:\s*/i, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();

      const cleanSymptom = (props.problemDescription || 'NO SE ESPECIFICÓ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();

      const cleanPass = (props.password || 'N/A')
        .replace(/PatrÃ³n/gi, 'Patrón')
        .trim();

      const cleanTech = (props.technician || 'N/A').toUpperCase();

      // ── FILA 1: MARCA MINIMALISTA (IZQ) + NÚMERO DE ORDEN GRANDE (DER) ──
      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.5);
      doc.text(truncateText(doc, effectiveStoreName.toUpperCase(), 24), 2.2, 4.2);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(`ORD #${props.orderNumber || ''}`, w - 3.2, 4.4, { align: "right" });

      // ── FILA 2: MODELO DEL EQUIPO (ALTA JERARQUÍA VISUAL) ──
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text(truncateText(doc, cleanDevice, w - 5.4), 2.2, 8.3);

      // ── FILA 3: CLIENTE (ICONO VECTORIAL 👤 + NOMBRE Y APELLIDO, SIN ETIQUETA 'CLIENTE:') ──
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.28);
      // Cabeza del icono de usuario 👤
      doc.circle(3.1, 10.4, 0.58, "S");
      // Hombros del icono de usuario 👤
      doc.ellipse(3.1, 11.75, 0.95, 0.5, "S");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.text(truncateText(doc, cleanClient, w - 8.2), 4.6, 11.6);

      // ── FILA 4: CLAVE / PATRÓN Y TÉCNICO (COMPACTO) ──
      doc.setFont("helvetica", "bold");
      doc.setFontSize(5.5);
      doc.text(truncateText(doc, `CLAVE: ${cleanPass}`, 28), 2.2, 14.3);
      doc.text(truncateText(doc, `TEC: ${cleanTech}`, 16), w - 3.2, 14.3, { align: "right" });

      // ── DIVISOR FINO (SIN BORDES GRUESOS NI TABLAS) ──
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.15);
      doc.line(2.2, 15.3, w - 3.2, 15.3);

      // ── FILA 5: SÍNTOMA CON FUENTE GRANDE Y BOLD ──
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      const symptomFull = `SÍNTOMA: ${cleanSymptom}`;
      const symptomLines = doc.splitTextToSize(symptomFull, w - 5.4);
      const displayLines = symptomLines.slice(0, 2);
      displayLines.forEach((line: string, i: number) => {
        const lineText =
          i === 1 && symptomLines.length > 2 ? truncateText(doc, line + "...", w - 5.4) : line;
        doc.text(lineText, 2.2, 18.6 + i * 3.3);
      });
  } else {
      // ══════════════════════════════════════════════════════════════════════════
      // DISEÑO UNIFICADO: ESTÁNDAR / VARIANTES Y KNIJICO (Estilo Knijico térmico)
      // ══════════════════════════════════════════════════════════════════════════

      // ── 1. LOGO DE EMPRESA Y NOMBRE EN EL ENCABEZADO ──
      const logoToUse = props.logoBase64 || SAIRTECH_LOGO_BASE64;
      let hasLogo = false;
      let storeX = 3.0;

      if (logoToUse) {
        try {
          const logoResult = await getThermalOptimizedLogo(logoToUse);
          if (logoResult && logoResult.dataUrl) {
            // Altura objetivo: 4.0mm (dentro del rango 3.8mm - 4.2mm)
            const targetH = 4.0;
            const maxLogoW = 9.5;
            const aspect = logoResult.aspectRatio || 1;
            let logoW = targetH * aspect;
            let logoH = targetH;

            if (logoW > maxLogoW) {
              logoW = maxLogoW;
              logoH = logoW / aspect;
            }

            const logoY = 0.8 + (targetH - logoH) / 2;
            doc.addImage(logoResult.dataUrl, "PNG", 3.0, logoY, logoW, logoH);
            hasLogo = true;
            storeX = 3.0 + logoW + 1.2;
          }
        } catch (e) {
          console.warn("No se pudo cargar el logo para la etiqueta:", e);
          hasLogo = false;
          storeX = 3.0;
        }
      }

      // Nombre de tienda/empresa con prioridad estricta:
      // configuracion.nombre_etiqueta || localStorage('label_company_name') || props.storeName || "SAIRTECH"
      const effectiveStoreName = props.storeName || (typeof window !== 'undefined' ? localStorage.getItem('label_company_name') : null) || "SAIRTECH";
      doc.setFontSize(6.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(0, 0, 0);
      const rightTextWidth = doc.getTextWidth(normalizedBarcode);
      const maxStoreWidth = Math.max((w - 3.5) - storeX - rightTextWidth - 2, 10);
      const storeName = truncateText(doc, effectiveStoreName.toUpperCase(), maxStoreWidth);
      doc.text(storeName, storeX, 3.8);

      // ── 2. CÓDIGO DE BARRAS / ID EN ESQUINA SUPERIOR DERECHA (Margen seguro 3.5mm) ──
      doc.setFontSize(6.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(0, 0, 0);
      doc.text(normalizedBarcode, w - 3.5, 3.8, { align: "right" });

      // ── 3. LÍNEA DIVISORIA FINA ──
      doc.setDrawColor(180, 180, 180);
      doc.setLineWidth(0.2);
      doc.line(3.0, 5.2, w - 3.5, 5.2);

      // ── 4. DESCRIPCIÓN LIMPIA (Variante o Producto, sin prefijos redundantes ni corchetes) ──
      let cleanDesc = (props.description || "").trim();
      if (cleanDesc.startsWith("[") && cleanDesc.endsWith("]")) {
        cleanDesc = cleanDesc.slice(1, -1).trim();
      }
      const upperDesc = cleanDesc.toUpperCase();

      doc.setFontSize(7.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(0, 0, 0);
      const lines = doc.splitTextToSize(upperDesc, w - 6);
      if (lines.length === 1) {
        doc.text(lines[0], w / 2, 8.8, { align: "center" });
      } else {
        doc.text(lines[0], w / 2, 7.8, { align: "center" });
        doc.setFontSize(6.5);
        const remaining = lines.slice(1).join(" ");
        doc.text(truncateText(doc, remaining, w - 6), w / 2, 10.6, { align: "center" });
      }

      // ── 5. DETERMINAR FOOTER (Knijico: Lote/Caja sin precios | Estándar: Ubicación) ──
      let footerText = "";
      if (props.type === 'knijico') {
        const loteParts = [
          props.nombre_lote ? `LOTE: ${props.nombre_lote.toUpperCase()}` : "",
          props.numero_caja ? `CAJA: ${props.numero_caja}` : ""
        ].filter(Boolean);
        footerText = loteParts.join("   |   ");
      } else if (props.location) {
        footerText = `UBICACIÓN: ${props.location.toUpperCase()}`;
      }

      // ── 6. CÓDIGO DE BARRAS CODE128 NÍTIDO Y ALTO ──
      const barcodeH = footerText ? 7.5 : 8.5;
      doc.addImage(barcodeImg, "PNG", 3.5, 12.0, 43.0, barcodeH);

      // ── 7. FOOTER CENTRADO Y SEGURO ──
      if (footerText) {
        doc.setFontSize(5.5);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(60, 60, 60);
        doc.text(footerText, w / 2, 23.5, { align: "center" });
      }
  }

  const dataUri = doc.output('datauristring');
  return dataUri.split(',')[1]; // Return base64 part only
}

/**
 * Genera una etiqueta térmica de Carátula de Caja para Almacén (estándar 50x25 mm)
 * con encabezado minúsculo ("SAIRTECH - ALMACÉN") y texto central MASIVO ("L8 - C1")
 * de 68pt ajustado de borde a borde para máxima visibilidad a distancia en estantería.
 */
export async function generateBoxLabelPDFBase64(lote: string, caja: string): Promise<string> {
  const w = 50;
  const h = 25;
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: [w, h],
  });

  // Limpiar prefijos si el usuario escribió "L8" o "Lote 8" en vez de "8"
  const cleanLote = String(lote || "")
    .trim()
    .replace(/^(lote|l)\s*[-#:]?\s*/i, "")
    .trim() || "1";
  const cleanCaja = String(caja || "")
    .trim()
    .replace(/^(caja|c)\s*[-#:]?\s*/i, "")
    .trim() || "1";

  const mainText = `L${cleanLote.toUpperCase()} - C${cleanCaja.toUpperCase()}`;

  const effectiveStoreName =
    (typeof window !== "undefined" ? localStorage.getItem("label_company_name") : null) ||
    "SAIRTECH";
  const headerText = `${effectiveStoreName.toUpperCase()} - ALMACÉN`;

  // Fondo blanco puro (cero fondos negros para evitar expansión térmica)
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, w, h, "F");

  // 1. Encabezado minúsculo centrado en la parte superior
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(5);
  doc.text(headerText, w / 2, 3.1, { align: "center" });

  // Línea separadora fina justo debajo del encabezado
  const headerLineY = 3.9;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.2);
  doc.line(2.0, headerLineY, w - 2.0, headerLineY);

  // 2. Texto principal MASIVO (68pt) ocupando todo el alto y ancho disponible bajo la línea
  const fontSize = 68;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(fontSize);

  // Calcular escala horizontal PDF (Tz) para que el texto de 68pt roce los bordes laterales (46.6mm de los 50mm)
  const rawWidth = doc.getTextWidth(mainText);
  const targetWidth = w - 3.4; // 46.6mm (1.7mm de margen a cada lado)
  const hScalePct = rawWidth > 0 ? Math.min(100, (targetWidth / rawWidth) * 100) : 100;
  const renderedWidth = rawWidth * (hScalePct / 100);
  const startX = (w - renderedWidth) / 2;

  // Centrado vertical exacto en el espacio vacío debajo de la línea separadora (3.9mm a 25.0mm)
  // Altura de mayúsculas a 68pt ≈ 17.2mm -> baseline en Y = 23.0mm deja ~1.9mm arriba y ~2.0mm abajo
  const baselineY = 23.0;

  (doc as any).internal.write(`${hScalePct.toFixed(2)} Tz`);
  // Doble pasada micro-desplazada para grosor Extra-Black en cabezal térmico
  doc.text(mainText, startX, baselineY);
  doc.text(mainText, startX + 0.18, baselineY);
  (doc as any).internal.write("100 Tz");

  const dataUri = doc.output("datauristring");
  return dataUri.split(",")[1];
}
