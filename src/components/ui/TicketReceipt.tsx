import React, { useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Smartphone,
  MessageCircle,
  Mail,
  User,
  Calendar,
  Hash,
  CreditCard,
  Wrench,
  Lock
} from 'lucide-react';
import { PaperWidth, getPrintSettings } from '@/lib/PrintService';
import { SAIRTECH_LOGO_BASE64 } from '@/lib/LogoBase64';

// Cache en memoria para no recalcular la binarización del logo en cada render
const thermalLogoCache: Record<string, string> = {};

/**
 * Optimiza cualquier logo Base64/URL a monocromo puro (1-bit #000000 sobre #FFFFFF)
 * y recorta márgenes blancos sobrantes para máxima nitidez en cabezales térmicos de 203 DPI.
 */
function binarizeLogoForThermal(logoSrc: string): Promise<string> {
  if (!logoSrc) return Promise.resolve('');
  if (thermalLogoCache[logoSrc]) {
    return Promise.resolve(thermalLogoCache[logoSrc]);
  }

  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return resolve(logoSrc);
    }
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width || 300;
          const h = img.naturalHeight || img.height || 300;
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return resolve(logoSrc);

          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          const imgData = ctx.getImageData(0, 0, w, h);
          const data = imgData.data;

          let minX = w, minY = h, maxX = 0, maxY = 0;
          let hasBlackPixels = false;

          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const i = (y * w + x) * 4;
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              const a = data[i + 3];
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;

              if (a < 50 || lum > 210) {
                data[i] = 255;
                data[i + 1] = 255;
                data[i + 2] = 255;
                data[i + 3] = 255;
              } else {
                data[i] = 0;
                data[i + 1] = 0;
                data[i + 2] = 0;
                data[i + 3] = 255;
                hasBlackPixels = true;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }

          ctx.putImageData(imgData, 0, 0);

          if (hasBlackPixels && maxX >= minX && maxY >= minY) {
            const pad = 6;
            const cropX = Math.max(0, minX - pad);
            const cropY = Math.max(0, minY - pad);
            const cropW = Math.min(w - cropX, (maxX - minX + 1) + pad * 2);
            const cropH = Math.min(h - cropY, (maxY - minY + 1) + pad * 2);

            const croppedCanvas = document.createElement('canvas');
            croppedCanvas.width = cropW;
            croppedCanvas.height = cropH;
            const croppedCtx = croppedCanvas.getContext('2d');
            if (croppedCtx) {
              croppedCtx.fillStyle = '#FFFFFF';
              croppedCtx.fillRect(0, 0, cropW, cropH);
              croppedCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
              const resultUrl = croppedCanvas.toDataURL('image/png');
              thermalLogoCache[logoSrc] = resultUrl;
              return resolve(resultUrl);
            }
          }

          const fallbackUrl = canvas.toDataURL('image/png');
          thermalLogoCache[logoSrc] = fallbackUrl;
          resolve(fallbackUrl);
        } catch {
          resolve(logoSrc);
        }
      };
      img.onerror = () => resolve(logoSrc);
      img.src = logoSrc;
    } catch {
      resolve(logoSrc);
    }
  });
}

// Propiedades de icono térmico 1-bit sin anti-aliasing
const thermalIconProps = (size: number) => ({
  size,
  strokeWidth: 2.75,
  color: '#000000',
  stroke: '#000000',
  fill: 'none',
  shapeRendering: 'crispEdges' as const,
  style: {
    color: '#000000',
    stroke: '#000000',
    fill: 'none',
    shapeRendering: 'crispEdges' as const,
    imageRendering: 'pixelated' as const,
    flexShrink: 0
  }
});

// Custom inline SVG for Facebook & Instagram (100% thermal 1-bit compatible with explicit fill="none" on shapes)
const FacebookIcon = ({ size = 11 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="#000000"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    shapeRendering="crispEdges"
    style={{ color: '#000000', stroke: '#000000', fill: 'none', shapeRendering: 'crispEdges', flexShrink: 0 }}
  >
    <path
      d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"
      fill="none"
      stroke="#000000"
      strokeWidth="2.75"
      shapeRendering="crispEdges"
    />
  </svg>
);

const InstagramIcon = ({ size = 11 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="#000000"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    shapeRendering="crispEdges"
    style={{ color: '#000000', stroke: '#000000', fill: 'none', shapeRendering: 'crispEdges', flexShrink: 0 }}
  >
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" fill="none" stroke="#000000" strokeWidth="2.75" shapeRendering="crispEdges" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" fill="none" stroke="#000000" strokeWidth="2.75" shapeRendering="crispEdges" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" fill="none" stroke="#000000" strokeWidth="2.75" shapeRendering="crispEdges" />
  </svg>
);

const PatternVisualizer = ({ patternStr }: { patternStr: string }) => {
  const cleanStr = (patternStr || 'Ninguna')
    .replace(/PatrÃ³n/gi, 'Patrón')
    .replace(/Patr.n/gi, 'Patrón')
    .trim();

  const isPattern =
    cleanStr.toLowerCase().includes('patr') ||
    (/^[\d\s→>-]+$/.test(cleanStr) && cleanStr.includes('-'));

  if (!isPattern) {
    return <span style={{ fontWeight: 900, color: '#000000' }}>{cleanStr || 'Ninguna'}</span>;
  }

  const match = cleanStr.match(/[1-9]/g);
  const seq = match ? match.map(Number) : [];

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        marginTop: '3px',
        padding: '3px 0'
      }}
    >
      {/* Grid 3x3 puro en HTML/CSS con caracteres '*' y '·' (100% inmune a fallos de SVG en térmicas) */}
      <div
        style={{
          display: 'inline-block',
          border: '1.5px solid #000000',
          borderRadius: '5px',
          padding: '3px 5px',
          background: '#ffffff',
          flexShrink: 0
        }}
      >
        {[0, 1, 2].map((row) => (
          <div
            key={`pat-row-${row}`}
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '4px',
              lineHeight: '1.15'
            }}
          >
            {[1, 2, 3].map((col) => {
              const dotNum = row * 3 + col;
              const isSelected = seq.includes(dotNum);
              return (
                <span
                  key={`pat-cell-${dotNum}`}
                  style={{
                    display: 'inline-block',
                    width: '14px',
                    height: '14px',
                    lineHeight: '14px',
                    textAlign: 'center',
                    fontWeight: 900,
                    fontSize: isSelected ? '13px' : '12px',
                    color: isSelected ? '#ffffff' : '#000000',
                    background: isSelected ? '#000000' : '#ffffff',
                    borderRadius: '3px',
                    fontFamily: 'monospace, system-ui, sans-serif'
                  }}
                >
                  {isSelected ? '*' : '·'}
                </span>
              );
            })}
          </div>
        ))}
      </div>

      {/* Secuencia explícita de números para el técnico */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '1.5px',
          fontSize: '9.5px',
          lineHeight: 1.2,
          flex: 1
        }}
      >
        <span style={{ fontWeight: 900, textTransform: 'uppercase' }}>
          PATRÓN DE DESBLOQUEO
        </span>
        {seq.length > 0 ? (
          <>
            <span
              style={{
                fontWeight: 900,
                fontSize: '10.5px',
                fontVariantNumeric: 'tabular-nums',
                letterSpacing: '0.2px'
              }}
            >
              Secuencia: {seq.join(' - ')}
            </span>
            <span style={{ fontWeight: 700, fontSize: '8.5px' }}>
              Inicio: [{seq[0]}] → Fin: [{seq[seq.length - 1]}] (Guía 1-9)
            </span>
          </>
        ) : (
          <span style={{ fontWeight: 800 }}>Sin secuencia registrada</span>
        )}
      </div>
    </div>
  );
};

export interface TicketItem {
  cantidad: number;
  descripcion: string;
  precio_unitario: number;
  subtotal: number;
  serial?: string;
  garantiaInfo?: string;
  es_insumo?: boolean;
}

export interface TicketReceiptProps {
  type?: 'pos' | 'taller' | 'entrega_taller' | 'abono' | 'estado_cuenta' | 'reporte_caja' | 'pagare';
  paperWidth?: PaperWidth;

  // Store info
  storeName: string;
  logoBase64?: string | null;
  propietario?: string;
  rtn?: string;
  direccion?: string;
  telefono?: string;
  telefono_secundario?: string;
  facebook?: string;
  instagram?: string;
  correo_electronico?: string;

  // Sale / Order info
  ticketTitle: string; // FACTURA, RECIBO, PAGARÉ, ORDEN DE SERVICIO, COMPROBANTE DE ENTREGA
  fecha: string;
  cajero: string;
  autorizador?: string;
  cliente?: string;
  clienteApellido?: string;
  metodoPago?: string; // POS & Entrega Taller
  pagosMixtos?: {
    efectivo?: number;
    tarjeta?: number;
    transferencia?: number;
    cambio?: number;
  };
  numeroOrden?: string | number; // For Taller / Entrega Taller (ORDEN #)
  numeroVenta?: string | number; // Optional POS Invoice # when delivering an order

  // Reporte Caja Info
  reporteText?: string;

  // Taller / Entrega Taller Info
  equipo?: string;
  imeiSerie?: string;
  imei_serie?: string;
  seguridad?: string;
  sintomas?: string;
  observaciones?: string;
  estadoIngreso?: string;
  trabajoRealizado?: string;
  repuestosUtilizados?: Array<{ cantidad?: number; descripcion: string; serial?: string } | string>;
  garantiaReparacion?: string;
  abonoPrevio?: number;
  presupuestoEstimado?: number;
  costo?: number;

  // Items (POS)
  items?: TicketItem[];

  // Totals (POS)
  subtotal?: number;
  isv?: number;
  total?: number;
  montoRecibido?: number;
  cambio?: number;

  // Custom Texts
  politicasGarantia?: string;
  mensajeFinal?: string;

  // Abonos / Estado de Cuenta
  saldoAnterior?: number;
  montoAbonado?: number;
  saldoPendiente?: number;
  abonoNota?: string;
  abonosList?: { fecha: string; monto: number; usuario: string; nota?: string }[];
}

export default function TicketReceipt({
  type = 'pos',
  paperWidth,
  storeName,
  logoBase64,
  propietario,
  rtn,
  direccion,
  telefono,
  telefono_secundario,
  facebook,
  instagram,
  correo_electronico,
  ticketTitle,
  fecha,
  cajero,
  autorizador,
  cliente,
  clienteApellido,
  metodoPago,
  pagosMixtos,
  numeroOrden,
  numeroVenta,
  equipo,
  imeiSerie,
  imei_serie,
  seguridad,
  sintomas,
  observaciones,
  estadoIngreso,
  trabajoRealizado,
  repuestosUtilizados,
  garantiaReparacion,
  abonoPrevio = 0,
  presupuestoEstimado,
  costo,
  items = [],
  subtotal = 0,
  isv = 0,
  total = 0,
  montoRecibido,
  cambio,
  politicasGarantia,
  mensajeFinal,
  saldoAnterior = 0,
  montoAbonado = 0,
  saldoPendiente = 0,
  abonoNota,
  abonosList = [],
  reporteText
}: TicketReceiptProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const formatCurrency = (val: number) => {
    return Number(val || 0).toLocaleString('es-HN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  };

  // Nombre y apellido del cliente limpios (sin valores 'null' o duplicados)
  const fullClientName = (() => {
    const base = (cliente || '').replace(/\bnull\b|\bundefined\b/gi, '').trim();
    const last = (clienteApellido || '').replace(/\bnull\b|\bundefined\b/gi, '').trim();
    if (!base && !last) return 'CONSUMIDOR FINAL';
    if (last && !base.toUpperCase().includes(last.toUpperCase())) {
      return `${base} ${last}`.replace(/\s+/g, ' ').trim();
    }
    return base.replace(/\s+/g, ' ').trim();
  })();

  // IMEI / Número de Serie del equipo
  const effectiveImei = (imeiSerie || imei_serie || '').replace(/\bnull\b|\bundefined\b/gi, '').trim();

  // Estado de ingreso / observaciones físicas (limpiando firmas automáticas internas si existen)
  const effectiveObservaciones = (() => {
    const raw = (observaciones ?? estadoIngreso ?? trabajoRealizado ?? '').trim();
    if (!raw) return 'SIN OBSERVACIONES FÍSICAS REGISTRADAS AL INGRESO';
    const cleaned = raw.replace(/\[Modificado por:[\s\S]*?\]/gi, '').trim();
    return cleaned || 'SIN OBSERVACIONES FÍSICAS REGISTRADAS AL INGRESO';
  })();

  // Presupuesto estimado de la orden de taller (extraído de presupuestoEstimado, costo o total)
  const effectivePresupuesto = Number(presupuestoEstimado ?? costo ?? total ?? 0);

  // Diagnóstico / Trabajo realizado limpio para el Comprobante de Entrega
  const effectiveTrabajoRealizado = (() => {
    const raw = (trabajoRealizado ?? observaciones ?? '').trim();
    if (!raw) return 'REPARACIÓN Y VERIFICACIÓN DE FUNCIONAMIENTO COMPLETADA EN TALLER';
    const cleaned = raw.replace(/\[Modificado por:[\s\S]*?\]/gi, '').trim();
    return cleaned || 'REPARACIÓN Y VERIFICACIÓN DE FUNCIONAMIENTO COMPLETADA EN TALLER';
  })();

  // Repuestos / Insumos utilizados para el Comprobante de Entrega
  const effectiveRepuestos = (() => {
    if (repuestosUtilizados && repuestosUtilizados.length > 0) {
      return repuestosUtilizados.map((r) =>
        typeof r === 'string'
          ? { cantidad: 1, descripcion: r }
          : { cantidad: r.cantidad || 1, descripcion: r.descripcion, serial: r.serial }
      );
    }
    return items
      .filter(
        (it) =>
          Boolean(it.es_insumo) &&
          !it.descripcion.toUpperCase().startsWith('ORDEN REP.')
      )
      .map((it) => ({
        cantidad: it.cantidad || 1,
        descripcion: it.descripcion
          .replace(/^\[INSUMO TALLER\]/i, '')
          .replace(/^\[INSUMO\]/i, '')
          .trim(),
        serial: it.serial
      }));
  })();

  // Artículos adicionales de tienda facturados junto con la entrega (si los hubiera)
  const additionalPosItemsForEntrega = items.filter(
    (it) =>
      !it.es_insumo &&
      !it.descripcion.toUpperCase().includes('[TALLER]') &&
      !it.descripcion.toUpperCase().startsWith('ORDEN REP.')
  );

  // Totales financieros para el Comprobante de Entrega
  const effectiveTotalEntrega = Number(total || costo || presupuestoEstimado || 0);
  const effectiveSubtotalEntrega = Number(subtotal || effectiveTotalEntrega);

  // Determine paper width: prop takes precedence, otherwise localStorage setting, fallback to '80mm'
  const effectiveWidth =
    paperWidth || (typeof window !== 'undefined' ? getPrintSettings().paperWidth : '80mm') || '80mm';
  const is80 = effectiveWidth !== '58mm';

  // Logo binarizado para cabezal térmico
  const rawLogoSrc = logoBase64 || SAIRTECH_LOGO_BASE64;
  const [optimizedLogo, setOptimizedLogo] = useState<string>(
    () => thermalLogoCache[rawLogoSrc] || rawLogoSrc
  );

  useEffect(() => {
    let active = true;
    if (rawLogoSrc) {
      binarizeLogoForThermal(rawLogoSrc).then((res) => {
        if (active && res) setOptimizedLogo(res);
      });
    }
    return () => {
      active = false;
    };
  }, [rawLogoSrc]);

  // Asegurar que todos los nodos internos de los SVG de lucide-react tengan atributos directos
  // fill="none", stroke="#000000", stroke-width="2.75" y shape-rendering="crispEdges"
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const svgs = root.querySelectorAll('svg:not(.pattern-svg)');
    svgs.forEach((svg) => {
      const isInverted = !!svg.closest('.tk-banner-inverted');
      const strokeColor = isInverted ? '#ffffff' : '#000000';
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', strokeColor);
      svg.setAttribute('stroke-width', '2.75');
      svg.setAttribute('shape-rendering', 'crispEdges');
      const shapes = svg.querySelectorAll('path, rect, circle, ellipse, line, polyline, polygon');
      shapes.forEach((shape) => {
        shape.setAttribute('fill', 'none');
        shape.setAttribute('stroke', strokeColor);
        shape.setAttribute('stroke-width', '2.75');
        shape.setAttribute('shape-rendering', 'crispEdges');
      });
    });
  });

  // Helper para renderizar el reporte de caja con estructura de tabla financiera limpia
  const renderReporteCajaRows = (rawText: string) => {
    const lines = rawText.split('\n');
    return lines.map((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed) {
        return (
          <div
            key={`sep-${idx}`}
            style={{ borderTop: '1px dashed #000000', margin: '5px 0' }}
          />
        );
      }

      // Match *Label:* Value
      const kvMatch = trimmed.match(/^\*([^*]+?):\*\s*(.+)$/);
      if (kvMatch) {
        const label = kvMatch[1].trim();
        const value = kvMatch[2].trim();
        const isTotalRow =
          label.toUpperCase().includes('TOTAL') ||
          label.toUpperCase().includes('EFECTIVO REPORTADO');
        const isEstadoRow = label.toUpperCase() === 'ESTADO';

        if (isEstadoRow && (value.includes('CUADRADA') || value.includes('SOBRANTE') || value.includes('FALTANTE'))) {
          return (
            <div
              key={`row-${idx}`}
              style={{
                background: '#000000',
                color: '#ffffff',
                padding: '4px 6px',
                borderRadius: '4px',
                marginTop: '4px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontWeight: 900,
                fontSize: is80 ? '10.5px' : '9px'
              }}
            >
              <span>{label.toUpperCase()}:</span>
              <span style={{ textAlign: 'right' }}>{value}</span>
            </div>
          );
        }

        return (
          <div
            key={`row-${idx}`}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              gap: '6px',
              padding: isTotalRow ? '3px 0' : '1.5px 0',
              borderTop: isTotalRow ? '1.5px solid #000000' : 'none',
              marginTop: isTotalRow ? '2px' : '0',
              fontSize: isTotalRow ? (is80 ? '11.5px' : '10px') : is80 ? '10.5px' : '9px'
            }}
          >
            <span style={{ fontWeight: isTotalRow ? 900 : 700 }}>{label}:</span>
            <span
              style={{
                fontWeight: isTotalRow ? 900 : 800,
                textAlign: 'right',
                fontVariantNumeric: 'tabular-nums'
              }}
            >
              {value}
            </span>
          </div>
        );
      }

      // Match full bold header line *HEADER*
      const headerMatch = trimmed.match(/^\*([^*]+)\*$/);
      if (headerMatch) {
        return (
          <div
            key={`hdr-${idx}`}
            style={{
              fontWeight: 900,
              fontSize: is80 ? '11.5px' : '10px',
              textAlign: 'center',
              textTransform: 'uppercase',
              padding: '2px 0 4px 0',
              borderBottom: '1.5px solid #000000',
              marginBottom: '4px'
            }}
          >
            {headerMatch[1]}
          </div>
        );
      }

      return (
        <div
          key={`txt-${idx}`}
          style={{
            fontSize: is80 ? '10.5px' : '9px',
            fontWeight: 600,
            padding: '1px 0'
          }}
          dangerouslySetInnerHTML={{
            __html: trimmed.replace(/\*(.*?)\*/g, '<strong>$1</strong>')
          }}
        />
      );
    });
  };

  return (
    <div ref={containerRef} className="print-ticket ticket-container">
      {/* CSS For High-Contrast 1-Bit Thermal Printing (Zero Anti-aliasing / Zero Dithering) */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
        .ticket-container {
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
          color: #000000 !important;
          width: 100% !important;
          max-width: 100% !important;
          margin: 0 !important;
          background: #ffffff !important;
          padding: 0 4mm !important;
          font-size: ${is80 ? '11px' : '9.5px'} !important;
          line-height: 1.25 !important;
          box-sizing: border-box !important;
          word-break: break-word !important;
          zoom: 1 !important;
          transform: none !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          -webkit-font-smoothing: none !important;
          -moz-osx-font-smoothing: grayscale !important;
          font-smooth: never !important;
          text-rendering: optimizeSpeed !important;
        }

        .ticket-container *,
        .ticket-container *::before,
        .ticket-container *::after {
          box-sizing: border-box !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          -webkit-font-smoothing: none !important;
          font-smooth: never !important;
        }

        .ticket-container img {
          image-rendering: pixelated !important;
          image-rendering: crisp-edges !important;
        }

        .ticket-container svg {
          shape-rendering: crispEdges !important;
          image-rendering: pixelated !important;
        }

        .ticket-container svg:not(.pattern-svg),
        .ticket-container svg:not(.pattern-svg) path,
        .ticket-container svg:not(.pattern-svg) rect,
        .ticket-container svg:not(.pattern-svg) circle,
        .ticket-container svg:not(.pattern-svg) ellipse,
        .ticket-container svg:not(.pattern-svg) line,
        .ticket-container svg:not(.pattern-svg) polyline,
        .ticket-container svg:not(.pattern-svg) polygon {
          fill: none !important;
          stroke: #000000 !important;
          stroke-width: 2.75px !important;
          shape-rendering: crispEdges !important;
        }

        .tk-center { text-align: center; }
        .tk-bold { font-weight: 700; }
        .tk-extrabold { font-weight: 800; }
        .tk-black { font-weight: 900; }
        .tk-tabular { font-variant-numeric: tabular-nums; }

        .tk-card {
          border: 1.5px solid #000000;
          border-radius: 6px;
          padding: ${is80 ? '6px 7px' : '4px 5px'};
          margin: 5px 0;
          background: #ffffff;
        }

        .tk-card-dashed {
          border: 1.5px dashed #000000;
          border-radius: 6px;
          padding: ${is80 ? '5px 7px' : '4px 5px'};
          margin: 5px 0;
          background: #ffffff;
        }

        .tk-banner-inverted {
          background: #000000 !important;
          color: #ffffff !important;
          border-radius: 5px;
          padding: ${is80 ? '4.5px 8px' : '3.5px 5px'};
          margin: 5px 0;
          text-align: center;
          font-weight: 900;
          font-size: ${is80 ? '12.5px' : '10.5px'};
          letter-spacing: 0.8px;
          text-transform: uppercase;
          line-height: 1.15;
        }

        .tk-kv-row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 6px;
          padding: 1.5px 0;
          font-size: ${is80 ? '10.5px' : '9px'};
          line-height: 1.25;
        }

        .tk-kv-row + .tk-kv-row-bordered {
          border-top: 1px dotted #000000;
          margin-top: 2px;
          padding-top: 3px;
        }

        .tk-kv-label {
          font-weight: 700;
          color: #000000;
          flex-shrink: 0;
        }

        .tk-kv-value {
          font-weight: 800;
          color: #000000;
          text-align: right;
          flex: 1;
        }

        .tk-total-hero {
          background: #000000 !important;
          color: #ffffff !important;
          border-radius: 6px;
          padding: ${is80 ? '6px 8px' : '5px 6px'};
          margin: 4px 0;
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-weight: 900;
          font-size: ${is80 ? '13.5px' : '11px'};
          letter-spacing: 0.3px;
          font-variant-numeric: tabular-nums;
        }

        @media print {
          @page {
            size: ${is80 ? '80mm' : '58mm'} auto;
            margin: 0;
          }
          html,
          body {
            width: ${is80 ? '72mm' : '48mm'} !important;
            max-width: ${is80 ? '72mm' : '48mm'} !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #000000 !important;
            zoom: 1 !important;
            transform: none !important;
            box-sizing: border-box !important;
            -webkit-font-smoothing: none !important;
          }
          .no-print {
            display: none !important;
          }
          .print-ticket,
          .ticket-container,
          #print-root,
          #print-receipt,
          #print-orden-taller,
          #print-orden-historial,
          #print-reporte-caja,
          #print-recibo-prestamo {
            display: block !important;
            position: static !important;
            width: ${is80 ? '72mm' : '48mm'} !important;
            max-width: ${is80 ? '72mm' : '48mm'} !important;
            margin: 0 !important;
            padding: 0 !important;
            box-sizing: border-box !important;
            font-size: ${is80 ? '11px' : '9.5px'} !important;
            zoom: 1 !important;
            transform: none !important;
            -webkit-font-smoothing: none !important;
          }
        }
      `
        }}
      />

      {/* ================= CABECERA CORPORATIVA & BRANDING ================= */}
      <div className="tk-center" style={{ marginBottom: '5px' }}>
        {optimizedLogo && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              marginBottom: '4px'
            }}
          >
            <img
              src={optimizedLogo}
              alt={storeName || 'SAIRTECH'}
              height={is80 ? 40 : 30}
              style={{
                height: is80 ? '40px' : '30px',
                maxHeight: is80 ? '42px' : '32px',
                maxWidth: is80 ? '150px' : '110px',
                width: 'auto',
                objectFit: 'contain',
                display: 'block',
                imageRendering: 'pixelated',
                filter: 'grayscale(100%) contrast(200%)'
              }}
            />
          </div>
        )}

        <div
          className="tk-black"
          style={{
            fontSize: is80 ? '17px' : '14px',
            lineHeight: '1.12',
            letterSpacing: '0.4px',
            textTransform: 'uppercase',
            marginBottom: '2px'
          }}
        >
          {(storeName || 'SAIRTECH').toUpperCase()}
        </div>

        {(propietario || rtn) && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '1px',
              marginTop: '2px'
            }}
          >
            {propietario && (
              <div
                style={{
                  fontSize: is80 ? '10px' : '8.5px',
                  fontWeight: 800,
                  textTransform: 'uppercase'
                }}
              >
                PROP: {propietario.toUpperCase()}
              </div>
            )}
            {rtn && (
              <div
                className="tk-tabular"
                style={{
                  display: 'inline-block',
                  border: '1px solid #000000',
                  borderRadius: '4px',
                  padding: '0.5px 6px',
                  fontSize: is80 ? '9.5px' : '8.5px',
                  fontWeight: 800,
                  marginTop: '1px'
                }}
              >
                RTN: {rtn}
              </div>
            )}
          </div>
        )}

        {/* Bloque de Dirección y Contactos */}
        {(direccion || telefono || telefono_secundario || facebook || instagram || correo_electronico) && (
          <div
            style={{
              marginTop: '5px',
              paddingTop: '4px',
              borderTop: '1px dotted #000000',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '2.5px',
              fontSize: is80 ? '9.5px' : '8.5px'
            }}
          >
            {direccion && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'center',
                  gap: '4px',
                  width: '100%',
                  lineHeight: '1.2',
                  fontWeight: 700,
                  textAlign: 'center'
                }}
              >
                <MapPin {...thermalIconProps(is80 ? 12 : 10)} style={{ ...thermalIconProps(is80 ? 12 : 10).style, marginTop: '1px' }} />
                <span>{direccion.toUpperCase()}</span>
              </div>
            )}

            {(telefono || telefono_secundario) && (
              <div
                className="tk-tabular"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 800
                }}
              >
                {telefono && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                    <Smartphone {...thermalIconProps(is80 ? 12 : 10)} />
                    <span>{telefono}</span>
                  </div>
                )}
                {telefono_secundario && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                    <MessageCircle {...thermalIconProps(is80 ? 12 : 10)} />
                    <span>{telefono_secundario}</span>
                  </div>
                )}
              </div>
            )}

            {(facebook || instagram || correo_electronico) && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '6px',
                  fontWeight: 700,
                  fontSize: is80 ? '9px' : '8px'
                }}
              >
                {facebook && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                    <FacebookIcon size={is80 ? 11 : 10} />
                    <span>{facebook.toLowerCase()}</span>
                  </div>
                )}
                {instagram && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                    <InstagramIcon size={is80 ? 11 : 10} />
                    <span>@{instagram.replace('@', '').toLowerCase()}</span>
                  </div>
                )}
                {correo_electronico && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                    <Mail {...thermalIconProps(is80 ? 11 : 10)} />
                    <span>{correo_electronico.toLowerCase()}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ================= CINTILLO INVERTIDO DE DOCUMENTO ================= */}
      <div className="tk-banner-inverted">
        {(type === 'entrega_taller'
          ? ticketTitle || 'COMPROBANTE DE ENTREGA'
          : ticketTitle || 'COMPROBANTE'
        ).toUpperCase()}
      </div>

      {/* ================= METADATOS: POS / PAGARÉ / ABONO / ESTADO CUENTA ================= */}
      {['pos', 'pagare', 'abono', 'estado_cuenta'].includes(type) && (
        <div className="tk-card">
          {numeroOrden && (
            <div
              className="tk-kv-row tk-tabular"
              style={{
                borderBottom: '1px dashed #000000',
                paddingBottom: '3px',
                marginBottom: '3px',
                fontSize: is80 ? '11.5px' : '10px'
              }}
            >
              <span className="tk-black" style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                <Hash {...thermalIconProps(is80 ? 12 : 10)} />
                {type === 'estado_cuenta' || type === 'abono' || type === 'pagare'
                  ? 'NO. CUENTA:'
                  : 'FACTURA:'}
              </span>
              <span className="tk-black">{numeroOrden}</span>
            </div>
          )}

          <div className="tk-kv-row">
            <span className="tk-kv-label" style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
              <User {...thermalIconProps(is80 ? 11.5 : 10)} />
              Cliente:
            </span>
            <span className="tk-kv-value" style={{ textTransform: 'uppercase' }}>
              {(cliente || 'CONSUMIDOR FINAL').toUpperCase()}
            </span>
          </div>

          <div className="tk-kv-row">
            <span className="tk-kv-label">Atendido por:</span>
            <span className="tk-kv-value" style={{ textTransform: 'uppercase' }}>
              {(cajero || 'CAJERO').toUpperCase()}
            </span>
          </div>

          <div className="tk-kv-row tk-tabular">
            <span className="tk-kv-label" style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
              <Calendar {...thermalIconProps(is80 ? 11 : 9.5)} />
              Fecha:
            </span>
            <span className="tk-kv-value">{fecha}</span>
          </div>

          {metodoPago && (
            <div
              className="tk-kv-row tk-kv-row-bordered"
              style={{ marginTop: '3px', paddingTop: '3px', borderTop: '1px dotted #000000' }}
            >
              <span className="tk-kv-label" style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                <CreditCard {...thermalIconProps(is80 ? 11.5 : 10)} />
                Método de Pago:
              </span>
              <span
                className="tk-black"
                style={{
                  border: '1px solid #000000',
                  borderRadius: '3px',
                  padding: '0.5px 5px',
                  fontSize: is80 ? '9.5px' : '8.5px',
                  textTransform: 'uppercase'
                }}
              >
                {metodoPago.toUpperCase()}
              </span>
            </div>
          )}

          {metodoPago === 'Mixto' && pagosMixtos && (
            <div
              className="tk-tabular"
              style={{
                marginTop: '4px',
                padding: '4px 6px',
                border: '1px dashed #000000',
                borderRadius: '4px',
                fontSize: is80 ? '9.5px' : '8.5px'
              }}
            >
              <div style={{ fontWeight: 900, marginBottom: '2px', textTransform: 'uppercase' }}>
                Desglose de Pago Mixto:
              </div>
              {Number(pagosMixtos.efectivo) > 0 && (
                <div className="tk-kv-row" style={{ fontSize: is80 ? '9.5px' : '8.5px' }}>
                  <span style={{ fontWeight: 700 }}>• Efectivo:</span>
                  <span style={{ fontWeight: 800 }}>L {formatCurrency(Number(pagosMixtos.efectivo))}</span>
                </div>
              )}
              {Number(pagosMixtos.tarjeta) > 0 && (
                <div className="tk-kv-row" style={{ fontSize: is80 ? '9.5px' : '8.5px' }}>
                  <span style={{ fontWeight: 700 }}>• Tarjeta:</span>
                  <span style={{ fontWeight: 800 }}>L {formatCurrency(Number(pagosMixtos.tarjeta))}</span>
                </div>
              )}
              {Number(pagosMixtos.transferencia) > 0 && (
                <div className="tk-kv-row" style={{ fontSize: is80 ? '9.5px' : '8.5px' }}>
                  <span style={{ fontWeight: 700 }}>• Transferencia:</span>
                  <span style={{ fontWeight: 800 }}>
                    L {formatCurrency(Number(pagosMixtos.transferencia))}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= METADATOS: TALLER ================= */}
      {type === 'taller' && (
        <div className="tk-card">
          <div
            className="tk-tabular"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1.5px solid #000000',
              paddingBottom: '4px',
              marginBottom: '4px'
            }}
          >
            <span className="tk-black" style={{ fontSize: is80 ? '11px' : '9.5px' }}>
              TICKET / ORDEN:
            </span>
            <span
              className="tk-black"
              style={{
                background: '#000000',
                color: '#ffffff',
                padding: '1.5px 7px',
                borderRadius: '4px',
                fontSize: is80 ? '12px' : '10.5px'
              }}
            >
              #{numeroOrden}
            </span>
          </div>

          <div className="tk-kv-row tk-tabular">
            <span className="tk-kv-label">FECHA:</span>
            <span className="tk-kv-value">{fecha}</span>
          </div>

          <div className="tk-kv-row">
            <span className="tk-kv-label">CLIENTE:</span>
            <span className="tk-black" style={{ textAlign: 'right', flex: 1, textTransform: 'uppercase' }}>
              {fullClientName.toUpperCase()}
            </span>
          </div>

          <div
            style={{
              borderTop: '1px dotted #000000',
              borderBottom: '1px dotted #000000',
              padding: '3px 0',
              margin: '2px 0'
            }}
          >
            <div className="tk-kv-row">
              <span className="tk-kv-label" style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                <Wrench {...thermalIconProps(is80 ? 11.5 : 10)} />
                EQUIPO:
              </span>
              <span className="tk-black" style={{ textAlign: 'right', textTransform: 'uppercase' }}>
                {(equipo || '').toUpperCase()}
              </span>
            </div>
            <div className="tk-kv-row tk-tabular" style={{ paddingTop: '1px' }}>
              <span
                className="tk-kv-label"
                style={{
                  paddingLeft: is80 ? '14px' : '12px',
                  fontSize: is80 ? '9.5px' : '8.5px'
                }}
              >
                IMEI / SERIE:
              </span>
              <span
                className="tk-extrabold"
                style={{
                  textAlign: 'right',
                  fontSize: is80 ? '10px' : '8.5px',
                  textTransform: 'uppercase'
                }}
              >
                {(effectiveImei || 'N/A').toUpperCase()}
              </span>
            </div>
          </div>

          <div style={{ padding: '3px 0', borderBottom: '1px dotted #000000', marginBottom: '2px' }}>
            <div
              className="tk-kv-label"
              style={{ display: 'flex', alignItems: 'center', gap: '3px', marginBottom: '2px' }}
            >
              <Lock {...thermalIconProps(is80 ? 11.5 : 10)} />
              SEGURIDAD / ACCESO:
            </div>
            <PatternVisualizer patternStr={seguridad || 'Ninguna'} />
          </div>

          <div className="tk-kv-row">
            <span className="tk-kv-label">ATENDIDO POR:</span>
            <span className="tk-kv-value" style={{ textTransform: 'uppercase' }}>
              {(cajero || 'CAJERO').toUpperCase()}
            </span>
          </div>

          {autorizador && (
            <div className="tk-kv-row">
              <span className="tk-kv-label">AUTORIZÓ:</span>
              <span className="tk-kv-value" style={{ textTransform: 'uppercase' }}>
                {autorizador.toUpperCase()}
              </span>
            </div>
          )}
        </div>
      )}

      {/* ================= CONTENIDO: POS ================= */}
      {type === 'pos' && (
        <>
          {/* Tabla de Artículos con Números Tabulares */}
          <div style={{ margin: '6px 0' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                fontWeight: 900,
                fontSize: is80 ? '10px' : '8.5px',
                letterSpacing: '0.4px',
                borderTop: '2px solid #000000',
                borderBottom: '1.5px solid #000000',
                padding: '3.5px 0',
                textTransform: 'uppercase'
              }}
            >
              <span style={{ width: '13%', textAlign: 'left' }}>CANT</span>
              <span style={{ flex: 1, textAlign: 'left', paddingRight: '4px' }}>DESCRIPCIÓN</span>
              <span style={{ width: '30%', textAlign: 'right' }}>TOTAL</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {items.map((item, index) => (
                <div
                  key={index}
                  className="tk-tabular"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    fontSize: is80 ? '10.5px' : '9px',
                    lineHeight: '1.22',
                    padding: '4px 0',
                    borderBottom:
                      index < items.length - 1 ? '1px dotted #000000' : '1.5px solid #000000'
                  }}
                >
                  <span
                    style={{
                      width: '13%',
                      fontWeight: 900,
                      textAlign: 'left',
                      paddingRight: '2px'
                    }}
                  >
                    {item.cantidad}x
                  </span>

                  <div
                    style={{
                      flex: 1,
                      textAlign: 'left',
                      paddingRight: '4px',
                      wordBreak: 'break-word'
                    }}
                  >
                    <div style={{ fontWeight: 800, textTransform: 'uppercase' }}>
                      {item.descripcion}
                    </div>

                    {item.precio_unitario > 0 && item.cantidad > 1 && !item.es_insumo && (
                      <div style={{ fontSize: is80 ? '9px' : '8px', fontWeight: 700 }}>
                        P. Unit: L {formatCurrency(item.precio_unitario)}
                      </div>
                    )}

                    {item.serial && (
                      <div
                        style={{
                          fontSize: is80 ? '9px' : '8px',
                          fontWeight: 800,
                          marginTop: '1.5px',
                          paddingLeft: '4px',
                          borderLeft: '2px solid #000000'
                        }}
                      >
                        SN/IMEI: {item.serial.toUpperCase()}
                      </div>
                    )}

                    {item.garantiaInfo && (
                      <div
                        style={{
                          fontSize: is80 ? '9px' : '8px',
                          fontWeight: 800,
                          marginTop: '1.5px',
                          paddingLeft: '4px',
                          borderLeft: '2px solid #000000'
                        }}
                      >
                        GARANTÍA: {item.garantiaInfo}
                      </div>
                    )}
                  </div>

                  <span
                    style={{
                      width: '30%',
                      textAlign: 'right',
                      whiteSpace: 'nowrap',
                      fontWeight: 900
                    }}
                  >
                    {item.es_insumo ? 'INC' : `L ${formatCurrency(item.subtotal)}`}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Bloque Financiero & TOTAL A PAGAR Masivo */}
          <div className="tk-tabular" style={{ margin: '5px 0' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontWeight: 700,
                fontSize: is80 ? '10.5px' : '9px',
                padding: '1.5px 2px'
              }}
            >
              <span>SUBTOTAL:</span>
              <span style={{ fontWeight: 800 }}>L {formatCurrency(subtotal)}</span>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontWeight: 700,
                fontSize: is80 ? '10.5px' : '9px',
                padding: '1.5px 2px'
              }}
            >
              <span>I.S.V (15%):</span>
              <span style={{ fontWeight: 800 }}>L {formatCurrency(isv)}</span>
            </div>

            {/* Caja de TOTAL A PAGAR Invertida de Alto Impacto */}
            <div className="tk-total-hero">
              <span>TOTAL A PAGAR</span>
              <span>L {formatCurrency(total)}</span>
            </div>

            {montoRecibido !== undefined && montoRecibido > 0 && (
              <div
                style={{
                  border: '1.5px solid #000000',
                  borderRadius: '5px',
                  padding: '4px 6px',
                  marginTop: '4px'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontWeight: 700,
                    fontSize: is80 ? '10px' : '8.5px'
                  }}
                >
                  <span>
                    {metodoPago === 'Mixto' ? 'TOTAL INGRESADO:' : 'EFECTIVO RECIBIDO:'}
                  </span>
                  <span style={{ fontWeight: 800 }}>L {formatCurrency(montoRecibido)}</span>
                </div>

                {cambio !== undefined && cambio > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontWeight: 900,
                      fontSize: is80 ? '11.5px' : '10px',
                      borderTop: '1px dotted #000000',
                      marginTop: '2px',
                      paddingTop: '2px'
                    }}
                  >
                    <span>{metodoPago === 'Mixto' ? 'CAMBIO (EFECTIVO):' : 'SU CAMBIO:'}</span>
                    <span>L {formatCurrency(cambio || 0)}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {politicasGarantia && (
            <div
              className="tk-card-dashed"
              style={{
                fontSize: is80 ? '9.5px' : '8.5px',
                textAlign: 'justify',
                lineHeight: 1.2,
                fontWeight: 600
              }}
            >
              <div
                className="tk-center tk-black"
                style={{
                  fontSize: is80 ? '9.5px' : '8.5px',
                  marginBottom: '2px',
                  textTransform: 'uppercase'
                }}
              >
                Condiciones de Garantía
              </div>
              {politicasGarantia}
            </div>
          )}

          {mensajeFinal && (
            <div
              className="tk-center"
              style={{
                fontSize: is80 ? '11px' : '9.5px',
                wordBreak: 'break-word',
                fontWeight: 800,
                marginTop: '6px'
              }}
            >
              {mensajeFinal}
            </div>
          )}
        </>
      )}

      {/* ================= CONTENIDO: TALLER ================= */}
      {type === 'taller' && (
        <>
          {/* Síntomas / Falla Reportada */}
          <div
            style={{
              border: '1.5px solid #000000',
              borderRadius: '6px',
              overflow: 'hidden',
              margin: '6px 0 4px 0'
            }}
          >
            <div
              style={{
                background: '#000000',
                color: '#ffffff',
                padding: '3px 7px',
                fontWeight: 900,
                fontSize: is80 ? '10px' : '8.5px',
                letterSpacing: '0.5px',
                textTransform: 'uppercase'
              }}
            >
              SÍNTOMAS / FALLA REPORTADA
            </div>
            <div
              style={{
                padding: '5px 7px',
                minHeight: '30px',
                fontWeight: 800,
                fontSize: is80 ? '10.5px' : '9px',
                wordBreak: 'break-word',
                lineHeight: '1.25'
              }}
            >
              {(sintomas || 'NO SE ESPECIFICÓ FALLA').toUpperCase()}
            </div>
          </div>

          {/* Estado de Ingreso (Observaciones Físicas) */}
          <div
            style={{
              border: '1.5px solid #000000',
              borderRadius: '6px',
              overflow: 'hidden',
              margin: '4px 0 6px 0'
            }}
          >
            <div
              style={{
                borderBottom: '1.5px solid #000000',
                padding: '2.5px 7px',
                fontWeight: 900,
                fontSize: is80 ? '9.5px' : '8px',
                letterSpacing: '0.4px',
                textTransform: 'uppercase',
                background: '#ffffff',
                color: '#000000'
              }}
            >
              ESTADO DE INGRESO / OBSERVACIONES
            </div>
            <div
              style={{
                padding: '5px 7px',
                minHeight: '26px',
                fontWeight: 700,
                fontSize: is80 ? '10px' : '8.5px',
                wordBreak: 'break-word',
                lineHeight: '1.22'
              }}
            >
              {effectiveObservaciones.toUpperCase()}
            </div>
          </div>

          {/* Bloque Destacado de PRESUPUESTO ESTIMADO */}
          <div className="tk-total-hero" style={{ margin: '6px 0' }}>
            <span>PRESUPUESTO ESTIMADO:</span>
            <span>L. {formatCurrency(effectivePresupuesto)}</span>
          </div>

          {/* Escudo Legal / Cláusulas de Servicio */}
          <div
            className="tk-card-dashed"
            style={{
              fontSize: is80 ? '9px' : '8px',
              textAlign: 'justify',
              lineHeight: 1.22,
              fontWeight: 600
            }}
          >
            <div
              className="tk-center tk-black"
              style={{
                fontSize: is80 ? '10px' : '8.5px',
                marginBottom: '3px',
                borderBottom: '1px dotted #000000',
                paddingBottom: '2px',
                textTransform: 'uppercase'
              }}
            >
              CLÁUSULAS Y CONDICIONES DE SERVICIO
            </div>
            {politicasGarantia && (
              <div style={{ marginBottom: '3px' }}>{politicasGarantia}</div>
            )}
            <div style={{ fontWeight: 700 }}>
              La empresa no se hace responsable por pérdida de datos o equipos abandonados por más
              de 30 días. Todo equipo mojado corre riesgo de apagarse. Es obligatorio presentar este
              comprobante para el retiro del equipo.
            </div>
            <div
              className="tk-center tk-bold"
              style={{
                marginTop: '3px',
                fontSize: is80 ? '8.5px' : '7.5px',
                fontStyle: 'italic'
              }}
            >
              * Al firmar y dejar su equipo, el cliente acepta estas condiciones.
            </div>
          </div>

          {/* Dos Líneas de Firma (Firma de Autorización / Firma de Entrega) antes del agradecimiento */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              gap: is80 ? '12px' : '8px',
              marginTop: '28px',
              marginBottom: '6px',
              padding: '0 2px'
            }}
          >
            <div style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ borderBottom: '1.5px dashed #000000', width: '100%', marginBottom: '3px' }} />
              <div className="tk-extrabold" style={{ fontSize: is80 ? '9.5px' : '8px', lineHeight: 1.15 }}>
                Firma de Autorización
              </div>
            </div>
            <div style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ borderBottom: '1.5px dashed #000000', width: '100%', marginBottom: '3px' }} />
              <div className="tk-extrabold" style={{ fontSize: is80 ? '9.5px' : '8px', lineHeight: 1.15 }}>
                Firma de Entrega
              </div>
            </div>
          </div>

          {mensajeFinal && (
            <div
              className="tk-center tk-extrabold"
              style={{ fontSize: is80 ? '10px' : '8.5px', marginTop: '4px' }}
            >
              {mensajeFinal}
            </div>
          )}
        </>
      )}

      {/* ================= CONTENIDO: COMPROBANTE DE ENTREGA DE TALLER ================= */}
      {type === 'entrega_taller' && (
        <>
          {/* Tarjeta de Metadatos y Datos del Equipo Entregado */}
          <div className="tk-card">
            <div
              className="tk-tabular"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '1.5px solid #000000',
                paddingBottom: '4px',
                marginBottom: '4px'
              }}
            >
              <span className="tk-black" style={{ fontSize: is80 ? '11px' : '9.5px' }}>
                ORDEN DE TALLER:
              </span>
              <span
                className="tk-black"
                style={{
                  background: '#000000',
                  color: '#ffffff',
                  padding: '1.5px 7px',
                  borderRadius: '4px',
                  fontSize: is80 ? '12px' : '10.5px'
                }}
              >
                #{numeroOrden || 'N/A'}
              </span>
            </div>

            {numeroVenta && (
              <div className="tk-kv-row tk-tabular">
                <span className="tk-kv-label">FACTURA POS:</span>
                <span className="tk-kv-value">#{numeroVenta}</span>
              </div>
            )}

            <div className="tk-kv-row tk-tabular">
              <span className="tk-kv-label" style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                <Calendar {...thermalIconProps(is80 ? 11 : 9.5)} />
                FECHA ENTREGA:
              </span>
              <span className="tk-kv-value">{fecha}</span>
            </div>

            <div className="tk-kv-row">
              <span className="tk-kv-label" style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                <User {...thermalIconProps(is80 ? 11.5 : 10)} />
                CLIENTE:
              </span>
              <span className="tk-black" style={{ textAlign: 'right', flex: 1, textTransform: 'uppercase' }}>
                {fullClientName.toUpperCase()}
              </span>
            </div>

            <div className="tk-kv-row">
              <span className="tk-kv-label">ENTREGADO POR:</span>
              <span className="tk-kv-value" style={{ textTransform: 'uppercase' }}>
                {(cajero || 'CAJERO').toUpperCase()}
              </span>
            </div>

            {/* Datos del Equipo Entregado */}
            <div
              style={{
                borderTop: '1.5px dashed #000000',
                marginTop: '4px',
                paddingTop: '4px'
              }}
            >
              <div className="tk-kv-row">
                <span className="tk-kv-label" style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <Smartphone {...thermalIconProps(is80 ? 11.5 : 10)} />
                  EQUIPO / MODELO:
                </span>
                <span className="tk-black" style={{ textAlign: 'right', textTransform: 'uppercase' }}>
                  {(equipo || 'DISPOSITIVO').toUpperCase()}
                </span>
              </div>
              <div className="tk-kv-row tk-tabular" style={{ paddingTop: '1.5px' }}>
                <span
                  className="tk-kv-label"
                  style={{
                    paddingLeft: is80 ? '14px' : '12px',
                    fontSize: is80 ? '9.5px' : '8.5px'
                  }}
                >
                  IMEI / SERIE:
                </span>
                <span
                  className="tk-black"
                  style={{
                    textAlign: 'right',
                    fontSize: is80 ? '10px' : '8.5px',
                    border: '1px solid #000000',
                    borderRadius: '3px',
                    padding: '0.5px 5px',
                    textTransform: 'uppercase'
                  }}
                >
                  {(effectiveImei || 'N/A').toUpperCase()}
                </span>
              </div>
            </div>
          </div>

          {/* Bloque de Diagnóstico / Trabajo Realizado y Repuestos Utilizados */}
          <div
            style={{
              border: '1.5px solid #000000',
              borderRadius: '6px',
              overflow: 'hidden',
              margin: '6px 0'
            }}
          >
            <div
              className="tk-banner-inverted"
              style={{
                margin: 0,
                borderRadius: 0,
                padding: '3.5px 7px',
                fontSize: is80 ? '10px' : '8.5px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px'
              }}
            >
              <Wrench {...thermalIconProps(is80 ? 11.5 : 10)} />
              <span>DIAGNÓSTICO / TRABAJO REALIZADO</span>
            </div>

            <div style={{ padding: '5px 7px' }}>
              {sintomas && (
                <div
                  style={{
                    fontSize: is80 ? '9.5px' : '8px',
                    borderBottom: '1px dotted #000000',
                    paddingBottom: '3px',
                    marginBottom: '4px',
                    lineHeight: '1.2'
                  }}
                >
                  <span className="tk-black">FALLA INICIAL: </span>
                  <span style={{ fontWeight: 700 }}>{sintomas.toUpperCase()}</span>
                </div>
              )}

              <div
                style={{
                  fontWeight: 800,
                  fontSize: is80 ? '10.5px' : '9px',
                  wordBreak: 'break-word',
                  lineHeight: '1.25'
                }}
              >
                <div
                  className="tk-black"
                  style={{
                    fontSize: is80 ? '9.5px' : '8px',
                    marginBottom: '1.5px',
                    textTransform: 'uppercase'
                  }}
                >
                  SOLUCIÓN APLICADA:
                </div>
                {effectiveTrabajoRealizado.toUpperCase()}
              </div>

              {/* Repuestos / Insumos Utilizados */}
              <div
                style={{
                  borderTop: '1px dashed #000000',
                  marginTop: '5px',
                  paddingTop: '4px'
                }}
              >
                <div
                  className="tk-black"
                  style={{
                    fontSize: is80 ? '9.5px' : '8px',
                    marginBottom: '2px',
                    textTransform: 'uppercase'
                  }}
                >
                  REPUESTOS / INSUMOS UTILIZADOS:
                </div>
                {effectiveRepuestos.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    {effectiveRepuestos.map((rep, idx) => (
                      <div
                        key={`rep-${idx}`}
                        className="tk-tabular"
                        style={{
                          fontSize: is80 ? '10px' : '8.5px',
                          fontWeight: 800,
                          lineHeight: '1.2'
                        }}
                      >
                        • {rep.cantidad}x {rep.descripcion.toUpperCase()}
                        {rep.serial ? ` (${rep.serial.toUpperCase()})` : ''}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    style={{
                      fontSize: is80 ? '9.5px' : '8px',
                      fontWeight: 700
                    }}
                  >
                    • SERVICIO TÉCNICO / MANO DE OBRA
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Artículos adicionales comprados en la misma transacción (si existen) */}
          {additionalPosItemsForEntrega.length > 0 && (
            <div style={{ margin: '5px 0' }}>
              <div
                style={{
                  fontWeight: 900,
                  fontSize: is80 ? '9.5px' : '8px',
                  borderBottom: '1.5px solid #000000',
                  paddingBottom: '2px',
                  marginBottom: '3px',
                  textTransform: 'uppercase'
                }}
              >
                ARTÍCULOS ADICIONALES EN FACTURA:
              </div>
              {additionalPosItemsForEntrega.map((item, idx) => (
                <div
                  key={`add-item-${idx}`}
                  className="tk-kv-row tk-tabular"
                  style={{
                    fontSize: is80 ? '10px' : '8.5px',
                    borderBottom: '1px dotted #000000',
                    padding: '2px 0'
                  }}
                >
                  <span style={{ fontWeight: 800 }}>
                    {item.cantidad}x {item.descripcion.toUpperCase()}
                  </span>
                  <span style={{ fontWeight: 900 }}>L. {formatCurrency(item.subtotal)}</span>
                </div>
              ))}
            </div>
          )}

          {/* Recuadro de Garantía (solo si se especifica explícitamente; omitido en pantallas no originales) */}
          {garantiaReparacion && garantiaReparacion.trim() !== '' && (
            <div
              style={{
                border: '2px solid #000000',
                borderRadius: '6px',
                padding: '4px 7px',
                margin: '5px 0',
                textAlign: 'center',
                fontWeight: 900,
                fontSize: is80 ? '11.5px' : '10px',
                textTransform: 'uppercase',
                letterSpacing: '0.4px'
              }}
            >
              GARANTÍA: {garantiaReparacion.toUpperCase()}
            </div>
          )}

          {/* Desglose Financiero */}
          <div className="tk-tabular" style={{ margin: '6px 0' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontWeight: 700,
                fontSize: is80 ? '10.5px' : '9px',
                padding: '1.5px 2px'
              }}
            >
              <span>SUBTOTAL:</span>
              <span style={{ fontWeight: 800 }}>L. {formatCurrency(effectiveSubtotalEntrega)}</span>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontWeight: 700,
                fontSize: is80 ? '10.5px' : '9px',
                padding: '1.5px 2px'
              }}
            >
              <span>I.S.V (15%):</span>
              <span style={{ fontWeight: 800 }}>L. {formatCurrency(isv || 0)}</span>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontWeight: 700,
                fontSize: is80 ? '10.5px' : '9px',
                padding: '1.5px 2px'
              }}
            >
              <span>ABONO PREVIO:</span>
              <span style={{ fontWeight: 800 }}>L. {formatCurrency(abonoPrevio || 0)}</span>
            </div>

            {/* Bloque Destacado: TOTAL FINAL PAGADO */}
            <div className="tk-total-hero">
              <span>TOTAL FINAL PAGADO:</span>
              <span>L. {formatCurrency(Math.max(0, effectiveTotalEntrega - (abonoPrevio || 0)))}</span>
            </div>

            {metodoPago && (
              <div
                className="tk-kv-row"
                style={{
                  padding: '2px 2px 0 2px',
                  fontSize: is80 ? '10px' : '8.5px'
                }}
              >
                <span className="tk-kv-label">MÉTODO DE PAGO:</span>
                <span className="tk-black" style={{ textTransform: 'uppercase' }}>
                  {metodoPago.toUpperCase()}
                </span>
              </div>
            )}

            {metodoPago === 'Mixto' && pagosMixtos && (
              <div
                style={{
                  marginTop: '4px',
                  padding: '4px 6px',
                  border: '1px dashed #000000',
                  borderRadius: '4px',
                  fontSize: is80 ? '9.5px' : '8.5px'
                }}
              >
                <div style={{ fontWeight: 900, marginBottom: '2px', textTransform: 'uppercase' }}>
                  Desglose de Pago Mixto:
                </div>
                {Number(pagosMixtos.efectivo) > 0 && (
                  <div className="tk-kv-row" style={{ fontSize: is80 ? '9.5px' : '8.5px' }}>
                    <span style={{ fontWeight: 700 }}>• Efectivo:</span>
                    <span style={{ fontWeight: 800 }}>
                      L. {formatCurrency(Number(pagosMixtos.efectivo))}
                    </span>
                  </div>
                )}
                {Number(pagosMixtos.tarjeta) > 0 && (
                  <div className="tk-kv-row" style={{ fontSize: is80 ? '9.5px' : '8.5px' }}>
                    <span style={{ fontWeight: 700 }}>• Tarjeta:</span>
                    <span style={{ fontWeight: 800 }}>
                      L. {formatCurrency(Number(pagosMixtos.tarjeta))}
                    </span>
                  </div>
                )}
                {Number(pagosMixtos.transferencia) > 0 && (
                  <div className="tk-kv-row" style={{ fontSize: is80 ? '9.5px' : '8.5px' }}>
                    <span style={{ fontWeight: 700 }}>• Transferencia:</span>
                    <span style={{ fontWeight: 800 }}>
                      L. {formatCurrency(Number(pagosMixtos.transferencia))}
                    </span>
                  </div>
                )}
              </div>
            )}

            {montoRecibido !== undefined && montoRecibido > 0 && (
              <div
                style={{
                  border: '1.5px solid #000000',
                  borderRadius: '5px',
                  padding: '4px 6px',
                  marginTop: '4px'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontWeight: 700,
                    fontSize: is80 ? '10px' : '8.5px'
                  }}
                >
                  <span>
                    {metodoPago === 'Mixto' ? 'TOTAL INGRESADO:' : 'EFECTIVO RECIBIDO:'}
                  </span>
                  <span style={{ fontWeight: 800 }}>L. {formatCurrency(montoRecibido)}</span>
                </div>

                {cambio !== undefined && cambio > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontWeight: 900,
                      fontSize: is80 ? '11.5px' : '10px',
                      borderTop: '1px dotted #000000',
                      marginTop: '2px',
                      paddingTop: '2px'
                    }}
                  >
                    <span>{metodoPago === 'Mixto' ? 'CAMBIO (EFECTIVO):' : 'SU CAMBIO:'}</span>
                    <span>L. {formatCurrency(cambio || 0)}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Firma de Recibido Conforme */}
          <div style={{ marginTop: '28px', marginBottom: '6px', textAlign: 'center' }}>
            <div
              style={{
                borderBottom: '1.5px dashed #000000',
                width: '82%',
                margin: '0 auto 3px auto'
              }}
            />
            <div className="tk-black" style={{ fontSize: is80 ? '10px' : '8.5px', lineHeight: 1.2 }}>
              Firma de Recibido Conforme
            </div>
            <div
              style={{
                fontSize: is80 ? '8.5px' : '7.5px',
                fontWeight: 700,
                marginTop: '2px'
              }}
            >
              Recibo mi equipo revisado y funcionando conforme al servicio descrito.
            </div>
          </div>

          {mensajeFinal && (
            <div
              className="tk-center tk-extrabold"
              style={{ fontSize: is80 ? '10px' : '8.5px', marginTop: '4px' }}
            >
              {mensajeFinal}
            </div>
          )}
        </>
      )}

      {/* ================= CONTENIDO: ABONO ================= */}
      {type === 'abono' && (
        <>
          <div className="tk-card tk-tabular" style={{ marginTop: '6px' }}>
            <div className="tk-kv-row" style={{ fontSize: is80 ? '11px' : '9.5px' }}>
              <span className="tk-kv-label">SALDO ANTERIOR:</span>
              <span className="tk-kv-value">L {formatCurrency(saldoAnterior)}</span>
            </div>

            <div className="tk-total-hero" style={{ margin: '5px 0' }}>
              <span>MONTO ABONADO</span>
              <span>L {formatCurrency(montoAbonado)}</span>
            </div>

            <div
              className="tk-kv-row"
              style={{
                fontSize: is80 ? '12px' : '10.5px',
                borderTop: '1.5px dashed #000000',
                paddingTop: '4px',
                marginTop: '2px'
              }}
            >
              <span className="tk-black">NUEVO SALDO PENDIENTE:</span>
              <span className="tk-black">L {formatCurrency(saldoPendiente)}</span>
            </div>
          </div>

          {abonoNota && (
            <div
              style={{
                fontSize: is80 ? '10px' : '9px',
                textAlign: 'left',
                lineHeight: 1.2,
                padding: '4px 6px',
                borderLeft: '3px solid #000000',
                borderTop: '1px solid #000000',
                borderRight: '1px solid #000000',
                borderBottom: '1px solid #000000',
                borderRadius: '4px',
                margin: '5px 0',
                fontWeight: 700
              }}
            >
              <strong style={{ fontWeight: 900 }}>NOTA:</strong> {abonoNota}
            </div>
          )}

          {mensajeFinal && (
            <div
              className="tk-center tk-extrabold"
              style={{ fontSize: is80 ? '10.5px' : '9px', marginTop: '5px' }}
            >
              {mensajeFinal}
            </div>
          )}

          <div style={{ height: '26px' }} />
          <div style={{ borderBottom: '1.5px dashed #000000', margin: '0 auto', width: '82%' }} />
          <div
            className="tk-center tk-extrabold"
            style={{ fontSize: is80 ? '10px' : '9px', marginTop: '3px' }}
          >
            Firma Autorizada
          </div>
        </>
      )}

      {/* ================= CONTENIDO: ESTADO DE CUENTA ================= */}
      {type === 'estado_cuenta' && (
        <>
          <div style={{ margin: '6px 0' }}>
            <div
              className="tk-center tk-black"
              style={{
                fontSize: is80 ? '11px' : '9.5px',
                letterSpacing: '0.5px',
                marginBottom: '4px',
                textTransform: 'uppercase'
              }}
            >
              HISTORIAL DE ABONOS
            </div>

            <div
              style={{
                display: 'flex',
                fontWeight: 900,
                fontSize: is80 ? '10px' : '8.5px',
                borderTop: '2px solid #000000',
                borderBottom: '1.5px solid #000000',
                padding: '3px 0'
              }}
            >
              <span style={{ width: '30%', textAlign: 'left' }}>FECHA</span>
              <span style={{ width: '38%', textAlign: 'left' }}>REGISTRÓ</span>
              <span style={{ width: '32%', textAlign: 'right' }}>MONTO</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {abonosList.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    fontStyle: 'italic',
                    fontWeight: 700,
                    padding: '8px 0',
                    borderBottom: '1.5px solid #000000'
                  }}
                >
                  No hay abonos registrados
                </div>
              ) : (
                abonosList.map((a, i) => (
                  <div
                    key={i}
                    className="tk-tabular"
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      fontSize: is80 ? '10px' : '8.5px',
                      padding: '3.5px 0',
                      borderBottom:
                        i < abonosList.length - 1 ? '1px dotted #000000' : '1.5px solid #000000'
                    }}
                  >
                    <span style={{ width: '30%', fontWeight: 700 }}>{a.fecha}</span>
                    <span style={{ width: '38%', fontWeight: 700, wordBreak: 'break-word' }}>
                      {a.usuario}
                    </span>
                    <span
                      style={{
                        width: '32%',
                        textAlign: 'right',
                        whiteSpace: 'nowrap',
                        fontWeight: 900
                      }}
                    >
                      L {formatCurrency(a.monto)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="tk-card tk-tabular">
            <div className="tk-kv-row">
              <span className="tk-kv-label">TOTAL CRÉDITO / PRÉSTAMO:</span>
              <span className="tk-kv-value">L {formatCurrency(total)}</span>
            </div>
            <div className="tk-kv-row">
              <span className="tk-kv-label">TOTAL ABONADO:</span>
              <span className="tk-kv-value">L {formatCurrency(total - saldoPendiente)}</span>
            </div>
            <div className="tk-total-hero" style={{ marginTop: '4px', marginBottom: 0 }}>
              <span>SALDO PENDIENTE</span>
              <span>L {formatCurrency(saldoPendiente)}</span>
            </div>
          </div>
        </>
      )}

      {/* ================= CONTENIDO: REPORTE DE CAJA ================= */}
      {type === 'reporte_caja' && reporteText && (
        <div className="tk-card tk-tabular" style={{ marginTop: '6px' }}>
          {renderReporteCajaRows(reporteText)}
        </div>
      )}

      {/* ================= CONTENIDO: PAGARÉ ================= */}
      {type === 'pagare' && (
        <>
          <div className="tk-total-hero">
            <span>VALOR POR:</span>
            <span>L. {formatCurrency(total || 0)}</span>
          </div>

          <div
            className="tk-card"
            style={{
              fontSize: is80 ? '10.5px' : '9px',
              lineHeight: '1.3',
              textAlign: 'justify',
              fontWeight: 600
            }}
          >
            <div style={{ marginBottom: '6px' }}>
              Por este <strong className="tk-black">PAGARÉ</strong> me obligo a pagar
              incondicionalmente a la orden de{' '}
              <strong className="tk-black">{(storeName || 'SAIRTECH').toUpperCase()}</strong>, la
              cantidad de <strong className="tk-black">L. {formatCurrency(total || 0)}</strong>.
            </div>

            <div>
              Valor recibido a mi entera satisfacción en concepto de{' '}
              <strong className="tk-black">{ticketTitle}</strong>. De no ser pagado, renuncio a mi
              domicilio y me someto a los tribunales competentes.
            </div>
          </div>

          <div style={{ height: '26px' }} />
          <div style={{ borderBottom: '1.5px dashed #000000', margin: '0 auto', width: '82%' }} />
          <div
            className="tk-center tk-bold"
            style={{ fontSize: is80 ? '10px' : '9px', marginTop: '3px' }}
          >
            Firma del Deudor
          </div>
          <div
            className="tk-center tk-black"
            style={{ fontSize: is80 ? '10.5px' : '9px', marginTop: '1px', textTransform: 'uppercase' }}
          >
            {cliente}
          </div>

          <div style={{ height: '22px' }} />
          <div style={{ borderBottom: '1.5px dashed #000000', margin: '0 auto', width: '82%' }} />
          <div
            className="tk-center tk-bold"
            style={{ fontSize: is80 ? '10px' : '9px', marginTop: '3px' }}
          >
            Autorizado por
          </div>
          <div
            className="tk-center tk-black"
            style={{ fontSize: is80 ? '10.5px' : '9px', marginTop: '1px', textTransform: 'uppercase' }}
          >
            {autorizador}
          </div>
        </>
      )}

      {/* ================= PIE DE PÁGINA ================= */}
      {(!mensajeFinal || (type === 'taller' && !mensajeFinal.toLowerCase().includes('gracias'))) &&
        type !== 'reporte_caja' &&
        type !== 'pagare' && (
          <div
            className="tk-center tk-black"
            style={{
              fontSize: is80 ? '11.5px' : '10px',
              marginTop: '6px',
              marginBottom: '6px'
            }}
          >
            ¡Gracias por su preferencia!
          </div>
        )}

      {/* Sello OrionSys */}
      <div
        className="tk-center"
        style={{
          fontSize: is80 ? '9px' : '8px',
          marginTop: '10px',
          paddingTop: '4px',
          borderTop: '1px dotted #000000',
          fontWeight: 800,
          letterSpacing: '0.3px'
        }}
      >
        Software por OrionSys
      </div>

      {/* ESPACIO PARA CORTE */}
      <div className="tk-center" style={{ color: 'transparent', height: '16px' }}>
        .
      </div>
    </div>
  );
}
