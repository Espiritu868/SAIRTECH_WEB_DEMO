import React from "react";
import { getPublicGarantiaData } from "./actions";
import { Shield, Smartphone, Clock, CheckCircle2, XCircle, User, Calendar, MapPin, Phone, AlertTriangle, MessageCircle } from "lucide-react";
import Link from "next/link";

export default async function VerificarGarantiaPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  const data = await getPublicGarantiaData(Number(resolvedParams.id));

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-black/90 flex flex-col items-center justify-center p-4 text-center">
        <Shield size={64} className="text-slate-300 dark:text-slate-700 mb-6" />
        <h1 className="text-2xl font-black text-foreground mb-2">Garantía No Encontrada</h1>
        <p className="text-foreground-muted mb-8 max-w-md">El código escaneado no es válido o la garantía no está registrada en nuestro sistema.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-black/95 flex flex-col font-sans">
      
      {/* HEADER TIPO TARJETA */}
      <div className="bg-[var(--surface)] border-b border-[var(--surface-border)] p-6 text-center shadow-sm relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-amber-500 to-blue-500"></div>
        <h1 className="text-xl font-black text-foreground mb-1 tracking-wider uppercase">{data.tienda}</h1>
        <p className="text-xs font-bold text-foreground-muted tracking-widest">VERIFICACIÓN OFICIAL DE GARANTÍA</p>
      </div>

      <div className="flex-1 max-w-md w-full mx-auto p-4 sm:p-6 space-y-4">
        
        {/* ESTADO PRINCIPAL */}
        <div className={`rounded-2xl border-2 p-6 text-center shadow-lg relative overflow-hidden ${
          data.is_vencida 
            ? 'bg-red-500/10 border-red-500/20 shadow-red-500/10' 
            : 'bg-emerald-500/10 border-emerald-500/20 shadow-emerald-500/10'
        }`}>
          {/* Decorative background circle */}
          <div className={`absolute -top-10 -right-10 w-32 h-32 rounded-full blur-2xl opacity-20 ${data.is_vencida ? 'bg-red-500' : 'bg-emerald-500'}`}></div>
          
          <div className="relative z-10 flex flex-col items-center">
            {data.is_vencida ? (
              <XCircle size={56} className="text-red-500 mb-4 drop-shadow-md" />
            ) : (
              <CheckCircle2 size={56} className="text-emerald-500 mb-4 drop-shadow-md" />
            )}
            
            <h2 className={`text-2xl font-black tracking-tight mb-2 ${data.is_vencida ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {data.is_vencida ? 'GARANTÍA VENCIDA' : 'GARANTÍA VIGENTE'}
            </h2>
            
            {!data.is_vencida ? (
              <p className="text-sm font-bold text-emerald-700/70 dark:text-emerald-400/70">
                Faltan {data.dias_restantes} días para su vencimiento
              </p>
            ) : (
              <p className="text-sm font-bold text-red-700/70 dark:text-red-400/70">
                Su póliza ha expirado
              </p>
            )}
          </div>
        </div>

        {/* DETALLES DEL EQUIPO */}
        <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-2xl p-5 shadow-sm">
          <h3 className="text-xs font-black uppercase text-foreground-muted tracking-wider mb-4 border-b border-[var(--surface-border)] pb-2 flex items-center gap-2">
            <Smartphone size={14} /> Equipo Protegido
          </h3>
          
          <div className="space-y-4">
            <div>
              <p className="text-[10px] font-bold text-foreground-muted uppercase">Modelo</p>
              <p className="text-sm font-semibold text-foreground">{data.producto}</p>
            </div>
            
            <div>
              <p className="text-[10px] font-bold text-foreground-muted uppercase">Identificador (IMEI/Serie)</p>
              <p className="text-lg font-mono font-black text-blue-600 dark:text-blue-400 bg-blue-500/5 py-1 px-3 rounded-lg border border-blue-500/10 inline-block mt-1 tracking-wider">
                {data.imei}
              </p>
            </div>
          </div>
        </div>

        {/* FECHAS */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-2xl p-4 shadow-sm text-center">
            <Calendar size={20} className="mx-auto text-foreground-muted mb-2 opacity-50" />
            <p className="text-[10px] font-bold text-foreground-muted uppercase mb-1">Comprado</p>
            <p className="text-sm font-semibold text-foreground">{data.fecha_compra.toLocaleDateString('es-HN')}</p>
          </div>
          
          <div className="bg-[var(--surface)] border border-[var(--surface-border)] rounded-2xl p-4 shadow-sm text-center">
            <Clock size={20} className="mx-auto text-foreground-muted mb-2 opacity-50" />
            <p className="text-[10px] font-bold text-foreground-muted uppercase mb-1">Vence</p>
            <p className="text-sm font-semibold text-foreground">{data.fecha_vencimiento.toLocaleDateString('es-HN')}</p>
          </div>
        </div>

        {/* INFORMACION DEL TICKET */}
        <div className="bg-slate-100 dark:bg-black/30 border border-[var(--surface-border)] rounded-2xl p-4 flex justify-between items-center text-sm shadow-sm mt-2">
          <div className="flex items-center gap-2 text-foreground-muted font-medium">
            <User size={16} /> Cliente:
          </div>
          <span className="font-bold text-foreground">{data.cliente}</span>
        </div>
        
        <div className="bg-slate-100 dark:bg-black/30 border border-[var(--surface-border)] rounded-2xl p-4 flex justify-between items-center text-sm shadow-sm">
          <div className="flex items-center gap-2 text-foreground-muted font-medium">
            <FileText size={16} /> Ticket #:
          </div>
          <span className="font-bold text-foreground">{data.ticket}</span>
        </div>

      </div>

      {/* CONDICIONES DE GARANTIA */}
      <div className="max-w-md w-full mx-auto p-4 sm:p-6 pt-0">
        <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 rounded-2xl p-5 shadow-sm">
          <h3 className="text-xs font-black uppercase text-amber-800 dark:text-amber-500 tracking-wider mb-3 flex items-center gap-2">
            <AlertTriangle size={14} /> Condiciones de Garantía
          </h3>
          <div className="text-xs text-amber-900/80 dark:text-amber-200/70 space-y-2 whitespace-pre-wrap leading-relaxed font-medium">
            {data.politicas_garantia}
          </div>
        </div>

        {/* BOTON WHATSAPP */}
        <div className="mt-6">
          <a 
            href={`https://wa.me/${data.telefono_tienda?.replace(/\D/g, '').length === 8 ? '504' + data.telefono_tienda?.replace(/\D/g, '') : data.telefono_tienda?.replace(/\D/g, '')}?text=${encodeURIComponent(`Hola, escribo por el ticket #${data.ticket} sobre el equipo ${data.producto}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 w-full py-4 rounded-xl bg-green-500 hover:bg-green-600 text-white font-bold shadow-lg shadow-green-500/20 transition-all active:scale-[0.98]"
          >
            <MessageCircle size={20} />
            Contactar por WhatsApp
          </a>
        </div>
      </div>

      {/* FOOTER */}
      <div className="mt-8 py-6 text-center bg-[var(--surface)] border-t border-[var(--surface-border)]">
        <p className="text-xs font-bold text-foreground-muted uppercase tracking-widest mb-3">Contacto Tienda</p>
        <div className="flex justify-center items-center gap-4 text-foreground text-sm font-medium">
          <span className="flex items-center gap-1.5"><Phone size={14} className="text-blue-500" /> {data.telefono_tienda}</span>
        </div>
        <p className="text-[10px] text-foreground-muted mt-6 opacity-60">Powered by SAIRTECH OS</p>
      </div>

    </div>
  );
}

// Icono faltante
function FileText({ size, className }: { size: number, className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <line x1="10" y1="9" x2="8" y2="9" />
    </svg>
  )
}
