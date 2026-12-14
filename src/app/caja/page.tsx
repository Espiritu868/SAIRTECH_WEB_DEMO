import CajaClient from "./CajaClient";
import { getSessionUsuario } from "./actions";

export default async function CajaPage() {
  const sessionRes = await getSessionUsuario();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground mb-2">Control de Caja</h1>
        <p className="text-[var(--foreground-muted)]">Apertura, cuadre, caja chica y cierres de caja con reporte a WhatsApp.</p>
      </div>
      <CajaClient initialUser={sessionRes.user || null} />
    </div>
  );
}
