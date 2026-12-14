"use client";

import React, { useState } from "react";
import { User, Shield, CheckCircle, XCircle, MoreVertical, Edit2, KeyRound, Plus, Ban } from "lucide-react";
import { createUsuario, updateUsuario, toggleEstadoUsuario } from "./actions";

export default function UsuariosClient({ initialUsuarios, rolesDisponibles }: { initialUsuarios: any[], rolesDisponibles: string[] }) {
  const [usuarios, setUsuarios] = useState(initialUsuarios);
  const [roles, setRoles] = useState(rolesDisponibles);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const AVAILABLE_PERMISSIONS = [
    { key: "ver_pos", label: "Punto de Venta" },
    { key: "anular_venta", label: "Anular Facturas" },
    { key: "ver_taller", label: "Ver Taller" },
    { key: "ingreso_taller", label: "Recibir Equipos en Taller" },
    { key: "ver_inventario", label: "Ver Inventario" },
    { key: "crear_producto", label: "Crear y Editar Productos" },
    { key: "autorizar_auditoria", label: "Puede autorizar auditorías de inventario" },
    { key: "ver_clientes", label: "Gestionar Clientes" },
    { key: "ver_caja", label: "Control de Caja" },
    { key: "ver_cuadre_caja", label: "Ver Cuadre Teórico de Caja" },
    { key: "ver_prestamos", label: "Cuentas por Cobrar" },
    { key: "ver_reportes", label: "Estadísticas y Reportes" },
    { key: "ver_empresa", label: "Configuración de Empresa" },
    { key: "gestionar_usuarios", label: "Gestionar Empleados" },
    { key: "gestionar_impresiones", label: "Plantillas de Impresión" },
    { key: "ver_logs", label: "Ver Logs del Sistema" }
  ];

  const [formData, setFormData] = useState({ id: 0, usuario: "", password: "", rol: "Tecnico", estado: "Activo", permisos: {} as any });
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const [newRole, setNewRole] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const isDemoAdmin = (usuario?: string | null) => (usuario || "").trim().toLowerCase() === "admin@demo.com";
  const editingDemoAdmin = formData.id !== 0 && isDemoAdmin(formData.usuario);

  const openModal = (user: any = null) => {
    setErrorMsg("");
    setIsCreatingRole(false);
    if (user) {
      let parsedPermisos = {};
      try {
        parsedPermisos = JSON.parse(user.permisos || "{}");
      } catch(e) {}
      
      setFormData({ id: user.id_usuario, usuario: user.usuario, password: "", rol: user.rol, estado: user.estado, permisos: parsedPermisos });
    } else {
      setFormData({ id: 0, usuario: "", password: "", rol: roles.length > 0 ? roles[0] : "Tecnico", estado: "Activo", permisos: {} });
    }
    setIsModalOpen(true);
  };

  const handleCheckboxChange = (key: string, value: boolean) => {
    setFormData(prev => ({
      ...prev,
      permisos: {
        ...prev.permisos,
        [key]: value
      }
    }));
  };

  const selectAll = () => {
    const all: any = {};
    AVAILABLE_PERMISSIONS.forEach(p => all[p.key] = true);
    setFormData(prev => ({ ...prev, permisos: all }));
  };

  const deselectAll = () => {
    setFormData(prev => ({ ...prev, permisos: {} }));
  };

  const handleSave = async () => {
    if (!formData.usuario.trim()) {
      setErrorMsg("El nombre de usuario es requerido.");
      return;
    }
    if (editingDemoAdmin && formData.password) {
      setErrorMsg("No se puede cambiar la contraseña de admin@demo.com en Modo Demostración.");
      return;
    }
    if (formData.id === 0 && !formData.password) {
      setErrorMsg("El PIN es requerido para un usuario nuevo.");
      return;
    }
    if (formData.password && !/^\d{4,6}$/.test(formData.password)) {
      setErrorMsg("El PIN debe ser estrictamente numérico y tener entre 4 y 6 dígitos.");
      return;
    }

    setLoading(true);
    setErrorMsg("");

    const finalRol = isCreatingRole && newRole.trim() !== "" ? newRole.trim() : formData.rol;

    let res;
    const savePayload = {
      ...formData,
      password: editingDemoAdmin ? "" : formData.password,
      rol: finalRol,
      permisos: JSON.stringify(formData.permisos)
    };
    if (formData.id === 0) {
      res = await createUsuario(savePayload);
    } else {
      res = await updateUsuario(formData.id, savePayload);
    }

    if (res.success) {
      setIsModalOpen(false);
      window.location.reload(); 
    } else {
      setErrorMsg(res.error || "Ocurrió un error inesperado.");
    }
    setLoading(false);
  };

  const handleToggleEstado = async (u: any) => {
    if (isDemoAdmin(u.usuario)) {
      alert("No se puede suspender ni eliminar admin@demo.com en Modo Demostración.");
      return;
    }
    if (confirm(`¿Estás seguro de que deseas ${u.estado === 'Activo' ? 'suspender' : 'activar'} este usuario?`)) {
      const res = await toggleEstadoUsuario(u.id_usuario, u.estado);
      if (res.success) {
        window.location.reload();
      } else {
        alert(res.error);
      }
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in zoom-in duration-500">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Gestión de Usuarios y Permisos</h1>
          <p className="text-[var(--foreground-muted)]">Administra el acceso y los permisos individuales (ACL) de los empleados del sistema.</p>
        </div>
        <button 
          onClick={() => openModal()}
          className="flex items-center space-x-2 bg-primary hover:bg-blue-600 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-lg shadow-primary/20"
        >
          <Plus size={18} />
          <span>Nuevo Usuario</span>
        </button>
      </div>

      {/* Tabla */}
      <div className="glass-panel rounded-xl overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[var(--surface-border)] bg-white dark:bg-black/20">
              <th className="p-4 text-xs font-semibold text-foreground-muted uppercase tracking-wider">Usuario</th>
              <th className="p-4 text-xs font-semibold text-foreground-muted uppercase tracking-wider">Rol Nominal</th>
              <th className="p-4 text-xs font-semibold text-foreground-muted uppercase tracking-wider">Estado</th>
              <th className="p-4 text-xs font-semibold text-foreground-muted uppercase tracking-wider text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--surface-border)]">
            {usuarios.length === 0 ? (
              <tr><td colSpan={4} className="p-8 text-center text-foreground-muted">No hay usuarios registrados.</td></tr>
            ) : (
              usuarios.map((u) => (
                <tr key={u.id_usuario} className="hover:bg-white/5 transition-colors group">
                  <td className="p-4">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-gray-700 to-gray-900 flex items-center justify-center border border-gray-600">
                        <User size={20} className="text-foreground-muted" />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">{u.usuario}</span>
                        {isDemoAdmin(u.usuario) && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                            Demo Protegido
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center space-x-2 text-foreground-muted">
                      <Shield size={16} className="text-primary" />
                      <span>{u.rol}</span>
                    </div>
                  </td>
                  <td className="p-4">
                    {u.estado === "Activo" ? (
                      <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-green-500/10 text-green-400 text-xs font-medium border border-green-500/20">
                        <CheckCircle size={12} />
                        <span>Activo</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-red-500/10 text-red-400 text-xs font-medium border border-red-500/20">
                        <XCircle size={12} />
                        <span>Inactivo</span>
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-right">
                    <div className="flex items-center justify-end space-x-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => openModal(u)} className="p-2 bg-[var(--surface-border)] hover:bg-primary/20 text-foreground-muted hover:text-primary rounded-lg transition-colors" title="Editar Permisos">
                        <Edit2 size={16} />
                      </button>
                      <button
                        onClick={() => handleToggleEstado(u)}
                        disabled={isDemoAdmin(u.usuario)}
                        className="p-2 bg-[var(--surface-border)] hover:bg-red-500/20 text-foreground-muted hover:text-red-400 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-[var(--surface-border)] disabled:hover:text-foreground-muted"
                        title={isDemoAdmin(u.usuario) ? 'Cuenta protegida en Modo Demostración' : (u.estado === 'Activo' ? 'Suspender' : 'Reactivar')}
                      >
                        <Ban size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Inteligente */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
          <div className="glass-panel w-full max-w-2xl rounded-2xl p-6 border-t border-white/10 shadow-2xl my-8">
            <h2 className="text-2xl font-bold text-foreground mb-6">
              {formData.id === 0 ? "Crear Nuevo Usuario" : "Editar Usuario y Permisos"}
            </h2>
            
            {errorMsg && (
              <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Columna de Datos */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Nombre de Usuario</label>
                  <input 
                    type="text" 
                    value={formData.usuario}
                    onChange={(e) => setFormData({...formData, usuario: e.target.value})}
                    className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-primary transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                    placeholder="Ej: jperez"
                    disabled={formData.id !== 0 && (formData.usuario === 'admin' || editingDemoAdmin)}
                  />
                </div>

                <div>
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">
                    {formData.id === 0 ? "PIN Numérico (4-6 dígitos)" : "Nuevo PIN Numérico (Opcional)"}
                  </label>
                  <div className="relative">
                    <KeyRound size={16} className="absolute left-3 top-3 text-foreground-muted" />
                    <input 
                      type="password" 
                      value={formData.password}
                      onChange={(e) => {
                         const val = e.target.value.replace(/\D/g, '').slice(0,6);
                         setFormData({...formData, password: val});
                      }}
                      disabled={editingDemoAdmin}
                      className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg pl-10 pr-4 py-2.5 text-foreground focus:outline-none focus:border-primary transition-colors font-mono disabled:opacity-50 disabled:cursor-not-allowed"
                      placeholder={editingDemoAdmin ? "Protegido en Demo" : "••••"}
                      maxLength={6}
                    />
                  </div>
                  <p className="text-[10px] text-foreground-muted mt-1">
                    {editingDemoAdmin
                      ? "La contraseña y PIN de admin@demo.com están bloqueados en Modo Demostración."
                      : "Solo números, mínimo 4, máximo 6."}
                  </p>
                </div>

                <div>
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Rol en el Sistema (Nominal)</label>
                  {isCreatingRole ? (
                    <div className="flex space-x-2">
                      <input 
                        type="text" 
                        value={newRole}
                        onChange={(e) => setNewRole(e.target.value)}
                        className="flex-1 bg-white dark:bg-black/30 border border-primary rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-colors"
                        placeholder="Escribe el nuevo rol..."
                        autoFocus
                      />
                      <button onClick={() => setIsCreatingRole(false)} className="px-3 text-foreground-muted hover:text-foreground transition-colors">
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <div className="flex space-x-2">
                      <select 
                        value={formData.rol}
                        onChange={(e) => setFormData({...formData, rol: e.target.value})}
                        className="flex-1 bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2.5 text-foreground focus:outline-none focus:border-primary transition-colors appearance-none"
                      >
                        {roles.map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                      <button 
                        onClick={() => setIsCreatingRole(true)}
                        className="px-3 py-2 bg-[var(--surface-border)] hover:bg-primary/20 text-foreground-muted hover:text-primary rounded-lg transition-colors text-sm font-medium"
                      >
                        + Nuevo Rol
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Columna de Permisos */}
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider">Permisos de Acceso</label>
                  <div className="space-x-2">
                    <button onClick={selectAll} className="text-[10px] uppercase font-bold text-primary hover:text-blue-400">Todos</button>
                    <button onClick={deselectAll} className="text-[10px] uppercase font-bold text-red-500 hover:text-red-400">Ninguno</button>
                  </div>
                </div>
                <div className="bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg p-4 max-h-[300px] overflow-y-auto space-y-2 custom-scrollbar shadow-inner">
                  {AVAILABLE_PERMISSIONS.map(perm => (
                    <label key={perm.key} className="flex items-center space-x-3 cursor-pointer group p-1.5 hover:bg-slate-100 dark:hover:bg-white/5 rounded transition-colors">
                      <input 
                        type="checkbox" 
                        className="hidden" 
                        checked={!!formData.permisos[perm.key]} 
                        onChange={(e) => handleCheckboxChange(perm.key, e.target.checked)} 
                      />
                      <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${formData.permisos[perm.key] ? 'bg-primary border-primary' : 'border-slate-300 dark:border-slate-600 group-hover:border-primary/50'}`}>
                        {formData.permisos[perm.key] && <CheckCircle size={14} className="text-white" />}
                      </div>
                      <span className="text-sm text-foreground">{perm.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-8 flex space-x-3">
              <button 
                onClick={() => setIsModalOpen(false)}
                className="flex-1 px-4 py-2.5 rounded-lg border border-[var(--surface-border)] text-foreground-muted hover:bg-white/5 transition-colors font-medium"
              >
                Cancelar
              </button>
              <button 
                onClick={handleSave}
                disabled={loading}
                className="flex-1 px-4 py-2.5 rounded-lg bg-primary hover:bg-blue-600 text-white transition-colors font-medium shadow-lg shadow-primary/20 disabled:opacity-50"
              >
                {loading ? "Guardando..." : "Guardar Cambios"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
