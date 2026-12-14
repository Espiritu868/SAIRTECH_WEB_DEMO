import GarantiasClient from "./GarantiasClient";


export const metadata = {
  title: 'Historial de Garantías - SAIRTECH'
};

export default function GarantiasPage() {
  return (
    <div className="flex flex-col h-screen overflow-hidden animate-in fade-in bg-background">
      <div className="flex-1 px-6 pt-6 pb-6 overflow-hidden">
        <GarantiasClient />
      </div>
    </div>
  );
}
