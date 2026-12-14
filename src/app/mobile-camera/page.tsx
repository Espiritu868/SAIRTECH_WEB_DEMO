import MobileCameraClient from "./MobileCameraClient";
import { Suspense } from "react";

export default function MobileCameraPage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-white">Cargando escáner...</div>}>
      <MobileCameraClient />
    </Suspense>
  );
}
