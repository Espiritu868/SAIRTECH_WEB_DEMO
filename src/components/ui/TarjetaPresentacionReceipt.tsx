import React, { useEffect, useRef, useState } from 'react';
import {
  Phone,
  Mail,
  MapPin,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  Wrench,
  Smartphone,
  Laptop,
  Layers,
  BatteryCharging,
  Headphones
} from 'lucide-react';
import { PaperWidth, getPrintSettings } from '@/lib/PrintService';
import { SAIRTECH_LOGO_BASE64 } from '@/lib/LogoBase64';

const tarjetaLogoCache: Record<string, string> = {};

function binarizeTarjetaLogo(logoSrc: string): Promise<string> {
  if (!logoSrc) return Promise.resolve('');
  if (tarjetaLogoCache[logoSrc]) return Promise.resolve(tarjetaLogoCache[logoSrc]);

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
          let hasBlack = false;

          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const i = (y * w + x) * 4;
              const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
              if (data[i + 3] < 50 || lum > 210) {
                data[i] = 255;
                data[i + 1] = 255;
                data[i + 2] = 255;
                data[i + 3] = 255;
              } else {
                data[i] = 0;
                data[i + 1] = 0;
                data[i + 2] = 0;
                data[i + 3] = 255;
                hasBlack = true;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          ctx.putImageData(imgData, 0, 0);

          if (hasBlack && maxX >= minX && maxY >= minY) {
            const pad = 6;
            const cropX = Math.max(0, minX - pad);
            const cropY = Math.max(0, minY - pad);
            const cropW = Math.min(w - cropX, (maxX - minX + 1) + pad * 2);
            const cropH = Math.min(h - cropY, (maxY - minY + 1) + pad * 2);
            const c2 = document.createElement('canvas');
            c2.width = cropW;
            c2.height = cropH;
            const ctx2 = c2.getContext('2d');
            if (ctx2) {
              ctx2.fillStyle = '#FFFFFF';
              ctx2.fillRect(0, 0, cropW, cropH);
              ctx2.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
              const out = c2.toDataURL('image/png');
              tarjetaLogoCache[logoSrc] = out;
              return resolve(out);
            }
          }
          const out = canvas.toDataURL('image/png');
          tarjetaLogoCache[logoSrc] = out;
          resolve(out);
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

interface TarjetaPresentacionReceiptProps {
  storeName?: string;
  logoBase64?: string | null;
  paperWidth?: PaperWidth;
  telefono?: string;
  telefono_secundario?: string;
  correo?: string;
  direccion?: string;
  propietario?: string;
  rtn?: string;
  facebook?: string;
  instagram?: string;
  tiktok?: string;
  servicios?: string[];
}

// Iconos SVG inline para redes sociales (garantiza compatibilidad 100% en impresión térmica 1-bit)
const FacebookIcon = ({ size = 11 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="#000000"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    shapeRendering="crispEdges"
  >
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" fill="none" stroke="#000000" strokeWidth="2.75" shapeRendering="crispEdges" />
  </svg>
);

const InstagramIcon = ({ size = 11 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="#000000"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    shapeRendering="crispEdges"
  >
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" fill="none" stroke="#000000" strokeWidth="2.75" shapeRendering="crispEdges" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" fill="none" stroke="#000000" strokeWidth="2.75" shapeRendering="crispEdges" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" fill="none" stroke="#000000" strokeWidth="2.75" shapeRendering="crispEdges" />
  </svg>
);

const TikTokIcon = ({ size = 11 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="#000000"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    shapeRendering="crispEdges"
  >
    <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" fill="none" stroke="#000000" strokeWidth="2.75" shapeRendering="crispEdges" />
  </svg>
);

const WhatsAppIcon = ({ size = 11 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="#000000"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    shapeRendering="crispEdges"
  >
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" fill="none" stroke="#000000" strokeWidth="2.75" shapeRendering="crispEdges" />
  </svg>
);

export default function TarjetaPresentacionReceipt({
  storeName = 'SAIRTECH',
  logoBase64,
  paperWidth,
  telefono = '',
  telefono_secundario = '',
  correo = '',
  direccion = '',
  propietario = '',
  rtn = '',
  facebook = '',
  instagram = '',
  tiktok = '',
  servicios = [
    'Reparación de Celulares',
    'Venta de Celulares',
    'Reparación de Computadoras',
    'Instalación de Pantallas',
    'Baterías',
    'Venta de Accesorios'
  ]
}: TarjetaPresentacionReceiptProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const effectiveWidth =
    paperWidth || (typeof window !== 'undefined' ? getPrintSettings().paperWidth : '80mm') || '80mm';
  const is80 = effectiveWidth !== '58mm';

  const rawLogoSrc = logoBase64 || SAIRTECH_LOGO_BASE64;
  const [optimizedLogo, setOptimizedLogo] = useState<string>(
    () => tarjetaLogoCache[rawLogoSrc] || rawLogoSrc
  );

  useEffect(() => {
    let active = true;
    if (rawLogoSrc) {
      binarizeTarjetaLogo(rawLogoSrc).then((res) => {
        if (active && res) setOptimizedLogo(res);
      });
    }
    return () => {
      active = false;
    };
  }, [rawLogoSrc]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const svgs = root.querySelectorAll('svg');
    svgs.forEach((svg) => {
      const isInverted = !!svg.closest('.inverted-icon');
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

  // Asignar icono dinámico según el servicio (blanco sobre caja negra invertida)
  const getServiceIcon = (name: string) => {
    const lower = name.toLowerCase();
    if (lower.includes('reparación de celulares') || lower.includes('reparacion de celulares')) {
      return <Wrench {...thermalIconProps(11, '#ffffff')} />;
    }
    if (lower.includes('venta de celulares')) {
      return <Smartphone {...thermalIconProps(11, '#ffffff')} />;
    }
    if (lower.includes('computadora') || lower.includes('laptop') || lower.includes('pc')) {
      return <Laptop {...thermalIconProps(11, '#ffffff')} />;
    }
    if (lower.includes('pantalla')) {
      return <Layers {...thermalIconProps(11, '#ffffff')} />;
    }
    if (lower.includes('batería') || lower.includes('bateria')) {
      return <BatteryCharging {...thermalIconProps(11, '#ffffff')} />;
    }
    if (lower.includes('accesorio')) {
      return <Headphones {...thermalIconProps(11, '#ffffff')} />;
    }
    return <CheckCircle2 {...thermalIconProps(11, '#ffffff')} />;
  };

  return (
    <div ref={containerRef} className="print-ticket tarjeta-receipt-container">
      {/* Estilos para impresión térmica 1-bit sin anti-aliasing */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
        .tarjeta-receipt-container {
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

        .tarjeta-receipt-container *,
        .tarjeta-receipt-container *::before,
        .tarjeta-receipt-container *::after {
          -webkit-font-smoothing: none !important;
          font-smooth: never !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }

        .tarjeta-receipt-container img {
          image-rendering: pixelated !important;
          image-rendering: crisp-edges !important;
        }

        .tarjeta-receipt-container svg,
        .tarjeta-receipt-container svg path,
        .tarjeta-receipt-container svg rect,
        .tarjeta-receipt-container svg circle,
        .tarjeta-receipt-container svg ellipse,
        .tarjeta-receipt-container svg line,
        .tarjeta-receipt-container svg polyline,
        .tarjeta-receipt-container svg polygon {
          fill: none !important;
          stroke-width: 2.75px !important;
          shape-rendering: crispEdges !important;
        }

        .tc-center { text-align: center; }
        .tc-bold { font-weight: bold; }
        .tc-uppercase { text-transform: uppercase; }

        @media print {
          @page { margin: 0; }
          html, body { width: 100% !important; max-width: 100% !important; margin: 0 !important; padding: 0 !important; background: #ffffff !important; color: #000000 !important; zoom: 1 !important; transform: none !important; box-sizing: border-box !important; -webkit-font-smoothing: none !important; }
          .no-print { display: none !important; }
          .print-ticket,
          .tarjeta-receipt-container,
          #print-root {
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 4mm !important;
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

      {/* HEADER DECORATIVO PREMIUM */}
      <div className="tc-center" style={{ marginBottom: '6px' }}>
        {optimizedLogo && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '4px' }}>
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
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            marginBottom: '2px'
          }}
        >
          <Sparkles {...thermalIconProps(13)} />
          <span
            style={{
              fontSize: is80 ? '9.5px' : '8.5px',
              fontWeight: '800',
              letterSpacing: '1.2px',
              textTransform: 'uppercase'
            }}
          >
            Tarjeta de Contacto
          </span>
          <Sparkles {...thermalIconProps(13)} />
        </div>

        <div
          style={{
            fontSize: is80 ? '18px' : '14.5px',
            fontWeight: '900',
            letterSpacing: '0.4px',
            textTransform: 'uppercase',
            lineHeight: '1.15',
            margin: '2px 0'
          }}
        >
          {storeName || 'SAIRTECH'}
        </div>

        <div
          style={{
            display: 'inline-block',
            background: '#000000',
            color: '#ffffff',
            padding: '3px 10px',
            borderRadius: '6px',
            fontSize: is80 ? '9px' : '8px',
            fontWeight: '900',
            letterSpacing: '0.7px',
            margin: '3px 0'
          }}
        >
          SERVICIO TÉCNICO & TECNOLOGÍA
        </div>

        {propietario && (
          <div style={{ fontSize: is80 ? '9.5px' : '8.5px', marginTop: '2px', color: '#000000', fontWeight: 800 }}>
            PROP: {propietario.toUpperCase()}
          </div>
        )}
      </div>

      {/* RECUADRO DE CONTACTO CON ICONOS */}
      <div
        style={{
          border: '1.5px solid #000000',
          borderRadius: '6px',
          padding: is80 ? '7px 8px' : '5px 6px',
          margin: '6px 0',
          background: '#ffffff'
        }}
      >
        {telefono && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              marginBottom: '4px',
              fontVariantNumeric: 'tabular-nums'
            }}
          >
            <div
              style={{
                width: '19px',
                height: '19px',
                borderRadius: '50%',
                border: '1.5px solid #000000',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <Phone {...thermalIconProps(11)} />
            </div>
            <div style={{ fontSize: is80 ? '11px' : '9.5px', lineHeight: '1' }}>
              <span style={{ fontWeight: '900' }}>{telefono}</span>
            </div>
          </div>
        )}

        {telefono_secundario && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              marginBottom: '4px',
              fontVariantNumeric: 'tabular-nums'
            }}
          >
            <div
              style={{
                width: '19px',
                height: '19px',
                borderRadius: '50%',
                border: '1.5px solid #000000',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <WhatsAppIcon size={11} />
            </div>
            <div style={{ fontSize: is80 ? '11px' : '9.5px', lineHeight: '1' }}>
              <span style={{ fontWeight: '900' }}>{telefono_secundario}</span>
              <span style={{ fontSize: is80 ? '9px' : '8px', marginLeft: '4px', fontWeight: '800' }}>
                (WhatsApp)
              </span>
            </div>
          </div>
        )}

        {correo && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '4px' }}>
            <div
              style={{
                width: '19px',
                height: '19px',
                borderRadius: '50%',
                border: '1.5px solid #000000',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <Mail {...thermalIconProps(11)} />
            </div>
            <div
              style={{
                fontSize: is80 ? '10.5px' : '9px',
                fontWeight: 700,
                wordBreak: 'break-all',
                lineHeight: '1.1'
              }}
            >
              {correo.toLowerCase()}
            </div>
          </div>
        )}

        {direccion && (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '7px', marginBottom: '3px' }}>
            <div
              style={{
                width: '19px',
                height: '19px',
                borderRadius: '50%',
                border: '1.5px solid #000000',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                marginTop: '1px'
              }}
            >
              <MapPin {...thermalIconProps(11)} />
            </div>
            <div
              style={{
                fontSize: is80 ? '10px' : '8.5px',
                fontWeight: 700,
                textTransform: 'uppercase',
                lineHeight: '1.2',
                flex: 1
              }}
            >
              {direccion}
            </div>
          </div>
        )}

        {rtn && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              marginTop: '3px',
              paddingTop: '3px',
              borderTop: '1px dashed #000000',
              fontSize: is80 ? '9.5px' : '8.5px',
              fontVariantNumeric: 'tabular-nums'
            }}
          >
            <span style={{ fontWeight: '900' }}>RTN:</span>
            <span style={{ fontWeight: '800' }}>{rtn}</span>
          </div>
        )}

        {/* Redes Sociales en línea con iconos */}
        {(facebook || instagram || tiktok) && (
          <div
            style={{
              marginTop: '5px',
              paddingTop: '4px',
              borderTop: '1px dotted #000000',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '6px',
              fontSize: is80 ? '9.5px' : '8.5px',
              fontWeight: 800
            }}
          >
            {facebook && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                <FacebookIcon size={11} />
                <span>{facebook}</span>
              </div>
            )}
            {instagram && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                <InstagramIcon size={11} />
                <span>@{instagram.replace('@', '')}</span>
              </div>
            )}
            {tiktok && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                <TikTokIcon size={11} />
                <span>@{tiktok.replace('@', '')}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECCIÓN DE SERVICIOS CON ICONOS DEDICADOS */}
      <div style={{ margin: '8px 0 6px 0' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            marginBottom: '6px'
          }}
        >
          <div style={{ height: '1.5px', background: '#000000', flex: 1 }} />
          <span style={{ fontSize: is80 ? '11px' : '9.5px', fontWeight: '900', letterSpacing: '0.8px' }}>
            NUESTROS SERVICIOS
          </span>
          <div style={{ height: '1.5px', background: '#000000', flex: 1 }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '3.5px' }}>
          {servicios.map((serv, index) => (
            <div
              key={index}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '3px 6px',
                border: '1.5px solid #000000',
                borderRadius: '5px',
                background: '#ffffff'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                <div
                  className="inverted-icon"
                  style={{
                    width: '19px',
                    height: '19px',
                    borderRadius: '3px',
                    background: '#000000',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  {getServiceIcon(serv)}
                </div>
                <span style={{ fontSize: is80 ? '10.5px' : '9px', fontWeight: '800', color: '#000000' }}>
                  {serv}
                </span>
              </div>
              <CheckCircle2 {...thermalIconProps(13)} />
            </div>
          ))}
        </div>
      </div>

      {/* SELLO DE GARANTÍA Y MENSAJE FINAL */}
      <div
        style={{
          border: '1.5px dashed #000000',
          borderRadius: '6px',
          padding: '5px 6px',
          margin: '7px 0 5px 0',
          textAlign: 'center'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            fontWeight: '900',
            fontSize: is80 ? '10.5px' : '9px'
          }}
        >
          <ShieldCheck {...thermalIconProps(14)} />
          <span>CALIDAD Y GARANTÍA 100%</span>
        </div>
        <div style={{ fontSize: is80 ? '9px' : '8px', marginTop: '1px', fontWeight: 700 }}>
          Técnicos calificados y repuestos de alta calidad
        </div>
      </div>

      <div className="tc-center" style={{ fontSize: is80 ? '9.5px' : '8.5px', marginTop: '4px', lineHeight: '1.25' }}>
        <div style={{ fontWeight: '900', fontSize: is80 ? '10.5px' : '9.5px' }}>
          ¡Estamos para servirle!
        </div>
        <div style={{ color: '#000000', fontWeight: 700 }}>
          Conserva esta tarjeta para tus próximas visitas
        </div>
        <div style={{ fontSize: '8px', letterSpacing: '2px', marginTop: '3px', fontWeight: 900 }}>
          ★ ★ ★ ★ ★ ★ ★ ★ ★
        </div>
      </div>
    </div>
  );
}
