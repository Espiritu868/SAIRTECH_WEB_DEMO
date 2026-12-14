import React, { useEffect, useRef, useState } from 'react';
import {
  Mail,
  KeyRound,
  User,
  Phone,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Lock,
  Calendar
} from 'lucide-react';
import { PaperWidth, getPrintSettings } from '@/lib/PrintService';
import { SAIRTECH_LOGO_BASE64 } from '@/lib/LogoBase64';

const cuentaLogoCache: Record<string, string> = {};

function binarizeCuentaLogo(logoSrc: string): Promise<string> {
  if (!logoSrc) return Promise.resolve('');
  if (cuentaLogoCache[logoSrc]) return Promise.resolve(cuentaLogoCache[logoSrc]);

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
              cuentaLogoCache[logoSrc] = out;
              return resolve(out);
            }
          }
          const out = canvas.toDataURL('image/png');
          cuentaLogoCache[logoSrc] = out;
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

interface CuentaClienteReceiptProps {
  storeName?: string;
  logoBase64?: string | null;
  paperWidth?: PaperWidth;
  direccion?: string;
  telefono?: string;
  fecha?: string;
  cajero?: string;
  cliente: string;
  clienteTelefono?: string;
  clienteIdentidad?: string;
  plataforma: string;
  correo: string;
  password: string;
  pin?: string;
  telefonoRecuperacion?: string;
  correoRecuperacion?: string;
  modeloDispositivo?: string;
  imeiSerie?: string;
  notas?: string;
}

export default function CuentaClienteReceipt({
  storeName = 'SAIRTECH',
  logoBase64,
  paperWidth,
  direccion = '',
  telefono = '',
  fecha = new Date().toLocaleString('es-HN'),
  cajero = 'Atención al Cliente',
  cliente,
  clienteTelefono = '',
  clienteIdentidad = '',
  plataforma = 'Google / Gmail',
  correo,
  password,
  pin = '',
  telefonoRecuperacion = '',
  correoRecuperacion = '',
  modeloDispositivo = '',
  imeiSerie = '',
  notas = ''
}: CuentaClienteReceiptProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const effectiveWidth =
    paperWidth || (typeof window !== 'undefined' ? getPrintSettings().paperWidth : '80mm') || '80mm';
  const is80 = effectiveWidth !== '58mm';

  const rawLogoSrc = logoBase64 || SAIRTECH_LOGO_BASE64;
  const [optimizedLogo, setOptimizedLogo] = useState<string>(
    () => cuentaLogoCache[rawLogoSrc] || rawLogoSrc
  );

  useEffect(() => {
    let active = true;
    if (rawLogoSrc) {
      binarizeCuentaLogo(rawLogoSrc).then((res) => {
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
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', '#000000');
      svg.setAttribute('stroke-width', '2.75');
      svg.setAttribute('shape-rendering', 'crispEdges');
      const shapes = svg.querySelectorAll('path, rect, circle, ellipse, line, polyline, polygon');
      shapes.forEach((shape) => {
        shape.setAttribute('fill', 'none');
        shape.setAttribute('stroke', '#000000');
        shape.setAttribute('stroke-width', '2.75');
        shape.setAttribute('shape-rendering', 'crispEdges');
      });
    });
  });

  return (
    <div ref={containerRef} className="print-ticket cuenta-receipt-container">
      {/* Estilos para impresión térmica 1-bit sin anti-aliasing ni relleno negro en iconos */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
        .cuenta-receipt-container {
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

        .cuenta-receipt-container *,
        .cuenta-receipt-container *::before,
        .cuenta-receipt-container *::after {
          -webkit-font-smoothing: none !important;
          font-smooth: never !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }

        .cuenta-receipt-container img {
          image-rendering: pixelated !important;
          image-rendering: crisp-edges !important;
        }

        .cuenta-receipt-container svg,
        .cuenta-receipt-container svg path,
        .cuenta-receipt-container svg rect,
        .cuenta-receipt-container svg circle,
        .cuenta-receipt-container svg ellipse,
        .cuenta-receipt-container svg line,
        .cuenta-receipt-container svg polyline,
        .cuenta-receipt-container svg polygon {
          fill: none !important;
          stroke: #000000 !important;
          stroke-width: 2.75px !important;
          shape-rendering: crispEdges !important;
        }

        .cr-center { text-align: center; }
        .cr-bold { font-weight: bold; }
        .cr-uppercase { text-transform: uppercase; }

        @media print {
          @page { margin: 0; }
          html, body { width: 100% !important; max-width: 100% !important; margin: 0 !important; padding: 0 !important; background: #ffffff !important; color: #000000 !important; zoom: 1 !important; transform: none !important; box-sizing: border-box !important; -webkit-font-smoothing: none !important; }
          .no-print { display: none !important; }
          .print-ticket,
          .cuenta-receipt-container,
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

      {/* HEADER DE LA EMPRESA */}
      <div className="cr-center" style={{ marginBottom: '6px' }}>
        {optimizedLogo && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '4px' }}>
            <img
              src={optimizedLogo}
              alt={storeName || 'SAIRTECH'}
              height={is80 ? 38 : 28}
              style={{
                height: is80 ? '38px' : '28px',
                maxHeight: is80 ? '40px' : '30px',
                maxWidth: is80 ? '145px' : '105px',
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
            Comprobante Oficial
          </span>
          <Sparkles {...thermalIconProps(13)} />
        </div>

        <div
          style={{
            fontSize: is80 ? '17px' : '14px',
            fontWeight: '900',
            letterSpacing: '0.4px',
            textTransform: 'uppercase',
            lineHeight: '1.15',
            margin: '2px 0'
          }}
        >
          {storeName || 'SAIRTECH'}
        </div>

        {direccion && (
          <div
            style={{
              fontSize: is80 ? '9.5px' : '8.5px',
              fontWeight: 700,
              textTransform: 'uppercase',
              lineHeight: '1.2',
              color: '#000000'
            }}
          >
            {direccion}
          </div>
        )}
        {telefono && (
          <div
            style={{
              fontSize: is80 ? '9.5px' : '8.5px',
              fontWeight: 800,
              marginTop: '1px',
              fontVariantNumeric: 'tabular-nums'
            }}
          >
            TEL: {telefono}
          </div>
        )}

        <div
          style={{
            display: 'inline-block',
            background: '#000000',
            color: '#ffffff',
            padding: '3px 10px',
            borderRadius: '6px',
            fontSize: is80 ? '9.5px' : '8.5px',
            fontWeight: '900',
            letterSpacing: '0.8px',
            marginTop: '4px'
          }}
        >
          CREDENCIALES DE USUARIO
        </div>
      </div>

      {/* DATOS DEL CLIENTE ASOCIADO */}
      <div
        style={{
          border: '1.5px solid #000000',
          borderRadius: '6px',
          padding: is80 ? '6px 8px' : '4px 5px',
          margin: '6px 0',
          background: '#ffffff'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
          <User {...thermalIconProps(14)} />
          <div
            style={{
              fontSize: is80 ? '11.5px' : '10px',
              fontWeight: '900',
              textTransform: 'uppercase'
            }}
          >
            {cliente}
          </div>
        </div>

        {clienteTelefono && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: is80 ? '10.5px' : '9px',
              color: '#000000',
              fontVariantNumeric: 'tabular-nums'
            }}
          >
            <Phone {...thermalIconProps(12)} />
            <span>
              Tel: <strong>{clienteTelefono}</strong>
            </span>
          </div>
        )}

        {clienteIdentidad && (
          <div
            style={{
              fontSize: is80 ? '10px' : '8.5px',
              fontWeight: 700,
              color: '#000000',
              marginLeft: '19px',
              marginTop: '1px',
              fontVariantNumeric: 'tabular-nums'
            }}
          >
            ID: {clienteIdentidad}
          </div>
        )}

        {modeloDispositivo && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: is80 ? '10.5px' : '9px',
              marginTop: '3px',
              paddingTop: '3px',
              borderTop: '1px dotted #000000'
            }}
          >
            <Smartphone {...thermalIconProps(12)} />
            <span>
              Equipo: <strong style={{ textTransform: 'uppercase' }}>{modeloDispositivo}</strong>
            </span>
          </div>
        )}

        {imeiSerie && (
          <div
            style={{
              fontSize: is80 ? '9.5px' : '8.5px',
              fontWeight: 700,
              color: '#000000',
              marginLeft: '18px',
              fontVariantNumeric: 'tabular-nums'
            }}
          >
            IMEI/Serie: {imeiSerie}
          </div>
        )}
      </div>

      {/* RECUADRO DESTACADO DE CREDENCIALES */}
      <div
        style={{
          border: '2px solid #000000',
          borderRadius: '6px',
          padding: is80 ? '8px 9px' : '6px 6px',
          margin: '6px 0',
          background: '#ffffff'
        }}
      >
        <div
          style={{
            fontSize: is80 ? '10px' : '9px',
            fontWeight: '900',
            textTransform: 'uppercase',
            borderBottom: '1.5px dashed #000000',
            paddingBottom: '4px',
            marginBottom: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <span>SERVICIO: {plataforma.toUpperCase()}</span>
          <Lock {...thermalIconProps(13)} />
        </div>

        {/* Correo / Usuario */}
        <div style={{ marginBottom: '8px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: is80 ? '9.5px' : '8.5px',
              color: '#000000',
              marginBottom: '2px'
            }}
          >
            <Mail {...thermalIconProps(13)} />
            <span style={{ fontWeight: '900' }}>CORREO ELECTRÓNICO / USUARIO:</span>
          </div>
          <div
            style={{
              fontSize: is80 ? '13px' : '11px',
              fontWeight: '900',
              color: '#000000',
              background: '#ffffff',
              wordBreak: 'break-all',
              padding: '4px 6px',
              border: '2px solid #000000',
              borderRadius: '4px',
              lineHeight: '1.25'
            }}
          >
            {correo}
          </div>
        </div>

        {/* Contraseña */}
        <div style={{ marginBottom: '6px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: is80 ? '9.5px' : '8.5px',
              color: '#000000',
              marginBottom: '2px'
            }}
          >
            <KeyRound {...thermalIconProps(13)} />
            <span style={{ fontWeight: '900' }}>CONTRASEÑA:</span>
          </div>
          <div
            style={{
              fontSize: is80 ? '14px' : '12px',
              fontWeight: '900',
              letterSpacing: '0.8px',
              color: '#000000',
              background: '#ffffff',
              wordBreak: 'break-all',
              padding: '4px 6px',
              border: '2px solid #000000',
              borderRadius: '4px',
              lineHeight: '1.25'
            }}
          >
            {password}
          </div>
        </div>

        {/* PIN de desbloqueo */}
        {pin && (
          <div
            style={{
              marginTop: '5px',
              paddingTop: '4px',
              borderTop: '1px dotted #000000',
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: is80 ? '10.5px' : '9px',
              fontVariantNumeric: 'tabular-nums'
            }}
          >
            <span style={{ fontWeight: '800' }}>PIN de Acceso:</span>
            <span style={{ fontWeight: '900', fontSize: is80 ? '12px' : '10.5px' }}>{pin}</span>
          </div>
        )}

        {/* Teléfono de Recuperación */}
        {telefonoRecuperacion && (
          <div
            style={{
              marginTop: '3px',
              fontSize: is80 ? '10px' : '8.5px',
              display: 'flex',
              justifyContent: 'space-between',
              fontVariantNumeric: 'tabular-nums'
            }}
          >
            <span style={{ color: '#000000', fontWeight: 700 }}>Tel. Recuperación:</span>
            <span style={{ fontWeight: '900' }}>{telefonoRecuperacion}</span>
          </div>
        )}

        {/* Correo de Recuperación */}
        {correoRecuperacion && (
          <div style={{ marginTop: '3px', fontSize: is80 ? '9.5px' : '8.5px' }}>
            <span style={{ color: '#000000', fontWeight: 700 }}>Recuperación: </span>
            <span style={{ fontWeight: '800', wordBreak: 'break-all' }}>{correoRecuperacion}</span>
          </div>
        )}
      </div>

      {notas && (
        <div
          style={{
            fontSize: is80 ? '9.5px' : '8.5px',
            padding: '3px 5px',
            marginBottom: '4px',
            fontWeight: 700,
            borderLeft: '2.5px solid #000000'
          }}
        >
          <strong>Nota:</strong> {notas}
        </div>
      )}

      {/* ADVERTENCIA DE SEGURIDAD CON ICONO */}
      <div
        style={{
          border: '1.5px dashed #000000',
          borderRadius: '6px',
          padding: '5px 6px',
          margin: '6px 0',
          lineHeight: '1.25'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            fontWeight: '900',
            fontSize: is80 ? '10px' : '9px',
            marginBottom: '2px'
          }}
        >
          <ShieldAlert {...thermalIconProps(14)} />
          <span>AVISO DE SEGURIDAD</span>
        </div>
        <div style={{ fontSize: is80 ? '9px' : '8px', textAlign: 'center', color: '#000000', fontWeight: 700 }}>
          Guarde este comprobante en un lugar seguro. No comparta su contraseña con personas no
          autorizadas.
        </div>
      </div>

      {/* FECHA Y ATENCIÓN */}
      <div
        style={{
          fontSize: is80 ? '9.5px' : '8.5px',
          padding: '3px 2px',
          borderTop: '1.5px solid #000000',
          marginTop: '6px',
          display: 'flex',
          justifyContent: 'space-between',
          fontVariantNumeric: 'tabular-nums'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '3px', fontWeight: 700 }}>
          <Calendar {...thermalIconProps(11)} />
          <span>{fecha}</span>
        </div>
        <div style={{ fontWeight: 700 }}>
          <span>
            Por: <strong>{cajero}</strong>
          </span>
        </div>
      </div>

      <div className="cr-center" style={{ fontSize: is80 ? '10px' : '9px', marginTop: '4px', fontWeight: '900' }}>
        ¡Gracias por su confianza!
      </div>

      <div
        className="cr-center"
        style={{
          fontSize: is80 ? '8.5px' : '7.5px',
          marginTop: '6px',
          paddingTop: '3px',
          borderTop: '1px dotted #000000',
          fontWeight: 800
        }}
      >
        Software por OrionSys
      </div>
    </div>
  );
}
