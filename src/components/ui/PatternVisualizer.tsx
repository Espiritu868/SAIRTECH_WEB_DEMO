import React from 'react';

export default function PatternVisualizer({ patternString }: { patternString: string }) {
  // Corregir bug visual de codificación de la base de datos vieja
  const cleanPatternString = patternString ? patternString.replace(/PatrÃ³n/g, 'Patrón') : 'Ninguna';

  // Intentar extraer números (del 1 al 9) de la cadena
  const rawNumbers = cleanPatternString.match(/[1-9]/g);
  
  // Si no hay números o es muy corto, o si la cadena dice que NO es patrón explícitamente (ej. "Ninguna")
  if (!rawNumbers || rawNumbers.length < 2 || !cleanPatternString.toLowerCase().includes('patr')) {
    return <p className="text-sm font-bold text-foreground">{cleanPatternString}</p>;
  }

  // Eliminar duplicados consecutivos por si acaso, aunque un patrón no suele tenerlos en la misma posición
  const nodes = rawNumbers.map(n => parseInt(n, 10));

  const getCoord = (n: number) => {
    const row = Math.floor((n - 1) / 3);
    const col = (n - 1) % 3;
    // Espaciado: 40px, Margen: 20px
    return { x: col * 40 + 20, y: row * 40 + 20 };
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="bg-slate-50 dark:bg-black/30 border border-[var(--surface-border)] rounded-xl p-3 inline-block shadow-inner">
        <svg width="120" height="120" viewBox="0 0 120 120" className="overflow-visible">
          {/* Líneas conectando los puntos */}
          {nodes.map((node, i) => {
            if (i === 0) return null;
            const prev = getCoord(nodes[i - 1]);
            const curr = getCoord(node);
            return (
              <line 
                key={`line-${i}`} 
                x1={prev.x} y1={prev.y} 
                x2={curr.x} y2={curr.y} 
                stroke="#3b82f6" 
                strokeWidth="3" 
                strokeLinecap="round" 
                opacity="0.6"
              />
            );
          })}
          
          {/* Puntos (Nodos) */}
          {[1,2,3,4,5,6,7,8,9].map(n => {
            const {x, y} = getCoord(n);
            const index = nodes.indexOf(n);
            const isActive = index !== -1;
            const isStart = index === 0;
            const stepNumber = index + 1;
            
            // Colores
            const fillColor = isStart ? "#10b981" : isActive ? "#3b82f6" : "#cbd5e1";
            const glowColor = isStart ? "rgba(16, 185, 129, 0.2)" : "rgba(59, 130, 246, 0.2)";

            return (
              <g key={`dot-${n}`}>
                {/* Anillo de resplandor para nodos activos */}
                {isActive && (
                  <circle cx={x} cy={y} r="14" fill={glowColor} />
                )}
                {/* Punto base */}
                <circle 
                  cx={x} cy={y} r={isActive ? "8" : "4"} 
                  fill={isActive ? fillColor : "currentColor"} 
                  className={isActive ? "" : "text-slate-300 dark:text-slate-700"}
                />
                
                {/* Número de secuencia dentro del punto activo */}
                {isActive && (
                  <text x={x} y={y + 3.5} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#ffffff">
                    {stepNumber}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>
      <p className="text-xs text-foreground-muted font-mono tracking-wider font-bold bg-slate-100 dark:bg-white/5 px-2 py-1 rounded-md">
        {cleanPatternString}
      </p>
    </div>
  );
}
