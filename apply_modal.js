const fs = require('fs');
let file = 'src/app/taller/ingreso/IngresoClient.tsx';
let content = fs.readFileSync(file, 'utf8');

// 1. Import
content = content.replace(
  'import { getTiposMarcas, searchClientes, crearTipoEquipo, crearMarca, guardarIngreso } from "./actions";',
  'import { getTiposMarcas, searchClientes, crearTipoEquipo, crearMarca, guardarIngreso, crearClienteRapido } from "./actions";'
);

// 2. Add State
let stateInjection =   const searchTimeout = useRef<NodeJS.Timeout | null>(null);

  // Modal Crear Cliente
  const [isCreatingClient, setIsCreatingClient] = useState(false);
  const [newClientData, setNewClientData] = useState({ nombre: "", identidad: "", telefono: "" });
  const [isSavingClient, setIsSavingClient] = useState(false);

  const handleCrearCliente = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientData.nombre.trim()) return alert("El nombre es obligatorio");
    setIsSavingClient(true);
    const res = await crearClienteRapido(newClientData.nombre, newClientData.identidad, newClientData.telefono);
    if (res.success && res.data) {
      alert("Cliente creado exitosamente");
      selectClient(res.data as any);
      setIsCreatingClient(false);
      setNewClientData({ nombre: "", identidad: "", telefono: "" });
    } else {
      alert(res.error || "Error al crear cliente");
    }
    setIsSavingClient(false);
  };
;
content = content.replace(
  'const searchTimeout = useRef<NodeJS.Timeout | null>(null);',
  stateInjection
);

// 3. Hook Button
content = content.replace(
  '<button type="button" className="text-primary font-bold hover:underline">Crear Cliente</button>',
  '<button type="button" onClick={() => setIsCreatingClient(true)} className="text-primary font-bold hover:underline">Crear Cliente</button>'
);

// 4. Add Modal
let modalUI = 
      {/* Modal Crear Cliente */}
      {isCreatingClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="glass-panel w-full max-w-md rounded-2xl p-6 border-t border-primary/30 shadow-2xl">
            <h3 className="text-xl font-bold text-foreground mb-4">Nuevo Cliente</h3>
            <form onSubmit={handleCrearCliente}>
              <div className="space-y-4 mb-6">
                <div>
                  <label className="block text-sm font-semibold text-foreground-muted mb-1">Nombre Completo *</label>
                  <input type="text" required value={newClientData.nombre} onChange={e => setNewClientData({...newClientData, nombre: e.target.value})} className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:border-primary outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-foreground-muted mb-1">DNI / Identidad (Opcional)</label>
                  <input type="text" value={newClientData.identidad} onChange={e => setNewClientData({...newClientData, identidad: e.target.value})} className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:border-primary outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-foreground-muted mb-1">Teléfono (Opcional)</label>
                  <input type="text" value={newClientData.telefono} onChange={e => setNewClientData({...newClientData, telefono: e.target.value})} className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:border-primary outline-none" />
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setIsCreatingClient(false)} className="px-4 py-2 rounded-lg text-foreground-muted hover:bg-[var(--surface-border)] transition-colors font-medium">Cancelar</button>
                <button type="submit" disabled={isSavingClient} className="px-6 py-2 rounded-lg bg-primary hover:bg-blue-600 text-white font-medium shadow-lg shadow-primary/20 disabled:opacity-50 transition-colors">
                  {isSavingClient ? "Guardando..." : "Crear Cliente"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Crear Tipo/Marca */};

content = content.replace(
  '{/* Modal Crear Tipo/Marca */}',
  modalUI
);

fs.writeFileSync(file, content);
console.log('Patched IngresoClient.tsx successfully');
