"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import {
  Barcode,
  Pause,
  Play,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Smartphone,
  Send,
  History,
  Wifi,
  Volume2,
  VolumeX,
  RefreshCw,
} from "lucide-react";
import {
  enviarEscaneoMovil,
  consultarResultadosEscaneos,
  limpiarSesionEscaneoMovil,
  solicitarReconexionMovil,
  EstadoResultadoEscaneo,
} from "./actions";

type EstadoVisualEscaneo = EstadoResultadoEscaneo | "ERROR_RED" | "SIN_RESPUESTA";

interface ScanHistoryItem {
  localId: string;
  dbId?: number;
  codigo: string;
  hora: string;
  createdAt: number;
  estado: EstadoVisualEscaneo;
  mensaje: string;
}

export default function EscanerMovilClient() {
  const searchParams = useSearchParams();
  const sessionId = (searchParams.get("s") || "").trim();

  const [cameraReady, setCameraReady] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [cameraError, setCameraError] = useState<string>("");

  // Control de sonido (Web Audio API para iOS y Android)
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef<boolean>(true);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Tarjeta principal de veredicto
  const [currentScan, setCurrentScan] = useState<ScanHistoryItem | null>(null);
  const [flashColor, setFlashColor] = useState<"none" | "green" | "amber" | "red">("none");

  const [totalEnviados, setTotalEnviados] = useState(0);
  const [recentScans, setRecentScans] = useState<ScanHistoryItem[]>([]);
  const [manualCode, setManualCode] = useState("");
  const [sendingManual, setSendingManual] = useState(false);

  // Handshake de Reconexión (Celular -> Laptop)
  const [reconnectPingId, setReconnectPingId] = useState<number | null>(null);
  const [isWaitingReconnect, setIsWaitingReconnect] = useState<boolean>(false);
  const reconnectStartedAtRef = useRef<number>(0);

  const scannerRef = useRef<any>(null);
  const isMountedRef = useRef<boolean>(true);
  const isPausedRef = useRef<boolean>(false);

  // Cooldown por Código (Map<codigoUpperCase, timestamp>) -> 2,000 ms (2 segundos) por cada código individual
  const codeCooldownMapRef = useRef<Map<string, number>>(new Map());
  const lastAnyFrameTimeRef = useRef<number>(0);
  const flashTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const notifiedVerdictIdsRef = useRef<Set<number>>(new Set());

  // Inicializar o reanudar AudioContext (desbloqueo para Safari iOS en primera interacción táctil)
  const ensureAudioContextUnlocked = useCallback(() => {
    try {
      if (typeof window === "undefined") return null;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  // Listener global para desbloquear AudioContext en el primer toque del usuario en iOS Safari
  useEffect(() => {
    const handleFirstTouch = () => {
      ensureAudioContextUnlocked();
    };
    window.addEventListener("touchstart", handleFirstTouch, { passive: true });
    window.addEventListener("click", handleFirstTouch, { passive: true });
    return () => {
      window.removeEventListener("touchstart", handleFirstTouch);
      window.removeEventListener("click", handleFirstTouch);
    };
  }, [ensureAudioContextUnlocked]);

  // Síntesis de sonido con Web Audio API directamente en el celular al recibir veredicto
  const playMobileBeep = useCallback(
    (estado: EstadoResultadoEscaneo) => {
      if (!soundEnabledRef.current) return;
      try {
        const ctx = ensureAudioContextUnlocked();
        if (!ctx) return;

        if (estado === "OK") {
          // Pitido agudo corto (880Hz, 90ms)
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          gain.gain.setValueAtTime(0.18, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
          osc.start(ctx.currentTime);
          osc.stop(ctx.currentTime + 0.09);
        } else if (estado === "EXCEDIDO") {
          // Doble pitido de advertencia (660Hz x2)
          const playTone = (startTime: number, duration: number) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "triangle";
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.setValueAtTime(660, startTime);
            gain.gain.setValueAtTime(0.24, startTime);
            gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
            osc.start(startTime);
            osc.stop(startTime + duration);
          };
          playTone(ctx.currentTime, 0.085);
          playTone(ctx.currentTime + 0.125, 0.11);
        } else if (estado === "NO_ENCONTRADO") {
          // Tono grave de error (240Hz, 220ms)
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sawtooth";
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.setValueAtTime(240, ctx.currentTime);
          gain.gain.setValueAtTime(0.24, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
          osc.start(ctx.currentTime);
          osc.stop(ctx.currentTime + 0.22);
        }
      } catch {
        // Ignorar si el navegador bloquea AudioContext
      }
    },
    [ensureAudioContextUnlocked]
  );

  const handleToggleSound = () => {
    const nextState = !soundEnabled;
    setSoundEnabled(nextState);
    soundEnabledRef.current = nextState;
    if (nextState) {
      ensureAudioContextUnlocked();
      // Pequeño tono de confirmación al activar sonido
      setTimeout(() => playMobileBeep("OK"), 30);
    }
  };

  const triggerScreenFlash = useCallback((color: "green" | "amber" | "red") => {
    setFlashColor(color);
    if (flashTimeoutRef.current) {
      clearTimeout(flashTimeoutRef.current);
    }
    flashTimeoutRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        setFlashColor("none");
      }
    }, 850);
  }, []);

  const vibrateByVerdict = useCallback((estado: EstadoResultadoEscaneo) => {
    try {
      if (typeof navigator === "undefined" || !navigator.vibrate) return;
      if (estado === "OK") {
        navigator.vibrate(75);
      } else if (estado === "EXCEDIDO") {
        navigator.vibrate([90, 60, 120]);
      } else if (estado === "NO_ENCONTRADO") {
        navigator.vibrate(320);
      }
    } catch {}
  }, []);

  const procesarCodigoDetectado = useCallback(
    async (rawCode: string, isManual = false) => {
      if (!sessionId) return;
      if (!isManual && isPausedRef.current) return;

      const code = (rawCode || "").trim();
      if (!code) return;

      const codeKey = code.toUpperCase();
      const now = Date.now();

      if (!isManual) {
        // 1. Verificar Map de Cooldown por Código: Bloquear durante 2 segundos (2000ms) cualquier código ya leído
        const lastSeenForThisCode = codeCooldownMapRef.current.get(codeKey) || 0;
        if (lastSeenForThisCode > 0 && now - lastSeenForThisCode < 2000) {
          return;
        }

        // 2. Micro-cooldown global entre frames consecutivos de cámara (300ms)
        if (lastAnyFrameTimeRef.current > 0 && now - lastAnyFrameTimeRef.current < 300) {
          return;
        }
      }

      // Registrar inmediatamente en el Map síncrono antes del await de red
      codeCooldownMapRef.current.set(codeKey, now);
      lastAnyFrameTimeRef.current = now;

      if (codeCooldownMapRef.current.size > 50) {
        for (const [k, ts] of codeCooldownMapRef.current.entries()) {
          if (now - ts > 10000) {
            codeCooldownMapRef.current.delete(k);
          }
        }
      }

      try {
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(35);
        }
      } catch {}

      const horaActual = new Date().toLocaleTimeString("es-HN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      const localId = `${now}-${Math.random().toString(36).substring(2, 6)}`;
      const initialItem: ScanHistoryItem = {
        localId,
        codigo: codeKey,
        hora: horaActual,
        createdAt: now,
        estado: "PENDIENTE",
        mensaje: "⏳ Esperando PC...",
      };

      setCurrentScan(initialItem);
      setRecentScans((prev) => [initialItem, ...prev.slice(0, 5)]);

      const res = await enviarEscaneoMovil(sessionId, codeKey);

      if (!isMountedRef.current) return;

      if (res.success && res.id) {
        setTotalEnviados((prev) => prev + 1);
        const dbId = Number(res.id);
        setCurrentScan((prev) =>
          prev && prev.localId === localId ? { ...prev, dbId } : prev
        );
        setRecentScans((prev) =>
          prev.map((item) => (item.localId === localId ? { ...item, dbId } : item))
        );
      } else {
        const errItem: ScanHistoryItem = {
          ...initialItem,
          estado: "ERROR_RED",
          mensaje: "Error de conexión al enviar a la PC",
        };
        setCurrentScan((prev) => (prev && prev.localId === localId ? errItem : prev));
        setRecentScans((prev) =>
          prev.map((item) => (item.localId === localId ? errItem : item))
        );
        triggerScreenFlash("red");
        playMobileBeep("NO_ENCONTRADO");
      }
    },
    [sessionId, triggerScreenFlash, playMobileBeep]
  );

  // Polling corto cada 600ms SOLO mientras existan envíos en estado 'PENDIENTE' + Timeout de 10 segundos
  useEffect(() => {
    const hasPending = recentScans.some((item) => item.estado === "PENDIENTE");
    if (!hasPending) return;

    let isChecking = false;
    const interval = setInterval(async () => {
      if (isChecking) return;
      isChecking = true;
      try {
        const now = Date.now();

        // 1. Verificar si algún envío en 'PENDIENTE' superó los 10 segundos (10,000 ms) sin respuesta de la PC
        const expiredLocalIds = new Set(
          recentScans
            .filter((item) => item.estado === "PENDIENTE" && now - item.createdAt >= 10000)
            .map((item) => item.localId)
        );

        if (expiredLocalIds.size > 0) {
          setRecentScans((prev) =>
            prev.map((item) =>
              expiredLocalIds.has(item.localId)
                ? {
                    ...item,
                    estado: "SIN_RESPUESTA",
                    mensaje: "⚠️ Sin respuesta de la PC",
                  }
                : item
            )
          );
          setCurrentScan((prev) =>
            prev && expiredLocalIds.has(prev.localId)
              ? {
                  ...prev,
                  estado: "SIN_RESPUESTA",
                  mensaje: "⚠️ Sin respuesta de la PC",
                }
              : prev
          );
        }

        // 2. Consultar únicamente los IDs que siguen vigentes (< 10 segundos)
        const activePendingItems = recentScans.filter(
          (item) =>
            item.estado === "PENDIENTE" &&
            !expiredLocalIds.has(item.localId) &&
            typeof item.dbId === "number" &&
            now - item.createdAt < 10000
        );

        if (activePendingItems.length === 0) return;

        const idsToQuery = activePendingItems.map((i) => i.dbId!);
        const res = await consultarResultadosEscaneos(idsToQuery);
        if (!isMountedRef.current || !res.success || !Array.isArray(res.resultados)) return;

        const resueltos = res.resultados.filter((r) => r.estado_resultado !== "PENDIENTE");
        if (resueltos.length === 0) return;

        const mapResueltos = new Map(resueltos.map((r) => [r.id, r]));

        // Disparar sonido (Web Audio API), vibración y destello para los nuevos veredictos recibidos
        for (const r of resueltos) {
          if (!notifiedVerdictIdsRef.current.has(r.id)) {
            notifiedVerdictIdsRef.current.add(r.id);
            playMobileBeep(r.estado_resultado);
            vibrateByVerdict(r.estado_resultado);
            if (r.estado_resultado === "OK") {
              triggerScreenFlash("green");
            } else if (r.estado_resultado === "EXCEDIDO") {
              triggerScreenFlash("amber");
            } else if (r.estado_resultado === "NO_ENCONTRADO") {
              triggerScreenFlash("red");
            }
          }
        }

        setRecentScans((prev) =>
          prev.map((item) => {
            if (!item.dbId || !mapResueltos.has(item.dbId)) return item;
            const found = mapResueltos.get(item.dbId)!;
            return {
              ...item,
              estado: found.estado_resultado,
              mensaje:
                found.mensaje_resultado ||
                (found.estado_resultado === "OK"
                  ? "Confirmado en vitrina"
                  : found.estado_resultado === "EXCEDIDO"
                  ? "Stock excedido"
                  : "No existe en esta vitrina"),
            };
          })
        );

        setCurrentScan((prev) => {
          if (!prev || !prev.dbId || !mapResueltos.has(prev.dbId)) return prev;
          const found = mapResueltos.get(prev.dbId)!;
          return {
            ...prev,
            estado: found.estado_resultado,
            mensaje:
              found.mensaje_resultado ||
              (found.estado_resultado === "OK"
                ? "Confirmado en vitrina"
                : found.estado_resultado === "EXCEDIDO"
                ? "Stock excedido"
                : "No existe en esta vitrina"),
          };
        });
      } catch {
        // Silencioso en caso de micro-corte
      } finally {
        isChecking = false;
      }
    }, 600);

    return () => clearInterval(interval);
  }, [recentScans, triggerScreenFlash, vibrateByVerdict, playMobileBeep]);

  // Inicialización de cámara trasera y limpieza automática >24h al montar
  useEffect(() => {
    isMountedRef.current = true;
    if (!sessionId) return;

    // Limpieza ligera en segundo plano de registros de más de 24 horas
    limpiarSesionEscaneoMovil().catch(() => {});

    let html5QrCodeInstance: any = null;

    const iniciarCamara = async () => {
      try {
        setCameraError("");
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");

        if (!isMountedRef.current) return;

        const formatsToSupport = [
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.QR_CODE,
        ];

        html5QrCodeInstance = new Html5Qrcode("mobile-qr-reader", {
          formatsToSupport,
          verbose: false,
        });
        scannerRef.current = html5QrCodeInstance;

        await html5QrCodeInstance.start(
          { facingMode: "environment" },
          {
            fps: 15,
            qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
              const width = Math.min(Math.floor(viewfinderWidth * 0.82), 310);
              const height = Math.min(Math.floor(viewfinderHeight * 0.52), 130);
              return { width: Math.max(width, 180), height: Math.max(height, 85) };
            },
            aspectRatio: 1.6,
          },
          (decodedText: string) => {
            procesarCodigoDetectado(decodedText, false);
          },
          () => {}
        );

        if (isMountedRef.current) {
          setCameraReady(true);
          setIsPaused(false);
          isPausedRef.current = false;
        }
      } catch (err: any) {
        console.error("Error al iniciar cámara móvil:", err);
        if (isMountedRef.current) {
          const msg = err?.message || String(err);
          setCameraError(
            "No se pudo abrir la cámara trasera. Verifica los permisos o usa el campo manual. (" +
              msg +
              ")"
          );
        }
      }
    };

    iniciarCamara();

    return () => {
      isMountedRef.current = false;
      if (flashTimeoutRef.current) {
        clearTimeout(flashTimeoutRef.current);
      }
      if (html5QrCodeInstance) {
        try {
          const state = html5QrCodeInstance.getState?.();
          if (state === 2 || state === 3) {
            html5QrCodeInstance
              .stop()
              .then(() => html5QrCodeInstance.clear())
              .catch(() => {});
          } else {
            html5QrCodeInstance.clear?.();
          }
        } catch {}
      }
    };
  }, [sessionId, procesarCodigoDetectado]);

  const handleTogglePause = () => {
    ensureAudioContextUnlocked();
    const scanner = scannerRef.current;
    if (!scanner || !cameraReady) return;

    try {
      if (!isPaused) {
        scanner.pause(true);
        isPausedRef.current = true;
        setIsPaused(true);
      } else {
        scanner.resume();
        isPausedRef.current = false;
        setIsPaused(false);
      }
    } catch {
      isPausedRef.current = !isPaused;
      setIsPaused(!isPaused);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    ensureAudioContextUnlocked();
    if (!manualCode.trim() || sendingManual) return;
    setSendingManual(true);
    await procesarCodigoDetectado(manualCode.trim(), true);
    setManualCode("");
    setSendingManual(false);
  };

  // Solicitar Reconexión a la PC (Handshake tipo Bluetooth)
  const handleSolicitarReconexion = async () => {
    if (!sessionId || isWaitingReconnect) return;
    ensureAudioContextUnlocked();
    setIsWaitingReconnect(true);

    const now = Date.now();
    const horaActual = new Date().toLocaleTimeString("es-HN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    setCurrentScan({
      localId: `ping-${now}`,
      codigo: sessionId,
      hora: horaActual,
      createdAt: now,
      estado: "PENDIENTE",
      mensaje: "⏳ Esperando que acepten en la PC...",
    });

    const res = await solicitarReconexionMovil(sessionId);
    if (!isMountedRef.current) return;

    if (res.success && res.id) {
      reconnectStartedAtRef.current = Date.now();
      setReconnectPingId(Number(res.id));
    } else {
      setIsWaitingReconnect(false);
      setCurrentScan({
        localId: `ping-err-${now}`,
        codigo: sessionId,
        hora: horaActual,
        createdAt: now,
        estado: "ERROR_RED",
        mensaje: res.error || "No se pudo enviar la solicitud a la PC",
      });
      triggerScreenFlash("red");
      playMobileBeep("NO_ENCONTRADO");
    }
  };

  // Polling de respuesta para el Handshake de Reconexión
  useEffect(() => {
    if (!reconnectPingId || !isWaitingReconnect) return;

    let checking = false;
    const interval = setInterval(async () => {
      if (checking) return;
      checking = true;
      try {
        const elapsed = Date.now() - reconnectStartedAtRef.current;
        if (elapsed >= 45000) {
          setIsWaitingReconnect(false);
          setReconnectPingId(null);
          setCurrentScan({
            localId: `ping-timeout-${Date.now()}`,
            codigo: sessionId,
            hora: new Date().toLocaleTimeString("es-HN", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            }),
            createdAt: Date.now(),
            estado: "SIN_RESPUESTA",
            mensaje: "⚠️ Nadie aceptó en la PC (Tiempo agotado)",
          });
          return;
        }

        const res = await consultarResultadosEscaneos([reconnectPingId]);
        if (!isMountedRef.current || !res.success || !res.resultados?.length) return;

        const pingRow = res.resultados[0];
        if (pingRow.estado_resultado === "PENDIENTE") return;

        setIsWaitingReconnect(false);
        setReconnectPingId(null);

        const horaActual = new Date().toLocaleTimeString("es-HN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });

        if (pingRow.estado_resultado === "OK") {
          playMobileBeep("OK");
          vibrateByVerdict("OK");
          triggerScreenFlash("green");

          setCurrentScan({
            localId: `ping-ok-${Date.now()}`,
            codigo: sessionId,
            hora: horaActual,
            createdAt: Date.now(),
            estado: "OK",
            mensaje: "✅ ¡Conectado a la PC!",
          });

          // Limpiar avisos previos de desconexión en el historial
          setRecentScans((prev) =>
            prev.filter((item) => item.estado !== "SIN_RESPUESTA")
          );
        } else {
          playMobileBeep("NO_ENCONTRADO");
          vibrateByVerdict("NO_ENCONTRADO");
          triggerScreenFlash("red");

          setCurrentScan({
            localId: `ping-rej-${Date.now()}`,
            codigo: sessionId,
            hora: horaActual,
            createdAt: Date.now(),
            estado: "NO_ENCONTRADO",
            mensaje: "❌ Conexión rechazada en la PC",
          });
        }
      } catch {
        // Silencioso
      } finally {
        checking = false;
      }
    }, 650);

    return () => clearInterval(interval);
  }, [reconnectPingId, isWaitingReconnect, sessionId, playMobileBeep, vibrateByVerdict, triggerScreenFlash]);

  if (!sessionId) {
    return (
      <div className="h-[100dvh] bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mb-3">
          <AlertTriangle size={28} />
        </div>
        <h1 className="text-lg font-black mb-1">Sesión de Escáner Inválida</h1>
        <p className="text-xs text-slate-400 max-w-xs">
          Escanea nuevamente el código QR desde el módulo de Auditoría en tu computadora.
        </p>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden bg-slate-950 text-white flex flex-col justify-between p-3 select-none relative">
      {/* Destello Full-Screen según el Veredicto Real de la PC */}
      <div
        className={`pointer-events-none fixed inset-0 z-40 transition-opacity duration-200 ${
          flashColor === "green"
            ? "opacity-100 bg-emerald-500/25 ring-8 ring-inset ring-emerald-400"
            : flashColor === "amber"
            ? "opacity-100 bg-amber-500/25 ring-8 ring-inset ring-amber-400"
            : flashColor === "red"
            ? "opacity-100 bg-rose-500/30 ring-8 ring-inset ring-rose-500"
            : "opacity-0"
        }`}
      />

      {/* Bloque Superior: Cabecera + Visor Compacto + Veredicto en Vivo + Controles */}
      <div className="z-10 flex flex-col gap-2 min-h-0">
        {/* 1. Cabecera Compacta con Botón de Sonido */}
        <div className="flex items-center justify-between bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2 shadow-md shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Smartphone size={16} />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-xs font-black tracking-wide text-white">Escáner Auditoría</h1>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  <Wifi size={9} /> {sessionId}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Botón Discreto de Reconectar en Barra Superior */}
            <button
              type="button"
              onClick={handleSolicitarReconexion}
              disabled={isWaitingReconnect}
              className="px-2 py-1 rounded-lg border border-purple-500/40 bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 text-[10px] font-bold flex items-center gap-1 transition-colors disabled:opacity-50"
              title="Solicitar reconexión con la computadora"
            >
              <RefreshCw size={12} className={isWaitingReconnect ? "animate-spin" : ""} />
              <span>Reconectar</span>
            </button>

            {/* Botón Compacto de Silenciar / Activar Sonido */}
            <button
              type="button"
              onClick={handleToggleSound}
              className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-colors ${
                soundEnabled
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                  : "bg-slate-800 border-slate-700 text-slate-400"
              }`}
              title={soundEnabled ? "Silenciar pitidos" : "Activar pitidos"}
            >
              {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
              <span>{soundEnabled ? "Sonido" : "Mudo"}</span>
            </button>

            <div className="flex items-center gap-1 bg-slate-950/80 border border-slate-800 px-2 py-1 rounded-lg">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Leídos:
              </span>
              <span className="text-sm font-black text-emerald-400 font-mono">{totalEnviados}</span>
            </div>
          </div>
        </div>

        {/* 2. Visor de Cámara Compacto (Máximo 34vh para evitar scroll) */}
        <div className="relative w-full max-h-[34vh] h-[32vh] rounded-xl overflow-hidden bg-black border border-slate-800 shadow-lg flex items-center justify-center shrink-0 [&_video]:max-h-[34vh] [&_video]:w-full [&_video]:object-cover">
          <div id="mobile-qr-reader" className="w-full h-full overflow-hidden" />

          {!cameraReady && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 p-4 text-center">
              <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mb-2" />
              <p className="text-xs font-bold text-slate-300">Activando cámara trasera...</p>
            </div>
          )}

          {isPaused && cameraReady && (
            <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center p-4 text-center z-20">
              <Pause size={34} className="text-amber-400 mb-1 animate-pulse" />
              <p className="text-sm font-black text-white">Cámara en Pausa</p>
              <p className="text-[11px] text-slate-400">
                Toca &ldquo;Reanudar Cámara&rdquo; abajo para seguir
              </p>
            </div>
          )}

          {cameraError && (
            <div className="p-4 text-center space-y-1 max-w-xs">
              <AlertTriangle size={28} className="text-amber-400 mx-auto" />
              <p className="text-[11px] font-bold text-amber-300 leading-tight">{cameraError}</p>
            </div>
          )}
        </div>

        {/* 3. Tarjeta de Veredicto Real desde la PC */}
        <div
          className={`rounded-xl px-3.5 py-2.5 border-2 transition-all duration-200 flex items-center justify-between shrink-0 ${
            !currentScan
              ? "bg-slate-900/70 border-slate-800 text-slate-400"
              : currentScan.estado === "PENDIENTE"
              ? "bg-blue-950/60 border-blue-500/50 text-blue-200 animate-pulse"
              : currentScan.estado === "OK"
              ? "bg-emerald-500 text-slate-950 border-emerald-300 shadow-[0_0_25px_rgba(16,185,129,0.45)]"
              : currentScan.estado === "EXCEDIDO"
              ? "bg-amber-400 text-slate-950 border-amber-200 shadow-[0_0_25px_rgba(245,158,11,0.5)]"
              : currentScan.estado === "SIN_RESPUESTA"
              ? "bg-slate-800 text-amber-300 border-amber-500/60"
              : "bg-rose-600 text-white border-rose-400 shadow-[0_0_25px_rgba(225,29,72,0.5)]"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {!currentScan ? (
              <Barcode size={22} className="text-slate-600 shrink-0" />
            ) : currentScan.estado === "PENDIENTE" ? (
              <Clock size={22} className="text-blue-400 animate-spin shrink-0" />
            ) : currentScan.estado === "OK" ? (
              <CheckCircle2 size={24} className="text-slate-950 shrink-0" />
            ) : currentScan.estado === "EXCEDIDO" ? (
              <AlertTriangle size={24} className="text-slate-950 shrink-0" />
            ) : currentScan.estado === "SIN_RESPUESTA" ? (
              <AlertTriangle size={24} className="text-amber-400 shrink-0" />
            ) : (
              <XCircle size={24} className="text-white shrink-0" />
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`text-[10px] font-black uppercase tracking-wider ${
                    !currentScan || currentScan.estado === "PENDIENTE"
                      ? "text-slate-400"
                      : currentScan.estado === "SIN_RESPUESTA"
                      ? "text-amber-300"
                      : currentScan.estado === "NO_ENCONTRADO" || currentScan.estado === "ERROR_RED"
                      ? "text-rose-100"
                      : "text-slate-900"
                  }`}
                >
                  {!currentScan
                    ? "Listo para escanear"
                    : currentScan.estado === "PENDIENTE"
                    ? "⏳ Esperando PC..."
                    : currentScan.estado === "OK"
                    ? "✅ Confirmado en Vitrina"
                    : currentScan.estado === "EXCEDIDO"
                    ? "⚠️ Stock Excedido"
                    : currentScan.estado === "SIN_RESPUESTA"
                    ? "⚠️ Revisar Computadora"
                    : "❌ No Existe en Vitrina"}
                </span>
                {currentScan && (
                  <span
                    className={`font-mono text-[11px] font-bold px-1.5 py-0.2 rounded ${
                      currentScan.estado === "OK" || currentScan.estado === "EXCEDIDO"
                        ? "bg-slate-950/15 text-slate-950"
                        : "bg-black/25 text-white"
                    }`}
                  >
                    {currentScan.codigo}
                  </span>
                )}
              </div>

              <p className="text-sm font-black truncate mt-0.5">
                {currentScan ? currentScan.mensaje : "Apunta la cámara a un código de barras"}
              </p>
            </div>
          </div>
        </div>

        {/* Botón Llamativo de Reconexión cuando aparece SIN_RESPUESTA */}
        {(currentScan?.estado === "SIN_RESPUESTA" ||
          recentScans.some((s) => s.estado === "SIN_RESPUESTA")) &&
          !isWaitingReconnect && (
            <button
              type="button"
              onClick={handleSolicitarReconexion}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 text-slate-950 font-black text-xs tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-amber-500/30 border border-amber-200 animate-pulse active:scale-[0.98] shrink-0"
            >
              <RefreshCw size={16} />
              🔄 SOLICITAR RECONEXIÓN A LA PC ({sessionId})
            </button>
          )}

        {/* 4. Botón Grande de Pausar / Reanudar Cámara */}
        <button
          type="button"
          onClick={handleTogglePause}
          disabled={!cameraReady}
          className={`w-full py-3 rounded-xl font-black text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg transition-all active:scale-[0.98] disabled:opacity-40 shrink-0 ${
            isPaused
              ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20"
              : "bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/20"
          }`}
        >
          {isPaused ? (
            <>
              <Play size={18} fill="currentColor" />
              REANUDAR CÁMARA
            </>
          ) : (
            <>
              <Pause size={18} fill="currentColor" />
              PAUSAR CÁMARA
            </>
          )}
        </button>

        {/* Entrada Manual Compacta */}
        <form onSubmit={handleManualSubmit} className="flex gap-1.5 shrink-0">
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Código manual..."
            className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 font-mono"
          />
          <button
            type="submit"
            disabled={!manualCode.trim() || sendingManual}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-emerald-400 font-bold text-xs flex items-center gap-1 border border-slate-700"
          >
            <Send size={14} />
            Enviar
          </button>
        </form>
      </div>

      {/* 5. Historial Compacto con Veredicto Real (Sin desbordar la pantalla) */}
      <div className="z-10 mt-2 bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 flex-1 min-h-0 flex flex-col">
        <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 px-1 shrink-0">
          <span className="flex items-center gap-1">
            <History size={12} /> Historial en Vivo
          </span>
          <span>Bloqueo: 2s/código • Timeout: 10s</span>
        </div>

        <div className="space-y-1 overflow-y-auto flex-1 pr-0.5">
          {recentScans.length === 0 ? (
            <p className="text-[11px] text-slate-600 text-center py-3">
              Aún no hay lecturas en esta sesión
            </p>
          ) : (
            recentScans.map((item) => (
              <div
                key={item.localId}
                className="flex items-center justify-between gap-2 text-xs bg-slate-950/80 border border-slate-800/80 rounded-lg px-2.5 py-1.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-[11px] text-slate-300">
                      {item.codigo}
                    </span>
                    <span className="text-[10px] text-slate-500">{item.hora}</span>
                  </div>
                  <p
                    className={`text-[11px] font-bold truncate ${
                      item.estado === "OK"
                        ? "text-emerald-400"
                        : item.estado === "EXCEDIDO" || item.estado === "SIN_RESPUESTA"
                        ? "text-amber-400"
                        : item.estado === "NO_ENCONTRADO" || item.estado === "ERROR_RED"
                        ? "text-rose-400"
                        : "text-blue-400"
                    }`}
                  >
                    {item.mensaje}
                  </p>
                </div>

                <span
                  className={`text-[10px] font-black px-2 py-0.5 rounded shrink-0 ${
                    item.estado === "OK"
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                      : item.estado === "EXCEDIDO"
                      ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                      : item.estado === "SIN_RESPUESTA"
                      ? "bg-slate-800 text-amber-300 border border-amber-500/40"
                      : item.estado === "NO_ENCONTRADO" || item.estado === "ERROR_RED"
                      ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                      : "bg-blue-500/20 text-blue-300 border border-blue-500/30"
                  }`}
                >
                  {item.estado === "OK"
                    ? "✅ OK"
                    : item.estado === "EXCEDIDO"
                    ? "⚠️ EXCEDIDO"
                    : item.estado === "SIN_RESPUESTA"
                    ? "⚠️ SIN PC"
                    : item.estado === "NO_ENCONTRADO"
                    ? "❌ NO EXISTE"
                    : item.estado === "ERROR_RED"
                    ? "❌ RED"
                    : "⏳ PC..."}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
