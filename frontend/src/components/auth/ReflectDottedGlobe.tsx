import React, { useEffect, useRef } from 'react';

interface ReflectDottedGlobeProps {
  className?: string;
}

/**
 * Lightweight 3D rotating dotted sphere rendered on HTML5 Canvas (Fibonacci lattice)
 * with z-depth alpha attenuation and subtle violet atmospheric rim lighting.
 */
export const ReflectDottedGlobe: React.FC<ReflectDottedGlobeProps> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 480;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    // Precompute Fibonacci sphere points for even, organic dot distribution
    const numPoints = 520;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const points: Array<{ x: number; y: number; z: number }> = [];
    for (let i = 0; i < numPoints; i++) {
      const y = 1 - (i / (numPoints - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      points.push({
        x: Math.cos(theta) * radiusAtY,
        y,
        z: Math.sin(theta) * radiusAtY,
      });
    }

    let angle = 0.4;
    let rafId = 0;

    const renderFrame = () => {
      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const r = 195;

      // Subtle atmospheric violet rim glow
      const rimGrad = ctx.createRadialGradient(cx, cy - 35, r * 0.25, cx, cy, r * 1.15);
      rimGrad.addColorStop(0, 'rgba(139, 92, 246, 0.14)');
      rimGrad.addColorStop(0.65, 'rgba(88, 28, 135, 0.08)');
      rimGrad.addColorStop(1, 'rgba(3, 0, 20, 0)');
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // Subtle horizon arc on the sphere rim
      ctx.strokeStyle = 'rgba(196, 181, 253, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const tilt = 0.28;
      const cosT = Math.cos(tilt);
      const sinT = Math.sin(tilt);

      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        // Rotate around Y axis
        const rx = p.x * cosA - p.z * sinA;
        const rz = p.x * sinA + p.z * cosA;
        // Slight axial tilt around X axis
        const ry = p.y * cosT - rz * sinT;
        const fz = p.y * sinT + rz * cosT;

        // Only render front-facing hemisphere + soft wrap
        if (fz < -0.15) continue;

        const depth = Math.max(0, Math.min(1, (fz + 0.15) / 1.15));
        const px = cx + rx * r;
        const py = cy + ry * r;
        const dotSize = 0.8 + depth * 1.25;
        const alpha = 0.08 + depth * 0.68;

        ctx.fillStyle = depth > 0.72 ? `rgba(233, 213, 255, ${alpha})` : `rgba(167, 139, 250, ${alpha})`;
        ctx.beginPath();
        ctx.arc(px, py, dotSize, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = () => {
      if (!document.hidden) {
        angle += 0.0022;
        renderFrame();
      }
      rafId = requestAnimationFrame(tick);
    };

    renderFrame();
    if (!prefersReduced) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      style={{ width: 480, height: 480 }}
    />
  );
};
