const fs = require('fs');
const file = 'src/app/inventario/InventarioClient.tsx';
let content = fs.readFileSync(file, 'utf8');

// Add import
if (!content.includes('import ProductEditForm')) {
  content = content.replace(
    'import PantallasKnijicoTab from "./PantallasKnijicoTab";',
    'import PantallasKnijicoTab from "./PantallasKnijicoTab";\\nimport ProductEditForm from "./ProductEditForm";'
  );
}

// Replace placeholder
const targetPlaceholder = \
              {activeTab === 'detalles' && (
                <div className="text-foreground-muted text-center py-20">
                  {/* Aquí iría el formulario de edición de detalles */}
                  <Eye size={48} className="mx-auto mb-4 opacity-20" />
                  <p>Módulo de edición en construcción.</p>
                  <p>Por favor ve a la pestaña de Kardex para operar el stock.</p>
                </div>
              )}\;
              
const replacement = \
              {activeTab === 'detalles' && (
                <ProductEditForm
                  product={selectedProduct}
                  categorias={categorias}
                  proveedoresList={proveedoresList}
                  ubicacionesList={ubicacionesList}
                  activeStoreId={activeStoreId!}
                  onSave={() => {
                    setIsEditModalOpen(false);
                    loadData();
                  }}
                  onCancel={() => setIsEditModalOpen(false)}
                />
              )}\;

content = content.replace(targetPlaceholder.trim(), replacement.trim());

fs.writeFileSync(file, content);
console.log('Patched edit form');
