"use client";

import React, { useState, useEffect } from "react";
import { X, Search, Merge, AlertTriangle, CheckCircle2, ShieldAlert, Trash2 } from "lucide-react";
import { detectDuplicates } from "./duplicateActions";
import { mergeProductosIntoVariant } from "./actions";

interface DetectDuplicatesModalProps {
  onClose: () => void;
  onSuccess: () => void; // Trigger reload of the main table
}

export default function DetectDuplicatesModal({ onClose, onSuccess }: DetectDuplicatesModalProps) {
  const [loading, setLoading] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [grupos, setGrupos] = useState<any[]>([]);
  const [mergingIds, setMergingIds] = useState<string[]>([]);
  const [selectedParents, setSelectedParents] = useState<Record<number, number>>({});

  const handleScan = async () => {
    setLoading(true);
    const res = await detectDuplicates();
    if (res.success && res.data) {
      setGrupos(res.data);
      
      // Auto-select the first product in each group as the default parent
      const defaultParents: Record<number, number> = {};
      res.data.forEach((g: any, index: number) => {
        if (g.productos.length > 0) {
          defaultParents[index] = g.productos[0].id_producto;
        }
      });
      setSelectedParents(defaultParents);
    }
    setScanned(true);
    setLoading(false);
  };

  const handleExcludeProduct = (groupIndex: number, productId: number) => {
    setGrupos(prev => {
      const newGrupos = [...prev];
      const grupo = newGrupos[groupIndex];
      
      // Remove the product
      grupo.productos = grupo.productos.filter((p: any) => p.id_producto !== productId);
      
      // If less than 2 products remain, the group is no longer a "duplicates" group
      if (grupo.productos.length < 2) {
        return newGrupos.filter((_, i) => i !== groupIndex);
      }
      
      // If the removed product was the selected parent, pick a new one
      if (selectedParents[groupIndex] === productId) {
        setSelectedParents(sp => ({ ...sp, [groupIndex]: grupo.productos[0].id_producto }));
      }
      
      return newGrupos;
    });
  };

  const handleMergeGroup = async (index: number) => {
    const grupo = grupos[index];
    const parentId = selectedParents[index];
    
    if (!parentId) return;

    const childrenIds = grupo.productos
      .map((p: any) => p.id_producto)
      .filter((id: number) => id !== parentId);

    if (childrenIds.length === 0) return;

    setMergingIds(prev => [...prev, `group_${index}`]);
    
    const res = await mergeProductosIntoVariant(parentId, childrenIds);
    
    if (res.success) {
      // Remove group from list
      setGrupos(prev => prev.filter((_, i) => i !== index));
      onSuccess();
    } else {
      alert("Error al unificar el grupo: " + res.error);
    }
    
    setMergingIds(prev => prev.filter(id => id !== `group_${index}`));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <div 
        className="absolute inset-0 bg-background/80 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-full max-w-4xl bg-card border border-border shadow-2xl rounded-2xl flex flex-col max-h-[90vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-xl">
              <Search className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Asistente de Limpieza de Duplicados</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Encuentra y unifica productos idénticos mágicamente.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded-full transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 bg-background/50">
          {!scanned ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="h-20 w-20 bg-primary/10 rounded-full flex items-center justify-center mb-6">
                <ShieldAlert className="h-10 w-10 text-primary" />
              </div>
              <h3 className="text-lg font-semibold mb-2">Análisis Inteligente</h3>
              <p className="text-muted-foreground max-w-md mb-8">
                El sistema usará normalización estricta para encontrar productos con nombres idénticos (ignorando símbolos, mayúsculas y espacios extra) para evitar que agrupes productos diferentes.
              </p>
              <button
                onClick={handleScan}
                disabled={loading}
                className="bg-primary hover:bg-primary/90 text-primary-foreground px-8 py-3 rounded-xl font-medium shadow-lg shadow-primary/25 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <div className="h-5 w-5 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                    Escaneando Catálogo...
                  </>
                ) : (
                  <>
                    <Search className="h-5 w-5" />
                    Iniciar Escaneo
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {grupos.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                  <CheckCircle2 className="h-16 w-16 text-green-500 mb-4 opacity-80" />
                  <p className="text-lg font-medium">¡Tu catálogo está impecable!</p>
                  <p className="text-sm mt-1">No se encontraron productos duplicados.</p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-sm font-medium text-muted-foreground">
                      Se encontraron <span className="text-foreground font-bold">{grupos.length}</span> grupos de duplicados.
                    </p>
                  </div>
                  
                  <div className="grid gap-6">
                    {grupos.map((grupo, index) => {
                      const isMerging = mergingIds.includes(`group_${index}`);
                      return (
                        <div 
                          key={index} 
                          className="bg-card border border-border rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group"
                        >
                          {/* Categoría Badge */}
                          <div className="absolute top-0 right-0 bg-primary/10 text-primary text-xs font-semibold px-3 py-1 rounded-bl-lg">
                            {grupo.categoria}
                          </div>

                          <h4 className="font-semibold text-lg mb-4 text-foreground pr-24 flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-amber-500" />
                            {grupo.nombreComun}
                          </h4>
                          
                          <div className="space-y-3 mb-6 bg-muted/30 p-4 rounded-lg border border-border/50">
                            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-2">Selecciona el producto principal (Padre):</p>
                            {grupo.productos.map((p: any) => (
                              <div key={p.id_producto} className="flex items-center gap-2">
                                <label 
                                  className={`flex-1 flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                                    selectedParents[index] === p.id_producto 
                                      ? "border-primary bg-primary/5 ring-1 ring-primary/20" 
                                      : "border-border hover:border-primary/40 bg-background"
                                  }`}
                                >
                                  <input
                                    type="radio"
                                    name={`group_${index}`}
                                    checked={selectedParents[index] === p.id_producto}
                                    onChange={() => setSelectedParents(prev => ({ ...prev, [index]: p.id_producto }))}
                                    className="mt-1 shrink-0 accent-primary"
                                  />
                                  <div className="flex-1 min-w-0">
                                    <p className="font-medium text-sm truncate">{p.nombre_producto}</p>
                                    <div className="flex items-center gap-4 mt-1.5 text-xs text-muted-foreground">
                                      <span className="flex items-center gap-1">
                                        <span className="font-mono bg-muted px-1.5 py-0.5 rounded text-[10px]">ID: {p.id_producto}</span>
                                      </span>
                                      <span>Costo: L{Number(p.precio_compra).toFixed(2)}</span>
                                      <span>Venta: L{Number(p.precio_venta).toFixed(2)}</span>
                                    </div>
                                  </div>
                                  {selectedParents[index] === p.id_producto && (
                                    <div className="shrink-0 flex items-center justify-center bg-primary text-primary-foreground text-[10px] font-bold px-2 py-1 rounded-full uppercase">
                                      Padre
                                    </div>
                                  )}
                                </label>
                                <button
                                  type="button"
                                  onClick={() => handleExcludeProduct(index, p.id_producto)}
                                  className="p-3 text-muted-foreground hover:text-red-500 hover:bg-red-500/10 rounded-lg border border-transparent hover:border-red-500/20 transition-colors"
                                  title="Excluir este producto del grupo"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            ))}
                          </div>

                          <div className="flex justify-end">
                            <button
                              onClick={() => handleMergeGroup(index)}
                              disabled={isMerging}
                              className="flex items-center gap-2 px-5 py-2.5 bg-foreground text-background hover:bg-foreground/90 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                            >
                              {isMerging ? (
                                <>
                                  <div className="h-4 w-4 border-2 border-background border-t-transparent rounded-full animate-spin" />
                                  Unificando...
                                </>
                              ) : (
                                <>
                                  <Merge className="h-4 w-4" />
                                  Unificar Grupo
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
