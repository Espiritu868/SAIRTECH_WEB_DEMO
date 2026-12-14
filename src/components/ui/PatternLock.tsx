"use client";

import React, { useState, useRef, useEffect } from "react";

interface PatternLockProps {
  pattern: number[];
  onChange: (pattern: number[]) => void;
  onComplete?: () => void;
}

export default function PatternLock({ pattern, onChange, onComplete }: PatternLockProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentLineEnd, setCurrentLineEnd] = useState<{ x: number; y: number } | null>(null);
  const [dotPositions, setDotPositions] = useState<{ x: number; y: number }[]>([]);

  // Calculate coordinates of the dots
  useEffect(() => {
    const updatePositions = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      const stepX = width / 3;
      const stepY = height / 3;

      const positions = [];
      for (let i = 0; i < 9; i++) {
        const row = Math.floor(i / 3);
        const col = i % 3;
        positions.push({
          x: col * stepX + stepX / 2,
          y: row * stepY + stepY / 2,
        });
      }
      setDotPositions(positions);
    };

    updatePositions();
    // Re-calculate if window resizes
    window.addEventListener("resize", updatePositions);
    return () => window.removeEventListener("resize", updatePositions);
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!containerRef.current) return;
    setIsDrawing(true);
    // Reset pattern when starting a new one
    if (pattern.length > 0) {
      onChange([]);
    }
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    checkIntersection(x, y, []);
    setCurrentLineEnd({ x, y });
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDrawing || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    setCurrentLineEnd({ x, y });
    checkIntersection(x, y, pattern);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDrawing(false);
    setCurrentLineEnd(null);
    if (onComplete) onComplete();
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);
  };

  const checkIntersection = (x: number, y: number, currentPattern: number[]) => {
    const threshold = 24; // Hit radius
    for (let i = 0; i < 9; i++) {
      const pos = dotPositions[i];
      if (!pos) continue;
      const dist = Math.hypot(pos.x - x, pos.y - y);
      if (dist < threshold) {
        const dotNumber = i + 1;
        if (!currentPattern.includes(dotNumber)) {
          onChange([...currentPattern, dotNumber]);
        }
        break;
      }
    }
  };

  return (
    <div 
      ref={containerRef}
      className="relative w-56 h-56 bg-white dark:bg-black/40 rounded-xl border border-[var(--surface-border)] touch-none select-none mx-auto shadow-inner"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* SVG Canvas for lines */}
      <svg key={pattern.join('-')} className="absolute inset-0 w-full h-full pointer-events-none z-10">
        {pattern.map((dotNum, index) => {
          if (index === 0) return null;
          const prevDot = dotPositions[pattern[index - 1] - 1];
          const currDot = dotPositions[dotNum - 1];
          if (!prevDot || !currDot) return null;
          return (
            <line 
              key={`line-\${index}`}
              x1={prevDot.x} y1={prevDot.y}
              x2={currDot.x} y2={currDot.y}
              stroke="currentColor" 
              strokeWidth="6"
              strokeLinecap="round"
              className="text-primary/70"
            />
          );
        })}
        {isDrawing && pattern.length > 0 && currentLineEnd && dotPositions.length > 0 && (
          <line
            x1={dotPositions[pattern[pattern.length - 1] - 1].x}
            y1={dotPositions[pattern[pattern.length - 1] - 1].y}
            x2={currentLineEnd.x}
            y2={currentLineEnd.y}
            stroke="currentColor"
            strokeWidth="6"
            strokeLinecap="round"
            className="text-primary/40"
          />
        )}
      </svg>

      {/* HTML nodes for dots */}
      {dotPositions.map((pos, i) => {
        const num = i + 1;
        const isActive = pattern.includes(num);
        return (
          <div
            key={num}
            style={{ left: pos.x, top: pos.y, transform: 'translate(-50%, -50%)' }}
            className={`absolute w-10 h-10 rounded-full flex items-center justify-center transition-all z-20 border-2 \${isActive ? 'bg-primary border-primary scale-110 shadow-lg shadow-primary/40' : 'border-gray-400 dark:border-gray-600 scale-100'}`}
          >
            {isActive && <div className="w-4 h-4 bg-white rounded-full"></div>}
          </div>
        );
      })}
    </div>
  );
}
