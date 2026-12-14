import React, { useState, useEffect } from 'react';
import { X, Search, Merge, AlertTriangle, Check, PackageSearch } from 'lucide-react';
import { getSuggestedMerges, mergeProductosIntoVariant } from './actions';

export default function MergeProductsModal({ parentProduct, isOpen, onClose, onRefresh }: {
  parentProduct: any,
  isOpen: boolean,
  onClose: () => void,
  onRefresh: () => void
}) {
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [merging, setMerging] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notification, setNotification] = useState<{type: 'error' | 'success', message: string} | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);

  const handleClose = () => {
    setSelectedIds([]);
    setNotification(null);
    setShowConfirm(false);
    onClose();
  };

  useEffect(() => {
    if (isOpen && parentProduct) {
      setSelectedIds([]);
      setNotification(null);
      setShowConfirm(false);
      const firstWord = parentProduct.nombre ? parentProduct.nombre.split(' ')[0] : '';
      setSearchQuery(firstWord);
      loadSuggestions();
    } else {
      setSelectedIds([]);
      setNotification(null);
      setShowConfirm(false);
    }
  }, [isOpen, parentProduct]);

  const loadSuggestions = async () => {
    setLoading(true);
    const res = await getSuggestedMerges(parentProduct.id_producto);
    if (res.success) {
      setSuggestions(res.data || []);
    }
    setLoading(false);
  };

  const handleMerge = async () => {
    if (selectedIds.length === 0) return;
    
    // Instead of native confirm, we show our custom dialog
    setShowConfirm(true);
  };

  const confirmMerge = async () => {
    setShowConfirm(false);
    setMerging(true);
    const res = await mergeProductosIntoVariant(parentProduct.id_producto, selectedIds);
    setMerging(false);

    if (res.success) {
      setSelectedIds([]);
      setNotification({ type: 'success', message: '¡Unificación exitosa!' });
      setTimeout(() => {
        onRefresh();
        handleClose();
      }, 1500);
    } else {
      setNotification({ type: 'error', message: res.error || 'Error al unificar productos' });
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const toggleSelection = (id: number) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose}></div>
      <div className="relative bg-background w-full max-w-3xl rounded-xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-[var(--surface-border)] animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[var(--surface-border)] bg-slate-50 dark:bg-white/5">
          <div className="flex items-center space-x-3">
            <div className="bg-purple-500/10 p-2 rounded-lg text-purple-500 border border-purple-500/20">
              <Merge size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">Unificar Productos (Merge)</h2>
              <p className="text-xs text-foreground-muted">Convierte productos similares en variantes de: <strong className="text-emerald-500">{parentProduct.nombre}</strong></p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors text-foreground-muted">
            <X size={20} />
          </button>
        </div>

        {/* Notification Banner */}
        {notification && (
          <div className={`p-3 text-center text-sm font-bold ${notification.type === 'success' ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' : 'bg-red-500/20 text-red-600 dark:text-red-400'}`}>
            {notification.message}
          </div>
        )}

        {/* Info */}
        <div className="bg-amber-500/10 p-4 border-b border-amber-500/20 flex space-x-3">
          <AlertTriangle className="text-amber-500 flex-shrink-0" size={20} />
          <p className="text-xs text-amber-600 dark:text-amber-400">
            El sistema ha buscado otros productos en la misma categoría. Busca y selecciona los productos que deseas absorber. Su inventario, costo, y códigos de barra serán transferidos a variantes de este producto padre.
          </p>
        </div>

        {/* Search */}
        <div className="p-4 border-b border-[var(--surface-border)] bg-slate-50/50 dark:bg-black/20">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted" size={16} />
            <input 
              type="text" 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar productos similares para unificar..."
              className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded-lg pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-purple-500 transition-colors"
            />
          </div>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto flex-1 bg-slate-50/50 dark:bg-black/20">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 opacity-60">
              <div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mb-4"></div>
              <p className="text-sm font-medium">Cargando productos de la categoría...</p>
            </div>
          ) : suggestions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 opacity-60">
              <PackageSearch size={48} className="text-purple-400/50 mb-4" />
              <p className="text-sm font-medium">No se encontraron productos en esta categoría.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {suggestions
                .filter(s => {
                  const words = searchQuery.toLowerCase().split(' ').filter(w => w.trim() !== '');
                  const productName = s.nombre_producto.toLowerCase();
                  return words.every(w => productName.includes(w));
                })
                .map(s => {
                const isSelected = selectedIds.includes(s.id_producto);
                return (
                  <div 
                    key={s.id_producto} 
                    onClick={() => toggleSelection(s.id_producto)}
                    className={`p-3 rounded-lg border cursor-pointer flex items-center justify-between transition-colors ${isSelected ? 'bg-purple-500/10 border-purple-500/50' : 'bg-white dark:bg-white/5 border-[var(--surface-border)] hover:border-purple-500/30'}`}
                  >
                    <div className="flex items-center space-x-3">
                      <div className={`w-5 h-5 rounded flex items-center justify-center border ${isSelected ? 'bg-purple-500 border-purple-500 text-white' : 'border-[var(--surface-border)]'}`}>
                        {isSelected && <Check size={14} />}
                      </div>
                      <div>
                        <p className="font-bold text-sm text-foreground">{s.nombre_producto}</p>
                        <p className="text-xs text-foreground-muted font-mono">{s.codigo_barras || 'Sin código'}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-foreground-muted">Costo: L. {s.precio_compra}</p>
                      <p className="text-xs font-bold text-emerald-500">Venta: L. {s.precio_venta}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[var(--surface-border)] bg-slate-50 dark:bg-white/5 flex justify-between items-center">
          <p className="text-xs font-medium text-purple-600 dark:text-purple-400">
            {selectedIds.length} producto(s) seleccionado(s)
          </p>
          <div className="flex space-x-3">
            <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-foreground-muted hover:text-foreground transition-colors">
              Cancelar
            </button>
            <button 
              onClick={handleMerge}
              disabled={selectedIds.length === 0 || merging}
              className="px-6 py-2 rounded-lg text-sm font-bold bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white transition-colors flex items-center space-x-2 shadow-lg shadow-purple-500/20"
            >
              {merging ? 'Unificando...' : 'Unificar seleccionados'}
            </button>
          </div>
        </div>

      </div>

      {/* Custom Confirmation Modal */}
      {showConfirm && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowConfirm(false)}></div>
          <div className="relative bg-background w-full max-w-md rounded-xl shadow-2xl overflow-hidden border border-[var(--surface-border)] animate-in fade-in zoom-in-95 duration-200 p-6 flex flex-col gap-4">
            <div className="flex items-center space-x-3 text-amber-500 mb-2">
              <AlertTriangle size={28} />
              <h3 className="text-lg font-bold text-foreground">Confirmar Unificación</h3>
            </div>
            <p className="text-sm text-foreground-muted">
              ¿Estás seguro de que quieres unificar estos <strong className="text-foreground">{selectedIds.length}</strong> productos en <strong className="text-foreground">"{parentProduct.nombre}"</strong>?
            </p>
            <p className="text-sm text-amber-600 dark:text-amber-400 font-medium bg-amber-500/10 p-3 rounded-lg border border-amber-500/20">
              Esta acción fusionará los inventarios y convertirá los productos seleccionados en variantes. No se podrán recuperar como productos individuales.
            </p>
            <div className="flex justify-end space-x-3 mt-4">
              <button 
                onClick={() => setShowConfirm(false)} 
                className="px-4 py-2 rounded-lg text-sm font-medium border border-[var(--surface-border)] text-foreground-muted hover:bg-white/5 transition-colors"
              >
                Cancelar
              </button>
              <button 
                onClick={confirmMerge}
                className="px-6 py-2 rounded-lg text-sm font-bold bg-amber-500 hover:bg-amber-400 text-black transition-colors"
              >
                Sí, Unificar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}