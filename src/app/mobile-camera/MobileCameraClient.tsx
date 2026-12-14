"use client";
import React, { useState, useEffect, useRef } from "react";
import { Camera, CheckCircle, Image as ImageIcon, AlertTriangle } from "lucide-react";
import { uploadTempImageFormData } from "./actions";
import { useSearchParams } from "next/navigation";

export default function MobileCameraClient() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session") || "";
  const [uploading, setUploading] = useState(false);
  const [uploadStateText, setUploadStateText] = useState("Enviando...");
  const [success, setSuccess] = useState(false);
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState("");
  const [logs, setLogs] = useState<string[]>(["Página iniciada correctamente"]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addLog = (msg: string) => {
    const time = new Date().toLocaleTimeString();
    setLogs(prev => [...prev, `[${time}] ${msg}`]);
  };

  const compressImage = (file: File): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const reader = new FileReader();
      
      reader.onload = (e) => {
        if (!e.target?.result) return reject("Error leyendo archivo");
        img.src = e.target.result.toString();
      };
      
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          let width = img.width;
          let height = img.height;
          
          // Max dimensions
          const MAX_SIZE = 1200;
          if (width > height && width > MAX_SIZE) {
            height *= MAX_SIZE / width;
            width = MAX_SIZE;
          } else if (height > MAX_SIZE) {
            width *= MAX_SIZE / height;
            height = MAX_SIZE;
          }
          
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) return reject("Contexto de canvas fallido");
          
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject("Error en toBlob");
          }, "image/jpeg", 0.7); // 70% quality JPEG
        } catch (err) {
          reject(err);
        }
      };
      
      img.onerror = () => reject("Error cargando imagen en memoria");
      reader.readAsDataURL(file);
    });
  };

  const handleCapture = async (event: Event) => {
    addLog("Evento NATIVO 'change' disparado tras volver de la cámara");
    const target = event.target as HTMLInputElement;
    if (!target.files || !target.files[0]) {
      addLog("No se detectó ningún archivo en el input nativo");
      return;
    }
    
    setUploading(true);
    setUploadStateText("Procesando en memoria...");
    setErrorMsg("");
    
    try {
      const file = target.files[0];
      addLog(`Archivo seleccionado: ${file.name}, Tamaño: ${Math.round(file.size/1024)}KB, Tipo: ${file.type}`);
      setUploadStateText("Comprimiendo imagen...");
      addLog("Iniciando compresión de imagen con Canvas...");
      
      const compressedBlob = await compressImage(file);
      addLog(`Compresión terminada. Nuevo tamaño: ${Math.round(compressedBlob.size/1024)}KB`);
      
      const compressedFile = new File([compressedBlob], "photo.jpg", { type: "image/jpeg" });
      
      setUploadStateText("Enviando a la PC...");
      addLog("Preparando FormData y haciendo POST (fetch)...");
      const formData = new FormData();
      formData.append("sessionId", sessionId);
      formData.append("file", compressedFile);
      
      const res = await uploadTempImageFormData(formData);
      addLog(`Respuesta del servidor recibida. Success: ${res.success}`);
      
      if (res.success && res.base64) {
        addLog("¡Subida exitosa confirmada!");
        setUploadedImages(prev => [...prev, res.base64]);
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
      } else {
        addLog(`Error lógico del servidor: ${res.error}`);
        setErrorMsg("Error del servidor: " + res.error);
      }
    } catch (err: any) {
      addLog(`CATCH EXCEPTION: ${err.message || err.toString()}`);
      setErrorMsg("Error: " + (err.message || err.toString() || "Desconocido"));
    } finally {
      addLog("Proceso finalizado. Reseteando input.");
      setUploading(false);
      target.value = ""; 
    }
  };

  useEffect(() => {
    const inputEl = fileInputRef.current;
    if (inputEl) {
      addLog("Asignando listener nativo 'change' al input");
      // Use native event listener instead of React's synthetic onChange
      // This fixes an iOS Safari bug where the event drops after backgrounding for the camera
      inputEl.addEventListener('change', handleCapture);
      return () => {
        inputEl.removeEventListener('change', handleCapture);
      };
    }
  }, [sessionId, uploading]); // Re-bind if dependencies change although refs are stable

  if (!sessionId) {
    return <div className="p-10 text-center text-white font-bold">Sesión inválida o expirada. Por favor, escanea de nuevo el código QR desde tu computadora.</div>;
  }

  return (
    <div className="flex flex-col items-center justify-start min-h-screen bg-[#020617] text-white p-6 pt-12">
      <h1 className="text-3xl font-bold mb-2 text-emerald-400">Cámara Sairtech</h1>
      <p className="text-gray-400 text-center mb-10 text-sm">Escaneo exitoso. Conectado a la PC.</p>
      
      <div className="w-56 h-56 rounded-full bg-emerald-600 flex flex-col items-center justify-center hover:bg-emerald-500 transition-colors shadow-[0_0_80px_rgba(16,185,129,0.3)] relative overflow-hidden cursor-pointer">
        <input 
          ref={fileInputRef}
          type="file" 
          accept="image/*" 
          capture="environment" 
          className="absolute inset-0 w-full h-full opacity-0 z-10 cursor-pointer" 
          disabled={uploading} 
        />
        {uploading ? (
          <div className="text-sm font-bold animate-pulse flex flex-col items-center z-0">
            <div className="w-10 h-10 border-4 border-white border-t-transparent rounded-full animate-spin mb-4"></div>
            {uploadStateText}
          </div>
        ) : (
          <div className="flex flex-col items-center z-0">
            <Camera size={64} className="mb-4" />
            <span className="text-lg font-bold tracking-wider uppercase">Tomar Foto</span>
          </div>
        )}
      </div>

      {success && (
        <div className="mt-8 flex items-center text-emerald-400 animate-in fade-in slide-in-from-bottom-4 font-bold bg-emerald-900/40 px-6 py-3 rounded-full border border-emerald-500/30">
          <CheckCircle className="mr-3" size={20} /> ¡Enviada a la PC!
        </div>
      )}

      {errorMsg && (
        <div className="mt-8 flex flex-col items-center text-red-400 animate-in fade-in slide-in-from-bottom-4 font-bold bg-red-900/40 px-6 py-4 rounded-xl border border-red-500/30 text-center max-w-sm">
          <AlertTriangle className="mb-2" size={32} />
          <span>{errorMsg}</span>
        </div>
      )}

      {uploadedImages.length > 0 && (
        <div className="mt-12 w-full animate-in fade-in">
          <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4 flex items-center justify-center">
            <ImageIcon size={16} className="mr-2" /> Fotos Enviadas ({uploadedImages.length})
          </h3>
          <div className="grid grid-cols-3 gap-3">
            {uploadedImages.map((img, idx) => (
              <div key={idx} className="aspect-square rounded-xl overflow-hidden border-2 border-emerald-500/30">
                <img src={img} alt="Preview" className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CHISMOSO / CONSOLA DE DEBUG */}
      <div className="mt-10 w-full max-w-sm bg-black border border-gray-800 rounded-lg p-4 font-mono text-[10px] text-green-400 h-48 overflow-y-auto mb-10 shadow-inner">
        <h3 className="text-white border-b border-gray-800 pb-2 mb-2 sticky top-0 bg-black">LOGS DEL SISTEMA (CHISMOSO)</h3>
        {logs.map((log, i) => (
          <div key={i} className="mb-1 break-words">{log}</div>
        ))}
      </div>
    </div>
  );
}
