import ReportesClient from './ReportesClient';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Estadísticas y Reportes | Sairtech',
  description: 'Panel de inteligencia de negocios y analíticas',
};

import RoleBlocker from "@/components/ui/RoleBlocker";

export default function ReportesPage() {
  return (
    <RoleBlocker requiredPermission="ver_reportes" moduleName="Estadísticas y Reportes">
      <ReportesClient />
    </RoleBlocker>
  );
}
