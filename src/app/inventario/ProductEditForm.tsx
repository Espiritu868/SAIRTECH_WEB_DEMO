import React, { useState, useEffect } from "react";
import { PackageSearch, ImagePlus, X, Trash2, Split } from "lucide-react";
import { updateProducto, eliminarVariante, separarVarianteAProductoNormal } from "./actions";

export default function ProductEditForm({ 
  product, 
  categorias, 
  proveedoresList, 
  ubicacionesList, 
  activeStoreId, 
  onSave, 
  onCancel 
}: { 
  product: any, 
  categorias: any[], 
  proveedoresList: any[], 
  ubicacionesList: any[], 
  activeStoreId: number, 
  onSave: () => void, 
  onCancel: () => void 
}) {
  const [formData, setFormData] = useState({
    codigo_barras: product.codigo_barras || "",
    nombre_producto: product.nombre || "",
    id_categoria: product.id_categoria?.toString() || "",
    precio_compra: product.precio_compra?.toString() || "",
    precio_venta: product.precio_venta?.toString() || "",
    aplica_precio_tecnico: product.aplica_precio_tecnico || false,
    precio_tecnico: product.precio_tecnico?.toString() || "",
    id_proveedor: product.id_proveedor?.toString() || "",
    id_ubicacion: product.id_ubicacion?.toString() || "",
    stock_minimo: product.stock_minimo?.toString() || "5",
    es_servicio: product.es_servicio || false,
    es_regalia: product.es_regalia || false,
    imagen_1: product.imagen_1 === '/images/placeholder.png' ? "" : (product.imagen_1 || ""),
    imagen_2: product.imagen_2 || "",
    imagen_3: product.imagen_3 || "",
    imagen_4: product.imagen_4 || "",
    es_variable: product.es_variable || false,
    variantes: product.variantes || []
  });

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [debouncedPrices, setDebouncedPrices] = useState({ compra: "", venta: "", tecnico: "" });
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPrices({
        compra: formData.precio_compra,
        venta: formData.precio_venta,
        tecnico: formData.precio_tecnico
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [formData.precio_compra, formData.precio_venta, formData.precio_tecnico]);
  
  const showVentaError = debouncedPrices.venta.length > 0 && Number(debouncedPrices.compra) > Number(debouncedPrices.venta);
  const showTecnicoError = formData.aplica_precio_tecnico && debouncedPrices.tecnico.length > 0 && Number(debouncedPrices.compra) > Number(debouncedPrices.tecnico);

  const handleUpdate = async () => {
    if (!formData.nombre_producto || !formData.id_categoria || !formData.precio_venta) {
      setErrorMsg("Nombre, categoría y precio de venta son obligatorios.");
      return;
    }
    
    if (Number(formData.precio_compra) > Number(formData.precio_venta)) {
      setErrorMsg("El precio de venta no puede ser menor al precio de compra.");
      return;
    }
    if (formData.aplica_precio_tecnico && Number(formData.precio_compra) > Number(formData.precio_tecnico)) {
      setErrorMsg("El precio mayorista no puede ser menor al precio de compra.");
      return;
    }
    
    setSaving(true);
    setErrorMsg("");

    const res = await updateProducto(product.id_producto, activeStoreId, formData);
    if (res.success) {
      onSave();
    } else {
      setErrorMsg(res.error || "Ocurrió un error al actualizar.");
    }
    setSaving(false);
  };

  return (
    <div className="space-y-6 animate-in slide-in-from-right-4 duration-300 ">
      {errorMsg && (
        <div className="bg-rose-500/10 border border-rose-500/50 text-rose-500 p-4 rounded-xl flex items-center gap-3">
          <X size={20} className="cursor-pointer" onClick={() => setErrorMsg("")} />
          <p className="text-sm font-medium">{errorMsg}</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Código de Barras (Opcional)</label>
          <input 
            type="text" value={formData.codigo_barras} onChange={(e) => setFormData({...formData, codigo_barras: e.target.value})}
            className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500"
            placeholder="Ej: 123456789"
          />
        </div>

        <div>
          <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Nombre del Producto *</label>
          <input 
            type="text" value={formData.nombre_producto} onChange={(e) => setFormData({...formData, nombre_producto: e.target.value})}
            className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500"
            placeholder="Ej: Batería iPhone 12..."
          />
        </div>

        <div>
          <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Categoría *</label>
          <select 
            value={formData.id_categoria} onChange={(e) => setFormData({...formData, id_categoria: e.target.value})}
            className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500"
          >
            <option value="">Seleccione categoría...</option>
            {categorias.map(cat => (
              <option key={cat.id_categoria} value={cat.id_categoria}>{cat.nombre_categoria}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Proveedor (Opcional)</label>
          <select 
            value={formData.id_proveedor} onChange={(e) => setFormData({...formData, id_proveedor: e.target.value})}
            className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500"
          >
            <option value="">Seleccione proveedor...</option>
            {proveedoresList.map(prov => (
              <option key={prov.id_proveedor} value={prov.id_proveedor}>{prov.empresa}</option>
            ))}
          </select>
        </div>

        {!formData.es_servicio && (
          <>
            <div>
              <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Ubicación (Opcional)</label>
              <select 
                value={formData.id_ubicacion} onChange={(e) => setFormData({...formData, id_ubicacion: e.target.value})}
                className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500"
              >
                <option value="">Seleccione ubicación...</option>
                {ubicacionesList.map(ub => (
                  <option key={ub.id_ubicacion} value={ub.id_ubicacion}>{ub.nombre_ubicacion}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Stock Mínimo (Alerta)</label>
              <input 
                type="number" min="0" value={formData.stock_minimo} onChange={(e) => setFormData({...formData, stock_minimo: e.target.value})}
                className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500"
              />
            </div>

            {!formData.es_variable && (
              <div className="col-span-1 md:col-span-2">
                <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Stock Actual</label>
                <input 
                  type="number"
                  value={product.stock ?? 0}
                  disabled={true}
                  readOnly={true}
                  className="w-full md:w-1/2 bg-slate-100 dark:bg-black/50 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground-muted font-bold cursor-not-allowed opacity-75"
                />
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                  El stock de un producto existente solo se puede modificar a través de Compras, Ventas o Ajustes de Kardex.
                </p>
              </div>
            )}
          </>
        )}

        <div>
          <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Precio Compra (Costo)</label>
          <input 
            type="number" min="0" step="0.01" onKeyDown={(e) => { if (e.key === '-') e.preventDefault(); }} value={formData.precio_compra} onChange={(e) => setFormData({...formData, precio_compra: e.target.value})}
            className="w-full bg-white dark:bg-black/30 border border-[var(--surface-border)] rounded-lg px-4 py-2 text-foreground focus:outline-none focus:border-emerald-500"
          />
          {product.precio_compra_base !== undefined && (
            <p className="text-[10px] text-[var(--foreground-muted)] mt-1">Sugerido Global: L. {product.precio_compra_base}</p>
          )}
        </div>

        <div>
          <label className="block text-xs text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Precio Venta *</label>
          <input 
            type="number" min="0" step="0.01" onKeyDown={(e) => { if (e.key === '-') e.preventDefault(); }} value={formData.precio_venta} onChange={(e) => setFormData({...formData, precio_venta: e.target.value})}
            className={`w-full bg-white dark:bg-black/30 border rounded-lg px-4 py-2 text-foreground focus:outline-none ${showVentaError ? 'border-red-500 focus:border-red-500' : 'border-[var(--surface-border)] focus:border-emerald-500'}`}
          />
          {product.precio_venta_base !== undefined && (
            <p className="text-[10px] text-[var(--foreground-muted)] mt-1">Sugerido Global: L. {product.precio_venta_base}</p>
          )}
          {showVentaError && (
            <p className="text-red-400 text-xs mt-1">Error: Menor a compra.</p>
          )}
        </div>

        <div className="col-span-1 md:col-span-2 bg-amber-500/5 dark:bg-amber-500/10 p-4 rounded-xl border border-amber-500/30 mb-2">
          <label className="flex items-center space-x-2 cursor-pointer h-6">
            <input type="checkbox" checked={formData.es_servicio} onChange={(e) => setFormData({...formData, es_servicio: e.target.checked})} className="form-checkbox text-amber-500 rounded bg-white dark:bg-black/50 border-[var(--surface-border)] focus:ring-amber-500" />
            <span className="text-sm font-bold text-amber-600 dark:text-amber-400">Este producto es un Servicio (Ej. FRP, Mano de obra)</span>
          </label>
          <p className="text-xs text-foreground-muted mt-2 ml-6">Al activar esta opción, el sistema ignorará el stock, evitará alertas de stock bajo y permitirá modificar el precio de costo y venta libremente en el Punto de Venta.</p>
        </div>

        <div className="col-span-1 md:col-span-2 bg-pink-500/5 dark:bg-pink-500/10 p-4 rounded-xl border border-pink-500/30 mb-2">
          <label className="flex items-center space-x-2 cursor-pointer h-6">
            <input type="checkbox" checked={formData.es_regalia} onChange={(e) => setFormData({...formData, es_regalia: e.target.checked})} className="form-checkbox text-pink-500 rounded bg-white dark:bg-black/50 border-[var(--surface-border)] focus:ring-pink-500" />
            <span className="text-sm font-bold text-pink-600 dark:text-pink-400">Este producto puede entregarse como Regalía (Ej. Cargadores, Vidrios)</span>
          </label>
          <p className="text-xs text-foreground-muted mt-2 ml-6">Al activarlo, podrás seleccionarlo como regalo gratis al vender un artículo principal. Su costo se transferirá a la venta principal.</p>
        </div>

        <div className="col-span-1 md:col-span-2 bg-purple-500/5 dark:bg-purple-500/10 p-4 rounded-xl border border-purple-500/30 mb-2">
          <label className="flex items-center space-x-2 cursor-pointer h-6">
            <input type="checkbox" checked={formData.es_variable} onChange={(e) => setFormData({...formData, es_variable: e.target.checked})} className="form-checkbox text-purple-500 rounded bg-white dark:bg-black/50 border-[var(--surface-border)] focus:ring-purple-500" />
            <span className="text-sm font-bold text-purple-600 dark:text-purple-400">Es producto Variable (con Variantes)</span>
          </label>
          <p className="text-xs text-foreground-muted mt-2 ml-6">Actívalo si este producto tiene múltiples diseños o variaciones bajo el mismo modelo principal.</p>
        </div>

        {formData.es_variable && (
          <div className="col-span-1 md:col-span-2 mt-4 bg-purple-500/5 p-4 rounded-xl border border-purple-500/20">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-sm font-bold text-purple-700 dark:text-purple-400">Variantes del Producto</h3>
              <button type="button" onClick={() => setFormData({...formData, variantes: [...formData.variantes, { codigo_barras: '', nombre_variante: '', precio_compra: formData.precio_compra || '', precio_venta: formData.precio_venta || '', precio_tecnico: formData.precio_tecnico || '', stock: '0' }]})} className="bg-purple-600 hover:bg-purple-500 text-white px-3 py-1 rounded shadow text-xs font-bold">+ Agregar Variante</button>
            </div>
            
            {formData.variantes.length === 0 ? (
              <p className="text-xs text-center text-purple-600/70 py-4">No hay variantes agregadas. Haz clic en el botón superior para agregar una.</p>
            ) : (
              <div className="space-y-3">
                {formData.variantes.map((v: any, i: number) => (
                  <div key={i} className="flex flex-col sm:flex-row gap-3 bg-white dark:bg-black/40 p-3 rounded-lg border border-purple-500/20 items-end flex-wrap">
                    <div className="w-full sm:w-36 flex-none">
                      <label className="block text-[10px] text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Cód. Barras</label>
                      <input type="text" value={v.codigo_barras || ''} onChange={(e) => { const nv = [...formData.variantes]; nv[i].codigo_barras = e.target.value; setFormData({...formData, variantes: nv}); }} placeholder="Auto (VAR...)" className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-purple-500 text-foreground" />
                    </div>
                    <div className="flex-1 min-w-[140px]">
                      <label className="block text-[10px] text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Nombre / Diseño *</label>
                      <input type="text" value={v.nombre_variante} onChange={(e) => { const nv = [...formData.variantes]; nv[i].nombre_variante = e.target.value.toUpperCase(); setFormData({...formData, variantes: nv}); }} placeholder="Ej. Spiderman" className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-purple-500 text-foreground font-semibold" />
                    </div>
                    <div className="w-full sm:w-24 flex-none">
                      <label className="block text-[10px] text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Costo</label>
                      <input type="number" step="0.01" value={v.precio_compra || ''} onChange={(e) => { const nv = [...formData.variantes]; nv[i].precio_compra = e.target.value; setFormData({...formData, variantes: nv}); }} className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-purple-500 text-foreground" />
                    </div>
                    <div className="w-full sm:w-24 flex-none">
                      <label className="block text-[10px] text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Precio Venta</label>
                      <input type="number" step="0.01" value={v.precio_venta} onChange={(e) => { const nv = [...formData.variantes]; nv[i].precio_venta = e.target.value; setFormData({...formData, variantes: nv}); }} className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-purple-500 text-foreground" />
                    </div>
                    <div className="w-full sm:w-24 flex-none">
                      <label className="block text-[10px] text-[var(--foreground-muted)] uppercase tracking-wider mb-1">P. Mayorista</label>
                      <input type="number" step="0.01" value={v.precio_tecnico || ''} onChange={(e) => { const nv = [...formData.variantes]; nv[i].precio_tecnico = e.target.value; setFormData({...formData, variantes: nv}); }} placeholder="Opcional" className="w-full bg-white dark:bg-black/40 border border-[var(--surface-border)] rounded px-3 py-1.5 text-xs focus:outline-none focus:border-purple-500 text-foreground" />
                    </div>
                    <div className="w-full sm:w-20 flex-none">
                      <label className="block text-[10px] text-[var(--foreground-muted)] uppercase tracking-wider mb-1">Stock {v.id_variante ? 'Actual' : 'Inicial'}</label>
                      <input 
                        type="number" 
                        value={v.stock} 
                        disabled={Boolean(v.id_variante)}
                        readOnly={Boolean(v.id_variante)}
                        onChange={(e) => { 
                          if (v.id_variante) return;
                          const nv = [...formData.variantes]; 
                          nv[i].stock = e.target.value; 
                          setFormData({...formData, variantes: nv}); 
                        }} 
                        className={`w-full border border-[var(--surface-border)] rounded px-3 py-1.5 text-xs focus:outline-none font-bold ${
                          v.id_variante 
                            ? 'bg-slate-100 dark:bg-black/60 text-foreground-muted cursor-not-allowed opacity-75' 
                            : 'bg-white dark:bg-black/40 focus:border-purple-500 text-foreground'
                        }`} 
                      />
                    </div>
                    {v.id_variante && (
                      <button 
                        type="button" 
                        onClick={async () => {
                          const ok = window.confirm(`¿Deseas retirar la variante "${v.nombre_variante}" y dejarla como producto normal independiente ahora mismo?\n\nSu stock (${v.stock || 0} uds) y código de barras serán transferidos.`);
                          if (!ok) return;
                          setSaving(true);
                          const res = await separarVarianteAProductoNormal(v.id_variante, activeStoreId);
                          setSaving(false);
                          if (res.success) {
                            alert(`¡Variante convertida con éxito en producto normal independiente!\nNombre: "${res.nuevoNombre}"`);
                            onSave();
                          } else {
                            alert(res.error || "Ocurrió un error al separar la variante.");
                          }
                        }}
                        className="bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500 hover:text-white p-2 rounded mb-[2px] transition-colors"
                        title="Retirar variante y dejarla como producto normal independiente"
                      >
                        <Split size={16} />
                      </button>
                    )}
                    <button 
                      type="button" 
                      onClick={async () => { 
                        if (v.id_variante) {
                          const stockMsg = Number(v.stock || 0) > 0 ? `\n\nTiene ${v.stock} unidades en stock que se darán de baja en el Kardex.` : '';
                          const ok = window.confirm(`¿Estás seguro de eliminar permanentemente la variante "${v.nombre_variante || 'esta variante'}"?${stockMsg}`);
                          if (!ok) return;

                          setSaving(true);
                          const res = await eliminarVariante(v.id_variante, activeStoreId);
                          setSaving(false);
                          if (res.success) {
                            const nv = [...formData.variantes]; 
                            nv.splice(i, 1); 
                            setFormData({...formData, variantes: nv});
                          } else {
                            alert(res.error || "Error al eliminar la variante.");
                          }
                        } else {
                          const nv = [...formData.variantes]; 
                          nv.splice(i, 1); 
                          setFormData({...formData, variantes: nv});
                        }
                      }} 
                      className="bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white p-2 rounded mb-[2px] transition-colors"
                      title="Eliminar variante"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
                {formData.variantes.some((v: any) => Boolean(v.id_variante)) && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-2">
                    El stock de un producto existente solo se puede modificar a través de Compras, Ventas o Ajustes de Kardex.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="col-span-1 md:col-span-2 bg-white/5 dark:bg-black/20 p-4 rounded-xl border border-[var(--surface-border)]">
          <label className="flex items-center space-x-2 cursor-pointer mb-2 h-6">
            <input type="checkbox" checked={formData.aplica_precio_tecnico} onChange={(e) => setFormData({...formData, aplica_precio_tecnico: e.target.checked})} className="form-checkbox text-emerald-600 dark:text-emerald-500 rounded bg-white dark:bg-black/50 border-[var(--surface-border)] focus:ring-emerald-500 focus:ring-offset-gray-900" />
            <span className="text-sm font-medium text-foreground">Habilitar Precio Mayorista</span>
          </label>
          <div className={`overflow-hidden transition-all duration-300 ease-in-out ${formData.aplica_precio_tecnico ? 'max-h-24 opacity-100 mt-4' : 'max-h-0 opacity-0'}`}>
            <input 
              type="number" min="0" step="0.01" onKeyDown={(e) => { if (e.key === '-') e.preventDefault(); }} value={formData.precio_tecnico} onChange={(e) => setFormData({...formData, precio_tecnico: e.target.value})} placeholder="Valor Mayorista (L.)..."
              className={`w-full md:w-1/2 bg-white dark:bg-black/30 border rounded-lg px-4 py-2 text-foreground focus:outline-none ${showTecnicoError ? 'border-red-500 focus:border-red-500' : 'border-[var(--surface-border)] focus:border-emerald-500'}`}
            />
            {showTecnicoError && <p className="text-red-400 text-xs mt-1">Error: Menor a compra.</p>}
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-4 pt-6 mt-2 border-t border-[var(--surface-border)]">
        <button onClick={onCancel} className="px-6 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-foreground transition-colors font-bold border border-slate-200 dark:border-[var(--surface-border)]">
          Cerrar Panel
        </button>
        <button onClick={handleUpdate} disabled={saving} className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white rounded-xl font-bold shadow-lg shadow-emerald-500/20 transition-all flex items-center">
          {saving ? 'Guardando...' : 'Guardar Cambios'}
        </button>
      </div>
    </div>
  );
}
