import { getTiendas } from '@/app/admin/empresa/actions';
import ImpresionesClient from './ImpresionesClient';

export const metadata = {
  title: 'Ajustes de Impresión | SairTech OS',
};

import RoleBlocker from "@/components/ui/RoleBlocker";

export default async function ImpresionesPage() {
  const res = await getTiendas();
  
  return (
    <RoleBlocker requiredPermission="gestionar_impresiones" moduleName="Plantillas de Impresión">
      <ImpresionesClient initialTiendas={res.data || []} />
    </RoleBlocker>
  );
}
