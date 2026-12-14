import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { SAIRTECH_LOGO_BASE64 } from '@/lib/LogoBase64';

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
  storeName?: string;
  logoBase64?: string | null;
  nombre_lote?: string;
  numero_caja?: number;
}

export default function Sticker({
  barcodeValue,
  description,
  location,
  type = 'estandar',
  orderNumber,
  clientName,
  technician,
  password,
  device,
  problemDescription,
  storeName,
  logoBase64,
  nombre_lote,
  numero_caja
}: StickerProps) {
  const barcodeRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    // Solo generamos el código de barras si NO es de taller o si se requiere explícitamente
    if (barcodeRef.current && barcodeValue && type !== 'taller') {
      try {
        JsBarcode(barcodeRef.current, barcodeValue, {
          format: 'CODE128',
          displayValue: false,
          width: 1.5,
          height: 25,
          margin: 0,
          lineColor: '#000000',
          background: '#ffffff'
        });
      } catch (e) {
        console.error("JsBarcode error:", e);
      }
    }
  }, [barcodeValue, type]);

  // Logo render function (high contrast for thermal)
  const logoSrc = logoBase64 || SAIRTECH_LOGO_BASE64;
  const effectiveStoreName = storeName || (typeof window !== 'undefined' ? localStorage.getItem('label_company_name') : null) || "SAIRTECH";
  const storeDisplay = effectiveStoreName.toUpperCase();

  const Logo = () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '3px', lineHeight: '1' }}>
      {logoSrc ? (
        <div style={{ backgroundColor: '#ffffff', display: 'flex', alignItems: 'center' }}>
          <img 
            src={logoSrc} 
            alt={storeDisplay} 
            style={{ maxHeight: '13px', maxWidth: '32px', objectFit: 'contain', filter: 'grayscale(100%) contrast(150%)', display: 'block' }} 
          />
        </div>
      ) : null}
      <span style={{ fontSize: '6.5px', fontWeight: 'bold' }}>{storeDisplay}</span>
    </div>
  );

  // Limpiar descripción de corchetes accidentales
  let cleanDesc = description || '';
  if (cleanDesc.startsWith('[') && cleanDesc.endsWith(']')) {
    cleanDesc = cleanDesc.slice(1, -1).trim();
  }

  // Divide el string de la descripción en 2 líneas
  const getDividedDescription = (desc: string) => {
    if (desc.length <= 22) return { line1: desc, line2: '' };
    const breakPoint = desc.lastIndexOf(' ', 22);
    if (breakPoint === -1) {
      return { line1: desc.substring(0, 22), line2: desc.substring(22) };
    }
    return { 
      line1: desc.substring(0, breakPoint), 
      line2: desc.substring(breakPoint + 1) 
    };
  };

  const { line1, line2 } = getDividedDescription(cleanDesc);

  if (type === 'taller') {
    const cleanClient = (clientName || 'CONSUMIDOR FINAL')
      .replace(/^CLIENTE:\s*/i, '')
      .replace(/\bnull\b|\bundefined\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();

    const cleanDevice = (device || description || 'EQUIPO')
      .replace(/^EQ:\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();

    const cleanSymptom = (problemDescription || 'NO SE ESPECIFICÓ SÍNTOMA')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();

    const cleanPass = (password || 'N/A')
      .replace(/PatrÃ³n/gi, 'Patrón')
      .trim();

    return (
      <div
        className="print-label sticker-container"
        style={{
          width: '50mm',
          height: '25mm',
          backgroundColor: '#ffffff',
          color: '#000000',
          padding: '1.5mm 3mm 1.5mm 2mm',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif',
          overflow: 'hidden',
          WebkitFontSmoothing: 'none'
        }}
      >
        {/* FILA 1: MARCA MINIMALISTA + NÚMERO DE ORDEN (ORD) DESTACADO */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            lineHeight: 1
          }}
        >
          <span style={{ fontSize: '6.5px', fontWeight: 800, letterSpacing: '0.3px' }}>
            {storeDisplay}
          </span>
          <span
            style={{
              fontSize: '10.5px',
              fontWeight: 900,
              letterSpacing: '-0.2px',
              fontVariantNumeric: 'tabular-nums'
            }}
          >
            ORD #{orderNumber}
          </span>
        </div>

        {/* FILA 2: MODELO DEL EQUIPO (JERARQUÍA VISUAL ALTA) */}
        <div
          style={{
            fontSize: '9.5px',
            fontWeight: 900,
            lineHeight: 1.05,
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            marginTop: '1px'
          }}
        >
          {cleanDevice}
        </div>

        {/* FILA 3: CLIENTE (👤 NOMBRE + APELLIDO) Y CLAVE/TÉCNICO */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', marginTop: '0.5px' }}>
          <div
            style={{
              fontSize: '7px',
              fontWeight: 800,
              lineHeight: 1.1,
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            👤 {cleanClient}
          </div>
          <div
            style={{
              fontSize: '5.5px',
              fontWeight: 700,
              lineHeight: 1.05,
              display: 'flex',
              justifyContent: 'space-between',
              gap: '4px',
              whiteSpace: 'nowrap',
              overflow: 'hidden'
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              CLAVE: {cleanPass}
            </span>
            <span style={{ flexShrink: 0 }}>TEC: {(technician || 'N/A').toUpperCase()}</span>
          </div>
        </div>

        {/* FILA 4: SÍNTOMA (ALTO PESO VISUAL, SIN BORDES GRUESOS NI FONDOS OSCUROS) */}
        <div
          style={{
            flex: 1,
            marginTop: '1.5px',
            borderTop: '0.5px solid #000000',
            paddingTop: '1.5px',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'flex-start'
          }}
        >
          <div
            style={{
              fontSize: '7.5px',
              fontWeight: 900,
              lineHeight: 1.12,
              textTransform: 'uppercase',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              wordBreak: 'break-word'
            }}
          >
            SÍNTOMA: {cleanSymptom}
          </div>
        </div>
      </div>
    );
  }

  // Estándar y Knijico (Diseño térmico unificado)
  const footerText = type === 'knijico' 
    ? [nombre_lote ? `LOTE: ${nombre_lote.toUpperCase()}` : "", numero_caja ? `CAJA: ${numero_caja}` : ""].filter(Boolean).join("  |  ")
    : (location ? `UBICACIÓN: ${location.toUpperCase()}` : "");

  return (
    <div className="print-label sticker-container" style={{
      width: '50mm',
      height: '25mm',
      backgroundColor: '#fff',
      color: '#000',
      padding: '1.5mm 3.5mm 1.5mm 3mm',
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      fontFamily: 'Arial, sans-serif',
      overflow: 'hidden',
      border: '1px dashed #ccc'
    }}>
      {/* HEADER */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Logo />
          <div style={{ fontSize: '7.5px', fontWeight: 'bold', letterSpacing: '0.2px' }}>
            {barcodeValue}
          </div>
        </div>
        <div style={{ width: '100%', height: '0.5px', backgroundColor: '#b4b4b4', marginTop: '1.5px' }} />
      </div>

      {/* DESCRIPTION (SPLIT IF LONG) */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '1px', lineHeight: '1.15' }}>
        <div style={{ fontSize: '7.5px', fontWeight: 'bold', textAlign: 'center', whiteSpace: 'nowrap', width: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {line1.toUpperCase()}
        </div>
        {line2 && (
          <div style={{ fontSize: '6px', fontWeight: 'bold', textAlign: 'center', whiteSpace: 'nowrap', width: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {line2.toUpperCase()}
          </div>
        )}
      </div>

      {/* BARCODE */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 'auto', marginBottom: '1px' }}>
        <img ref={barcodeRef} style={{ maxHeight: footerText ? '7.5mm' : '8.5mm', width: 'auto', display: 'block' }} />
      </div>

      {/* FOOTER (Sin precios en Knijico) */}
      {footerText && (
        <div style={{ textAlign: 'center', fontSize: '5.5px', fontWeight: 'bold', textTransform: 'uppercase', color: '#333' }}>
          {footerText}
        </div>
      )}
    </div>
  );
}
