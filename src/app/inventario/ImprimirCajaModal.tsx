"use client";

import React, { useState, useEffect } from "react";
import { Printer, X, Archive, Layers, Box } from "lucide-react";
import { getPrintSettings, printLabelSilent } from "@/lib/PrintService";
import { generateBoxLabelPDFBase64 } from "./LabelGenerator";

interface ImprimirCajaModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultLote?: string;
  defaultCaja?: string;
}

export default function ImprimirCajaModal({
  isOpen,
  onClose,
  defaultLote = "",
  defaultCaja = ""
}: ImprimirCajaModalProps) {
  const [lote, setLote] = useState(defaultLote);
  const [caja, setCaja] = useState(defaultCaja);
  const [copies, setCopies] = useState(1);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (defaultLote) {
        const cleaned = defaultLote.replace(/^(lote|l)\s*[-#:]?\s*/i, "").trim();
        setLote(cleaned);
      }
      if (defaultCaja) {
        const cleaned = defaultCaja.replace(/^(caja|c)\s*[-#:]?\s*/i, "").trim();
        setCaja(cleaned);
      }
      setCopies(1);
    }
  }, [isOpen, defaultLote, defaultCaja]);

  if (!isOpen) return null;

  const cleanLote =
    lote
      .trim()
      .replace(/^(lote|l)\s*[-#:]?\s*/i, "")
      .trim() || "8";
  const cleanCaja =
    caja
      .trim()
      .replace(/^(caja|c)\s*[-#:]?\s*/i, "")
      .trim() || "1";

  const previewCode = `L${cleanLote.toUpperCase()} - C${cleanCaja.toUpperCase()}`;

  const handlePrint = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!lote.trim() || !caja.trim()) {
      alert("Por favor ingrese el Número de Lote y el Número de Caja.");
      return;
    }

    const settings = getPrintSettings();
    if (!settings.stickerPrinter) {
      alert(
        "No has configurado una impresora de etiquetas (Stickers) en la Central de Impresiones."
      );
      return;
    }

    setPrinting(true);
    try {
      const base64PDF = await generateBoxLabelPDFBase64(lote, caja);
      const validCopies = Math.max(1, Number(copies) || 1);
      const success = await printLabelSilent(
        settings.stickerPrinter,
        base64PDF,
        validCopies
      );

      if (success) {
        onClose();
      } else {
        alert("No se pudo enviar la carátula a la impresora térmica. Verifique QZ Tray.");
      }
    } catch (err) {
      console.error("Error imprimiendo carátula de caja:", err);
      alert("Ocurrió un error al generar o imprimir la etiqueta de caja.");
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-md rounded-2xl border border-[var(--surface-border)] bg-white dark:bg-slate-900 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-4 border-b border-[var(--surface-border)] flex items-center justify-between bg-slate-50 dark:bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
              <Archive size={20} />
            </div>
            <div>
              <h2 className="text-lg font-black text-foreground">
                Imprimir Carátula de Caja
              </h2>
              <p className="text-xs text-foreground-muted">
                Etiqueta térmica de alta visibilidad (5x3 cm)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-foreground-muted hover:text-foreground hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handlePrint} className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Layers size={14} className="text-amber-500" />
                Número de Lote *
              </label>
              <input
                type="text"
                autoFocus
                required
                value={lote}
                onChange={(e) => setLote(e.target.value.toUpperCase())}
                placeholder="Ej: 8"
                className="w-full bg-slate-50 dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-lg font-black text-foreground focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all text-center font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-foreground-muted uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Box size={14} className="text-cyan-500" />
                Número de Caja *
              </label>
              <input
                type="text"
                required
                value={caja}
                onChange={(e) => setCaja(e.target.value.toUpperCase())}
                placeholder="Ej: 1"
                className="w-full bg-slate-50 dark:bg-black/50 border border-[var(--surface-border)] rounded-xl px-4 py-3 text-lg font-black text-foreground focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 transition-all text-center font-mono"
              />
            </div>
          </div>

          {/* Copias */}
          <div className="flex items-center justify-between bg-slate-50 dark:bg-black/30 px-4 py-2.5 rounded-xl border border-[var(--surface-border)]">
            <span className="text-xs font-bold text-foreground-muted uppercase tracking-wider">
              Cantidad de Copias:
            </span>
            <input
              type="number"
              min={1}
              max={20}
              value={copies}
              onChange={(e) => setCopies(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-20 bg-white dark:bg-slate-800 border border-[var(--surface-border)] rounded-lg px-3 py-1 text-center font-black text-sm text-foreground focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Previsualización Realista 5x3 cm */}
          <div>
            <p className="text-[11px] font-bold text-foreground-muted uppercase tracking-wider mb-2 text-center">
              Vista Previa del Sticker
            </p>
            <div className="bg-slate-200 dark:bg-slate-800/80 p-4 rounded-xl flex justify-center items-center shadow-inner">
              <div
                style={{
                  width: "50mm",
                  height: "25mm",
                  backgroundColor: "#ffffff",
                  color: "#000000",
                  padding: "1mm 1.5mm",
                  boxSizing: "border-box",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontFamily: "system-ui, -apple-system, Arial, sans-serif",
                  borderRadius: "4px",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.18)",
                  overflow: "hidden"
                }}
              >
                <div
                  style={{
                    width: "100%",
                    textAlign: "center",
                    fontSize: "6.5px",
                    fontWeight: 900,
                    letterSpacing: "0.4px",
                    borderBottom: "1px solid #000000",
                    paddingBottom: "1.5px",
                    lineHeight: 1
                  }}
                >
                  SAIRTECH - ALMACÉN
                </div>
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: "100%",
                    fontSize: previewCode.length > 8 ? "38px" : "48px",
                    fontWeight: 900,
                    letterSpacing: "-1.5px",
                    lineHeight: 0.9,
                    whiteSpace: "nowrap",
                    transform: previewCode.length > 7 ? "scaleX(0.72)" : "scaleX(0.82)",
                    transformOrigin: "center center"
                  }}
                >
                  {previewCode}
                </div>
              </div>
            </div>
          </div>

          {/* Botones de Acción */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={printing}
              className="flex-1 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground font-bold text-sm transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={printing || !lote.trim() || !caja.trim()}
              className="flex-1 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 disabled:opacity-50 text-white font-black text-sm shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              <Printer size={18} />
              <span>{printing ? "Imprimiendo..." : "Imprimir"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

