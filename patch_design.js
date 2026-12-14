const fs = require('fs');

// Patch InventarioClient.tsx
const clientFile = 'src/app/inventario/InventarioClient.tsx';
let clientContent = fs.readFileSync(clientFile, 'utf8');

const targetFooter = `            {/* Footer */}
            <div className="bg-white dark:bg-black/40 p-4 border-t border-[var(--surface-border)] flex justify-end">
              <button 
                onClick={() => setIsEditModalOpen(false)}
                className="px-6 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-foreground transition-colors font-medium border border-[var(--surface-border)]"
              >
                Cerrar Panel
              </button>
            </div>`;

const replacementFooter = `            {/* Footer */}
            {activeTab !== 'detalles' && (
              <div className="bg-white dark:bg-black/40 p-4 border-t border-[var(--surface-border)] flex justify-end">
                <button 
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-6 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-foreground transition-colors font-medium border border-slate-200 dark:border-[var(--surface-border)]"
                >
                  Cerrar Panel
                </button>
              </div>
            )}`;

clientContent = clientContent.replace(targetFooter, replacementFooter);
fs.writeFileSync(clientFile, clientContent);


// Patch ProductEditForm.tsx
const editFile = 'src/app/inventario/ProductEditForm.tsx';
let editContent = fs.readFileSync(editFile, 'utf8');

editContent = editContent.replace('pb-20', '');

const targetSaveBtn = `      <div className="flex justify-end pt-6 border-t border-[var(--surface-border)]">
        <button onClick={handleUpdate} disabled={saving} className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white rounded-xl font-bold shadow-lg shadow-emerald-500/20 transition-all flex items-center">
          {saving ? 'Guardando...' : 'Guardar Cambios'}
        </button>
      </div>`;

const replacementSaveBtn = `      <div className="flex justify-end gap-4 pt-6 mt-2 border-t border-[var(--surface-border)]">
        <button onClick={onCancel} className="px-6 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-foreground transition-colors font-bold border border-slate-200 dark:border-[var(--surface-border)]">
          Cerrar Panel
        </button>
        <button onClick={handleUpdate} disabled={saving} className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white rounded-xl font-bold shadow-lg shadow-emerald-500/20 transition-all flex items-center">
          {saving ? 'Guardando...' : 'Guardar Cambios'}
        </button>
      </div>`;

editContent = editContent.replace(targetSaveBtn, replacementSaveBtn);

fs.writeFileSync(editFile, editContent);

console.log('Patched design');
