"use client";

import React, { useState, useEffect } from "react";
import { X, Mail, KeyRound, Eye, EyeOff, Sparkles, User, UserCheck, Plus, Search, Smartphone, ShieldAlert, Printer, ChevronDown, ChevronUp } from "lucide-react";
import { guardarCuentaCliente, searchPOSClients } from "@/app/pos/actions";
import CrearClienteModal from "@/components/clientes/CrearClienteModal";

interface ClientOption {
  id: number;
  type?: 'cliente' | 'usuario';
  nombre: string;
  telefono?: string;
  identidad?: string;
}

interface CrearCuentaModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeStoreId: number | null;
  currentClient: ClientOption;
  onSuccess: (receiptData: any) => void;
  onClientSelected?: (client: ClientOption) => void;
}

export default function CrearCuentaModal({
  isOpen,
  onClose,
  activeStoreId,
  currentClient,
  onSuccess,
  onClientSelected
}: CrearCuentaModalProps) {
  // Estado del cliente seleccionado para esta cuenta
  const [selectedClient, setSelectedClient] = useState<ClientOption | null>(null);

  // Formulario de cuenta
  const PLATAFORMAS_MAP: Record<string, { label: string; suffix: string }> = {
    "Google / Gmail": { label: "Google / Gmail", suffix: "@gmail.com" },
    "Apple iCloud": { label: "Apple iCloud", suffix: "@icloud.com" },
    "Microsoft / Outlook": { label: "Microsoft / Outlook", suffix: "@outlook.com" },
    "Microsoft / Hotmail": { label: "Microsoft / Hotmail", suffix: "@hotmail.com" },
    "Samsung Account": { label: "Samsung Account", suffix: "" },
    "Huawei ID": { label: "Huawei ID", suffix: "" },
    "Xiaomi / Mi Account": { label: "Xiaomi / Mi Account", suffix: "" },
    "Red Social / Facebook": { label: "Red Social / Facebook", suffix: "" },
    "Correo Personalizado": { label: "Correo Personalizado / Empresa", suffix: "" },
  };

  const [plataforma, setPlataforma] = useState("Google / Gmail");
  const [correoUser, setCorreoUser] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Firma / Autorización de quien entrega
  const [passwordFirma, setPasswordFirma] = useState("");
  const [showFirma, setShowFirma] = useState(false);

  // Campos adicionales opcionales
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [pin, setPin] = useState("");
  const [telefonoRecuperacion, setTelefonoRecuperacion] = useState("");
  const [correoRecuperacion, setCorreoRecuperacion] = useState("");
  const [modeloDispositivo, setModeloDispositivo] = useState("");
  const [imeiSerie, setImeiSerie] = useState("");
  const [notas, setNotas] = useState("");

  // Búsqueda de clientes inline
  const [isSearchingClient, setIsSearchingClient] = useState(false);
  const [clientSearchQuery, setClientSearchQuery] = useState("");
  const [clientSearchResults, setClientSearchResults] = useState<any[]>([]);
  const [isSearchingLoading, setIsSearchingLoading] = useState(false);

  // Submodal para crear cliente nuevo
  const [isCrearNuevoClienteOpen, setIsCrearNuevoClienteOpen] = useState(false);

  // Estados de carga y error
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Sincronizar cliente actual cuando abre el modal
  useEffect(() => {
    if (isOpen) {
      setErrorMessage("");
      setCorreoUser("");
      setPassword("");
      setPasswordFirma("");
      setShowFirma(false);
      setPin("");
      setModeloDispositivo("");
      setImeiSerie("");
      setNotas("");
      setCorreoRecuperacion("");
      setShowAdvanced(false);
      setIsSearchingClient(false);

      if (currentClient && currentClient.id > 0 && currentClient.nombre !== "Consumidor Final") {
        setSelectedClient(currentClient);
        setTelefonoRecuperacion(currentClient.telefono || "");
      } else {
        setSelectedClient(null);
        setTelefonoRecuperacion("");
      }
    }
  }, [isOpen, currentClient]);

  // Manejo de cambio de plataforma
  const handlePlataformaChange = (nuevaPlat: string) => {
    setPlataforma(nuevaPlat);
    const suffix = PLATAFORMAS_MAP[nuevaPlat]?.suffix || "";
    if (suffix && correoUser.includes("@")) {
      setCorreoUser(correoUser.replace(/@.*$/, "").trim().toLowerCase());
    }
  };

  // Manejo de input del correo con auto-limpieza de dominio duplicado
  const handleCorreoChange = (val: string) => {
    const currentSuffix = PLATAFORMAS_MAP[plataforma]?.suffix || "";
    if (currentSuffix) {
      // Si la plataforma tiene un dominio por defecto (ej. @gmail.com),
      // removemos automáticamente cualquier @ y lo que siga para que no se duplique
      let cleaned = val.replace(/@.*$/, "").trim().toLowerCase();
      cleaned = cleaned.replace(/\s+/g, "");
      setCorreoUser(cleaned);
    } else {
      setCorreoUser(val.trim());
    }
  };

  // Generador de contraseña segura y legible
  const generarPasswordSegura = () => {
    const charsMayus = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const charsMinus = "abcdefghijkmnpqrstuvwxyz";
    const nums = "23456789";
    const symbols = "!@#$%*";

    let pass = "";
    // Asegurar combinación balanceada y fácil de transcribir para el cliente
    for (let i = 0; i < 3; i++) pass += charsMayus.charAt(Math.floor(Math.random() * charsMayus.length));
    for (let i = 0; i < 3; i++) pass += charsMinus.charAt(Math.floor(Math.random() * charsMinus.length));
    for (let i = 0; i < 3; i++) pass += nums.charAt(Math.floor(Math.random() * nums.length));
    pass += symbols.charAt(Math.floor(Math.random() * symbols.length));

    // Mezclar aleatoriamente
    const passArray = pass.split('').sort(() => 0.5 - Math.random());
    setPassword(passArray.join(''));
    setShowPassword(true);
  };

  // Buscar clientes en el sistema
  const handleSearchClients = async (query: string) => {
    setClientSearchQuery(query);
    if (!query.trim()) {
      setClientSearchResults([]);
      return;
    }
    setIsSearchingLoading(true);
    try {
      const res = await searchPOSClients(query);
      if (res.success && res.data) {
        setClientSearchResults(res.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSearchingLoading(false);
    }
  };

  const seleccionarCliente = (c: any) => {
    const clientData: ClientOption = {
      id: c.id,
      nombre: c.nombre,
      telefono: c.telefono || "",
      identidad: c.identidad || ""
    };
    setSelectedClient(clientData);
    setTelefonoRecuperacion(c.telefono || "");
    setIsSearchingClient(false);
    setClientSearchResults([]);
    setErrorMessage("");

    if (onClientSelected) {
      onClientSelected(clientData);
    }
  };

  const handleClienteNuevoCreado = (nuevo: any) => {
    const clientData: ClientOption = {
      id: nuevo.id_cliente,
      nombre: `${nuevo.nombre} ${nuevo.apellido}`.trim(),
      telefono: nuevo.telefono || "",
      identidad: nuevo.numero_identidad || ""
    };
    setSelectedClient(clientData);
    setTelefonoRecuperacion(nuevo.telefono || "");
    setIsCrearNuevoClienteOpen(false);
    setErrorMessage("");

    if (onClientSelected) {
      onClientSelected(clientData);
    }
  };

  // Guardar e Imprimir
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!selectedClient || selectedClient.id <= 0 || selectedClient.nombre === "Consumidor Final") {
      setErrorMessage("Obligatorio: Debe asociar un cliente registrado (o crear uno nuevo) para guardar la cuenta.");
      return;
    }

    if (!correoUser.trim()) {
      setErrorMessage("Por favor ingrese el correo electrónico o nombre de usuario de la cuenta.");
      return;
    }

    if (!password.trim()) {
      setErrorMessage("Por favor ingrese la contraseña de la cuenta.");
      return;
    }

    if (!passwordFirma.trim()) {
      setErrorMessage("Obligatorio: Ingrese su contraseña de usuario/cajero para autorizar y firmar este comprobante.");
      return;
    }

    const currentSuffix = PLATAFORMAS_MAP[plataforma]?.suffix || "";
    let finalCorreo = correoUser.trim();
    if (currentSuffix) {
      finalCorreo = `${finalCorreo.replace(/@.*$/, '').trim()}${currentSuffix}`;
    }

    setIsSubmitting(true);
    try {
      const res = await guardarCuentaCliente({
        storeId: activeStoreId || 1,
        clientId: selectedClient.id,
        plataforma,
        correo: finalCorreo,
        password: password.trim(),
        passwordFirma: passwordFirma.trim(),
        pin: pin.trim() || undefined,
        telefonoRecuperacion: telefonoRecuperacion.trim() || undefined,
        correoRecuperacion: correoRecuperacion.trim() || undefined,
        modeloDispositivo: modeloDispositivo.trim() || undefined,
        imeiSerie: imeiSerie.trim() || undefined,
        notas: notas.trim() || undefined
      });

      if (!res.success) {
        setErrorMessage(res.error || "Error al registrar la cuenta.");
        setIsSubmitting(false);
        return;
      }

      // Preparar datos del ticket para imprimir
      const receiptData = {
        storeName: res.store?.Nombre || "SAIRTECH",
        direccion: res.store?.Direccion || "",
        telefono: res.store?.Telefono || "",
        fecha: new Date().toLocaleString('es-HN'),
        cajero: res.cashier || "Atención al Cliente",
        cliente: res.client?.nombre || selectedClient.nombre,
        clienteTelefono: res.client?.telefono || selectedClient.telefono || "",
        clienteIdentidad: res.client?.numero_identidad || selectedClient.identidad || "",
        plataforma,
        correo: finalCorreo,
        password: password.trim(),
        pin: pin.trim(),
        telefonoRecuperacion: telefonoRecuperacion.trim(),
        correoRecuperacion: correoRecuperacion.trim(),
        modeloDispositivo: modeloDispositivo.trim(),
        imeiSerie: imeiSerie.trim(),
        notas: notas.trim()
      };

      onSuccess(receiptData);
      onClose();
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || "Error inesperado al guardar.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
        <div className="glass-panel w-full max-w-lg flex flex-col rounded-2xl shadow-2xl border border-[var(--surface-border)] overflow-hidden bg-white dark:bg-slate-900 max-h-[92vh]">
          
          {/* Header */}
          <div className="p-4 border-b border-[var(--surface-border)] flex justify-between items-center bg-gradient-to-r from-purple-500/10 via-indigo-500/10 to-transparent">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shadow-sm">
                <Mail size={20} />
              </div>
              <div>
                <h2 className="text-base font-bold text-foreground">Crear Cuenta de Cliente</h2>
                <p className="text-xs text-foreground-muted">Guarda credenciales en el sistema e imprime el comprobante</p>
              </div>
            </div>
            <button
              onClick={onClose}
              disabled={isSubmitting}
              className="text-foreground-muted hover:text-foreground p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          {/* Formulario */}
          <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">

            {/* Error banner */}
            {errorMessage && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-bold p-3 rounded-xl flex items-center gap-2">
                <ShieldAlert size={16} className="shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* 1. SECCIÓN OBLIGATORIA: CLIENTE ASOCIADO */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                <User size={14} className="text-purple-500" />
                Cliente Asociado <span className="text-red-500 font-black">* (Obligatorio)</span>
              </label>

              {selectedClient && selectedClient.id > 0 && selectedClient.nombre !== "Consumidor Final" ? (
                /* Cliente ya seleccionado */
                <div className="bg-purple-500/10 border border-purple-500/30 rounded-xl p-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-purple-500/20 text-purple-600 dark:text-purple-300 flex items-center justify-center font-bold">
                      <UserCheck size={16} />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">{selectedClient.nombre}</p>
                      <p className="text-xs text-foreground-muted">
                        {selectedClient.telefono ? `Tel: ${selectedClient.telefono}` : "Sin teléfono"} 
                        {selectedClient.identidad ? ` • ID: ${selectedClient.identidad}` : ""}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setSelectedClient(null); setIsSearchingClient(true); }}
                    className="text-xs text-purple-600 dark:text-purple-400 hover:underline font-bold px-2 py-1"
                  >
                    Cambiar
                  </button>
                </div>
              ) : (
                /* Alerta y buscador cuando NO hay cliente seleccionado */
                <div className="border-2 border-dashed border-purple-500/40 rounded-xl p-3.5 bg-purple-500/5 space-y-3">
                  <div className="flex items-start gap-2 text-xs text-purple-700 dark:text-purple-300">
                    <ShieldAlert size={16} className="shrink-0 mt-0.5" />
                    <span>Para emitir este ticket de cuenta, debe asociarlo obligatoriamente a un cliente.</span>
                  </div>

                  {!isSearchingClient ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setIsSearchingClient(true)}
                        className="flex-1 flex items-center justify-center gap-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground py-2 px-3 rounded-lg text-xs font-bold transition-colors"
                      >
                        <Search size={14} /> Buscar Cliente
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsCrearNuevoClienteOpen(true)}
                        className="flex-1 flex items-center justify-center gap-1.5 bg-purple-600 hover:bg-purple-500 text-white py-2 px-3 rounded-lg text-xs font-bold transition-colors shadow-md shadow-purple-600/20"
                      >
                        <Plus size={14} /> Crear Nuevo Cliente
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="relative">
                        <input
                          type="text"
                          value={clientSearchQuery}
                          onChange={(e) => handleSearchClients(e.target.value)}
                          placeholder="Buscar por nombre, teléfono o identidad..."
                          className="w-full bg-white dark:bg-black/30 border border-purple-500/40 rounded-lg px-3 py-2 pr-8 text-xs text-foreground focus:outline-none focus:border-purple-500"
                          autoFocus
                        />
                        <Search size={14} className="absolute right-2.5 top-2.5 text-foreground-muted" />
                      </div>

                      {isSearchingLoading && (
                        <p className="text-[11px] text-foreground-muted text-center py-1">Buscando...</p>
                      )}

                      {clientSearchResults.length > 0 && (
                        <div className="max-h-36 overflow-y-auto divide-y divide-[var(--surface-border)] bg-white dark:bg-slate-800/80 rounded-lg border border-[var(--surface-border)]">
                          {clientSearchResults.map(c => (
                            <div
                              key={c.id}
                              onClick={() => seleccionarCliente(c)}
                              className="p-2 text-xs hover:bg-purple-500/10 cursor-pointer flex justify-between items-center transition-colors"
                            >
                              <div>
                                <p className="font-bold text-foreground">{c.nombre}</p>
                                <p className="text-[10px] text-foreground-muted">{c.identidad || c.telefono || 'Sin datos adicionales'}</p>
                              </div>
                              <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400">Seleccionar</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex justify-between items-center pt-1">
                        <button
                          type="button"
                          onClick={() => setIsCrearNuevoClienteOpen(true)}
                          className="text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
                        >
                          <Plus size={12} /> Registrar nuevo cliente
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsSearchingClient(false)}
                          className="text-[11px] text-foreground-muted hover:text-foreground font-bold"
                        >
                          Cerrar búsqueda
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 2. PLATAFORMA / TIPO DE CUENTA */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-foreground uppercase tracking-wider">
                Plataforma o Tipo de Cuenta
              </label>
              <select
                value={plataforma}
                onChange={(e) => handlePlataformaChange(e.target.value)}
                className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-purple-500 font-medium"
              >
                <option value="Google / Gmail">Google / Gmail (@gmail.com)</option>
                <option value="Apple iCloud">Apple iCloud (@icloud.com)</option>
                <option value="Microsoft / Outlook">Microsoft / Outlook (@outlook.com)</option>
                <option value="Microsoft / Hotmail">Microsoft / Hotmail (@hotmail.com)</option>
                <option value="Samsung Account">Samsung Account</option>
                <option value="Huawei ID">Huawei ID</option>
                <option value="Xiaomi / Mi Account">Xiaomi / Mi Account</option>
                <option value="Red Social / Facebook">Red Social / Facebook</option>
                <option value="Correo Personalizado">Correo Personalizado / Empresa</option>
              </select>
            </div>

            {/* 3. CORREO ELECTRÓNICO */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1">
                  Correo Electrónico / Usuario <span className="text-red-500 font-bold">*</span>
                </label>
                {PLATAFORMAS_MAP[plataforma]?.suffix && (
                  <span className="text-[10px] text-purple-600 dark:text-purple-400 font-bold bg-purple-500/10 px-2 py-0.5 rounded-full">
                    Sufijo auto: {PLATAFORMAS_MAP[plataforma].suffix}
                  </span>
                )}
              </div>
              <div className="flex rounded-xl overflow-hidden border border-[var(--surface-border)] focus-within:border-purple-500 focus-within:ring-2 focus-within:ring-purple-500/20 shadow-inner bg-white dark:bg-black/30">
                <div className="pl-3.5 flex items-center text-foreground-muted">
                  <Mail size={16} />
                </div>
                <input
                  type="text"
                  value={correoUser}
                  onChange={(e) => handleCorreoChange(e.target.value)}
                  placeholder={PLATAFORMAS_MAP[plataforma]?.suffix ? "solo usuario (sin @...)" : "ejemplo@gmail.com"}
                  required
                  className="flex-1 bg-transparent px-2.5 py-2.5 text-sm text-foreground focus:outline-none font-medium"
                />
                {PLATAFORMAS_MAP[plataforma]?.suffix && (
                  <span className="bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-mono font-bold text-xs px-3 flex items-center border-l border-purple-200 dark:border-purple-800/50 select-none">
                    {PLATAFORMAS_MAP[plataforma].suffix}
                  </span>
                )}
              </div>
              {PLATAFORMAS_MAP[plataforma]?.suffix && correoUser && (
                <p className="text-[11px] text-foreground-muted flex items-center gap-1 font-mono pl-1">
                  <span>Quedará registrado como:</span>
                  <strong className="text-purple-600 dark:text-purple-400 font-bold">
                    {correoUser.replace(/@.*$/, "")}{PLATAFORMAS_MAP[plataforma].suffix}
                  </strong>
                </p>
              )}
            </div>

            {/* 4. CONTRASEÑA */}
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <label className="text-xs font-bold text-foreground uppercase tracking-wider">
                  Contraseña <span className="text-red-500 font-bold">*</span>
                </label>
                <button
                  type="button"
                  onClick={generarPasswordSegura}
                  className="text-[11px] text-purple-600 dark:text-purple-400 hover:text-purple-700 font-bold flex items-center gap-1 transition-colors"
                  title="Generar una contraseña aleatoria y segura para el cliente"
                >
                  <Sparkles size={12} /> Generar Contraseña
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingrese o genere la clave..."
                  required
                  className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-xl px-3.5 py-2.5 pr-10 text-sm text-foreground focus:outline-none focus:border-purple-500 font-mono font-bold shadow-inner"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-2.5 text-foreground-muted hover:text-foreground p-0.5"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* 5. ACORDEÓN: CAMPOS AVANZADOS OPCIONALES */}
            <div className="border border-[var(--surface-border)] rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center text-xs font-bold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <span>Datos Adicionales de Recuperación y Dispositivo (Opcionales)</span>
                {showAdvanced ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>

              {showAdvanced && (
                <div className="p-3.5 bg-white dark:bg-black/20 space-y-3 border-t border-[var(--surface-border)] animate-in fade-in">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-semibold text-foreground-muted">PIN de Acceso</label>
                      <input
                        type="text"
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        placeholder="Ej: 1234"
                        className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-foreground-muted">Tel. Recuperación</label>
                      <input
                        type="text"
                        value={telefonoRecuperacion}
                        onChange={(e) => setTelefonoRecuperacion(e.target.value)}
                        placeholder="Teléfono respaldo"
                        className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-semibold text-foreground-muted">Modelo de Equipo</label>
                      <input
                        type="text"
                        value={modeloDispositivo}
                        onChange={(e) => setModeloDispositivo(e.target.value)}
                        placeholder="Ej: Samsung A54"
                        className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:border-purple-500"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-foreground-muted">IMEI / Serie</label>
                      <input
                        type="text"
                        value={imeiSerie}
                        onChange={(e) => setImeiSerie(e.target.value)}
                        placeholder="Opcional"
                        className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-foreground-muted">Correo de Recuperación</label>
                    <input
                      type="text"
                      value={correoRecuperacion}
                      onChange={(e) => setCorreoRecuperacion(e.target.value)}
                      placeholder="correo.auxiliar@gmail.com"
                      className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:border-purple-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-foreground-muted">Notas / Observaciones</label>
                    <textarea
                      value={notas}
                      onChange={(e) => setNotas(e.target.value)}
                      rows={2}
                      placeholder="Anotaciones para el cliente o técnico..."
                      className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:border-purple-500 resize-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 6. FIRMA Y AUTORIZACIÓN DEL CAJERO / TÉCNICO */}
            <div className="bg-purple-500/5 dark:bg-purple-950/20 border border-purple-500/30 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <KeyRound size={14} className="text-purple-500" />
                  Contraseña de Quien Entrega <span className="text-red-500 font-black">* (Firma)</span>
                </label>
                <span className="text-[10px] text-foreground-muted">Tu clave de usuario para firmar</span>
              </div>
              <div className="relative">
                <input
                  type={showFirma ? "text" : "password"}
                  value={passwordFirma}
                  onChange={(e) => setPasswordFirma(e.target.value)}
                  placeholder="Escribe tu clave del sistema para autorizar..."
                  required
                  className="w-full bg-white dark:bg-black/40 border border-purple-500/40 rounded-xl px-3.5 py-2.5 pr-10 text-sm text-foreground focus:outline-none focus:border-purple-500 font-mono shadow-inner"
                />
                <button
                  type="button"
                  onClick={() => setShowFirma(!showFirma)}
                  className="absolute right-3.5 top-2.5 text-foreground-muted hover:text-foreground p-0.5"
                >
                  {showFirma ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <p className="text-[10.5px] text-foreground-muted">
                El comprobante impreso indicará tu nombre de usuario oficial en lugar de un valor por defecto.
              </p>
            </div>

            {/* Botones de Acción */}
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="w-1/3 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-foreground font-bold py-2.5 px-3 rounded-xl transition-colors text-xs"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !selectedClient || selectedClient.id <= 0 || !correoUser.trim() || !password.trim() || !passwordFirma.trim()}
                className="w-2/3 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-2.5 px-4 rounded-xl transition-all text-xs flex items-center justify-center gap-2 shadow-lg shadow-purple-600/25"
              >
                <Printer size={16} />
                {isSubmitting ? "Guardando e Imprimiendo..." : "Guardar e Imprimir Ticket"}
              </button>
            </div>

          </form>
        </div>
      </div>

      {/* Submodal para Crear Cliente */}
      <CrearClienteModal
        isOpen={isCrearNuevoClienteOpen}
        onClose={() => setIsCrearNuevoClienteOpen(false)}
        onSuccess={handleClienteNuevoCreado}
        colorScheme="orange"
      />
    </>
  );
}
