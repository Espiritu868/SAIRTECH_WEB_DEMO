import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Smartphone, ShieldCheck, Calendar, User, CheckCircle2 } from 'lucide-react';
import QRCode from 'qrcode';
import { PaperWidth, getPrintSettings } from '@/lib/PrintService';
import { SAIRTECH_LOGO_BASE64 } from '@/lib/LogoBase64';

const polizaLogoCache: Record<string, string> = {};

function binarizeLogoForPoliza(logoSrc: string): Promise<string> {
  if (!logoSrc) return Promise.resolve('');
  if (polizaLogoCache[logoSrc]) {
    return Promise.resolve(polizaLogoCache[logoSrc]);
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
              polizaLogoCache[logoSrc] = resultUrl;
              return resolve(resultUrl);
            }
          }

          const fallbackUrl = canvas.toDataURL('image/png');
          polizaLogoCache[logoSrc] = fallbackUrl;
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

const thermalIconProps = (size: number, strokeColor: string = '#000000') => ({
  size,
  strokeWidth: 2.75,
  color: strokeColor,
  stroke: strokeColor,
  fill: 'none',
  shapeRendering: 'crispEdges' as const,
  style: {
    color: strokeColor,
    stroke: strokeColor,
    fill: 'none',
    shapeRendering: 'crispEdges' as const,
    imageRendering: 'pixelated' as const,
    flexShrink: 0
  }
});

export interface PolizaItem {
  descripcion: string;
  imei: string;
  dias_garantia: number;
  politica_categoria: string;
  fecha_vencimiento: string;
  id_detalle?: number; // Added to generate QR
}

export interface PolizaReceiptProps {
  storeName: string;
  logoBase64?: string | null;
  paperWidth?: PaperWidth;
  propietario: string;
  rtn: string;
  direccion: string;
  telefono: string;
  fechaEmision: string;
  cajero: string;
  cliente: string;
  items: PolizaItem[];
}

export default function PolizaReceipt({
  storeName,
  logoBase64,
  paperWidth,
  propietario,
  rtn,
  direccion,
  telefono,
  fechaEmision,
  cajero,
  cliente,
  items
}: PolizaReceiptProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const effectiveWidth =
    paperWidth || (typeof window !== 'undefined' ? getPrintSettings().paperWidth : '80mm') || '80mm';
  const is80 = effectiveWidth !== '58mm';

  const rawLogoSrc = logoBase64 || SAIRTECH_LOGO_BASE64;
  const [optimizedLogo, setOptimizedLogo] = useState<string>(
    () => polizaLogoCache[rawLogoSrc] || rawLogoSrc
  );
  const [qrCodes, setQrCodes] = useState<Record<number, string>>({});

  useEffect(() => {
    let active = true;
    if (rawLogoSrc) {
      binarizeLogoForPoliza(rawLogoSrc).then((res) => {
        if (active && res) setOptimizedLogo(res);
      });
    }
    return () => {
      active = false;
    };
  }, [rawLogoSrc]);

  useEffect(() => {
    const generateQRs = async () => {
      const newQrCodes: Record<number, string> = {};
      for (const item of items) {
        if (item.id_detalle) {
          try {
            const url = `${
              typeof window !== 'undefined' ? window.location.origin : 'https://sairtech.app'
            }/verificar-garantia/${item.id_detalle}`;
            const dataUrl = await QRCode.toDataURL(url, {
              margin: 1,
              width: 120,
              color: {
                dark: '#000000',
                light: '#ffffff'
              }
            });
            newQrCodes[item.id_detalle] = dataUrl;
          } catch (e) {
            console.error('Error generating QR', e);
          }
        }
      }
      setQrCodes(newQrCodes);
    };
    generateQRs();
  }, [items]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const svgs = root.querySelectorAll('svg');
    svgs.forEach((svg) => {
      const isInverted = !!svg.closest('.pl-banner-inverted, .inverted-icon');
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

  return (
    <div ref={containerRef} className="print-ticket ticket-container">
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

        .ticket-container svg,
        .ticket-container svg path,
        .ticket-container svg rect,
        .ticket-container svg circle,
        .ticket-container svg ellipse,
        .ticket-container svg line,
        .ticket-container svg polyline,
        .ticket-container svg polygon {
          fill: none !important;
          stroke-width: 2.75px !important;
          shape-rendering: crispEdges !important;
        }

        .pl-center { text-align: center; }
        .pl-bold { font-weight: 700; }
        .pl-extrabold { font-weight: 800; }
        .pl-black { font-weight: 900; }
        .pl-tabular { font-variant-numeric: tabular-nums; }

        .pl-card {
          border: 1.5px solid #000000;
          border-radius: 6px;
          padding: ${is80 ? '6px 7px' : '4px 5px'};
          margin: 5px 0;
          background: #ffffff;
        }

        .pl-card-dashed {
          border: 1.5px dashed #000000;
          border-radius: 6px;
          padding: ${is80 ? '5px 7px' : '4px 5px'};
          margin: 5px 0;
          background: #ffffff;
        }

        .pl-banner-inverted {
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
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
        }

        .pl-kv-row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 6px;
          padding: 1.5px 0;
          font-size: ${is80 ? '10.5px' : '9px'};
          line-height: 1.25;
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
          .no-print { display: none !important; }
          .print-ticket,
          .ticket-container,
          #print-root,
          #print-root-poliza {
            display: block !important;
            position: static !important;
            width: ${is80 ? '72mm' : '48mm'} !important;
            max-width: ${is80 ? '72mm' : '48mm'} !important;
            margin: 0 !important;
            padding: 0 !important;
            box-sizing: border-box !important;
            zoom: 1 !important;
            transform: none !important;
            font-size: ${is80 ? '11px' : '9.5px'} !important;
            -webkit-font-smoothing: none !important;
          }
        }
      `
        }}
      />

      {/* --- ENCABEZADO CORPORATIVO & BRANDING --- */}
      <div className="pl-center" style={{ marginBottom: '5px' }}>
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
          className="pl-black"
          style={{
            fontSize: is80 ? '17px' : '14px',
            margin: '0 0 2px 0',
            textTransform: 'uppercase',
            lineHeight: '1.12',
            letterSpacing: '0.4px'
          }}
        >
          {(storeName || 'SAIRTECH').toUpperCase()}
        </div>

        {propietario && (
          <div style={{ fontSize: is80 ? '10px' : '8.5px', fontWeight: 800 }}>
            PROP: {propietario.toUpperCase()}
          </div>
        )}

        {rtn && (
          <div
            className="pl-tabular"
            style={{
              display: 'inline-block',
              border: '1px solid #000000',
              borderRadius: '4px',
              padding: '0.5px 6px',
              fontSize: is80 ? '9.5px' : '8.5px',
              fontWeight: 800,
              marginTop: '2px'
            }}
          >
            RTN: {rtn}
          </div>
        )}

        {(direccion || telefono) && (
          <div
            style={{
              marginTop: '4px',
              paddingTop: '4px',
              borderTop: '1px dotted #000000',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '2px',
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
                  lineHeight: '1.2',
                  fontWeight: 700
                }}
              >
                <MapPin
                  {...thermalIconProps(is80 ? 12 : 10)}
                  style={{ ...thermalIconProps(is80 ? 12 : 10).style, marginTop: '1px' }}
                />
                <span>{direccion.toUpperCase()}</span>
              </div>
            )}

            {telefono && (
              <div
                className="pl-tabular"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  fontWeight: 800
                }}
              >
                <Smartphone {...thermalIconProps(is80 ? 12 : 10)} />
                <span>{telefono}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* --- TÍTULO INVERTIDO --- */}
      <div className="pl-banner-inverted">
        <ShieldCheck {...thermalIconProps(is80 ? 13 : 11, '#ffffff')} />
        <span>PÓLIZA DE GARANTÍA</span>
      </div>

      {/* --- DATOS GENERALES --- */}
      <div className="pl-card">
        <div className="pl-kv-row pl-tabular">
          <span style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '3px' }}>
            <Calendar {...thermalIconProps(is80 ? 11 : 9.5)} />
            FECHA EMISIÓN:
          </span>
          <span style={{ fontWeight: 800, textAlign: 'right' }}>{fechaEmision}</span>
        </div>

        <div className="pl-kv-row">
          <span style={{ fontWeight: 700 }}>ATENDIDO POR:</span>
          <span style={{ fontWeight: 800, textAlign: 'right', textTransform: 'uppercase' }}>
            {cajero}
          </span>
        </div>

        <div
          className="pl-kv-row"
          style={{
            borderTop: '1px dotted #000000',
            marginTop: '2px',
            paddingTop: '3px'
          }}
        >
          <span style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '3px' }}>
            <User {...thermalIconProps(is80 ? 11.5 : 10)} />
            CLIENTE:
          </span>
          <span style={{ fontWeight: 900, textAlign: 'right', flex: 1, textTransform: 'uppercase' }}>
            {cliente}
          </span>
        </div>
      </div>

      {/* --- ITEMS CUBIERTOS --- */}
      <div
        className="pl-center pl-black"
        style={{
          fontSize: is80 ? '11px' : '9.5px',
          letterSpacing: '0.6px',
          margin: '6px 0 4px 0',
          textTransform: 'uppercase'
        }}
      >
        EQUIPOS CUBIERTOS ({items.length})
      </div>

      {items.map((item, index) => (
        <div
          key={index}
          style={{
            border: '1.5px solid #000000',
            borderRadius: '6px',
            overflow: 'hidden',
            marginBottom: '8px',
            background: '#ffffff'
          }}
        >
          {/* Cabecera del Equipo */}
          <div
            className="inverted-icon"
            style={{
              background: '#000000',
              color: '#ffffff',
              padding: '4px 7px',
              fontWeight: 900,
              fontSize: is80 ? '10.5px' : '9px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '4px',
              textTransform: 'uppercase'
            }}
          >
            <span>{item.descripcion}</span>
            <CheckCircle2 {...thermalIconProps(is80 ? 12 : 10, '#ffffff')} />
          </div>

          <div style={{ padding: is80 ? '6px 7px' : '4px 5px' }}>
            <div className="pl-kv-row pl-tabular">
              <span style={{ fontWeight: 700 }}>IMEI / SN:</span>
              <span
                style={{
                  fontWeight: 900,
                  border: '1px solid #000000',
                  borderRadius: '3px',
                  padding: '0.5px 5px',
                  fontSize: is80 ? '10px' : '8.5px'
                }}
              >
                {item.imei}
              </span>
            </div>

            <div
              className="pl-kv-row pl-tabular"
              style={{
                borderTop: '1px dotted #000000',
                marginTop: '3px',
                paddingTop: '3px'
              }}
            >
              <span style={{ fontWeight: 700 }}>VENCIMIENTO:</span>
              <span style={{ fontWeight: 900 }}>
                {item.fecha_vencimiento} ({item.dias_garantia} días)
              </span>
            </div>

            {item.politica_categoria && (
              <div
                style={{
                  marginTop: '5px',
                  fontSize: is80 ? '9.5px' : '8.5px',
                  padding: '4px 6px',
                  borderLeft: '2.5px solid #000000',
                  borderTop: '1px dotted #000000',
                  borderRight: '1px dotted #000000',
                  borderBottom: '1px dotted #000000',
                  borderRadius: '4px',
                  lineHeight: 1.2,
                  fontWeight: 600
                }}
              >
                <div className="pl-black" style={{ marginBottom: '2px', textTransform: 'uppercase' }}>
                  Políticas de esta categoría:
                </div>
                {item.politica_categoria}
              </div>
            )}

            {/* QR Code para verificación en tiempo real */}
            {item.id_detalle && qrCodes[item.id_detalle] && (
              <div
                className="pl-center"
                style={{
                  marginTop: '8px',
                  paddingTop: '6px',
                  borderTop: '1px dashed #000000'
                }}
              >
                <div
                  style={{
                    background: '#ffffff',
                    padding: '4px',
                    border: '1.5px solid #000000',
                    borderRadius: '6px',
                    display: 'inline-block'
                  }}
                >
                  <img
                    src={qrCodes[item.id_detalle]}
                    alt="QR Garantia"
                    width={is80 ? 96 : 80}
                    height={is80 ? 96 : 80}
                    style={{
                      width: is80 ? '96px' : '80px',
                      height: is80 ? '96px' : '80px',
                      display: 'block',
                      imageRendering: 'pixelated'
                    }}
                  />
                </div>
                <div
                  style={{
                    fontSize: is80 ? '8.5px' : '7.5px',
                    fontWeight: 700,
                    marginTop: '4px',
                    padding: '0 4px',
                    lineHeight: '1.2'
                  }}
                >
                  Escanea este código QR con la cámara de tu celular para verificar la validez y
                  detalles de tu garantía en tiempo real.
                </div>
              </div>
            )}
          </div>
        </div>
      ))}

      {/* --- PIE DE PÁGINA & CONDICIÓN DE VALIDEZ --- */}
      <div className="pl-card-dashed pl-center">
        <div
          className="pl-black"
          style={{
            fontSize: is80 ? '10.5px' : '9px',
            marginBottom: '2px',
            textTransform: 'uppercase'
          }}
        >
          IMPORTANTE
        </div>
        <div
          style={{
            fontSize: is80 ? '9.5px' : '8.5px',
            fontWeight: 600,
            lineHeight: 1.2
          }}
        >
          Para hacer válida su garantía, es indispensable presentar esta póliza junto con el equipo
          en las mismas condiciones en que fue entregado.
        </div>
      </div>

      <div style={{ height: '28px' }} />
      <div style={{ borderBottom: '1.5px dashed #000000', margin: '0 auto', width: '82%' }} />
      <div
        className="pl-center pl-extrabold"
        style={{ fontSize: is80 ? '10px' : '9px', marginTop: '3px' }}
      >
        Firma del Cliente de Conformidad
      </div>

      <div
        className="pl-center pl-black"
        style={{
          fontSize: is80 ? '11px' : '9.5px',
          marginTop: '8px',
          marginBottom: '6px'
        }}
      >
        ¡GRACIAS POR SU COMPRA!
      </div>

      <div
        className="pl-center"
        style={{
          fontSize: is80 ? '9px' : '8px',
          marginTop: '6px',
          paddingTop: '4px',
          borderTop: '1px dotted #000000',
          fontWeight: 800,
          letterSpacing: '0.3px'
        }}
      >
        Software por OrionSys
      </div>

      {/* Margen final para corte */}
      <div style={{ height: '18px' }} />
    </div>
  );
}
