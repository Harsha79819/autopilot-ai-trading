import React, { useEffect, useRef } from 'react';

interface ReflectCosmicCanvasProps {
  className?: string;
}

/**
 * Lightweight, GPU-friendly ambient cosmic canvas inspired by Reflect.app:
 * - Soft rising star particles in #030014 void
 * - Swirling violet/lavender orbital dots around the focal eclipse horizon
 * Pauses automatically when off-screen, when tab is hidden, or under prefers-reduced-motion.
 */
export const ReflectCosmicCanvas: React.FC<ReflectCosmicCanvasProps> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width || window.innerWidth;
      height = rect.height || 520;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // 48 rising ambient stars
    const stars = Array.from({ length: 48 }, () => ({
      x: Math.random() * (width || 1200),
      y: Math.random() * (height || 520),
      r: 0.6 + Math.random() * 1.2,
      vy: 0.14 + Math.random() * 0.28,
      alpha: 0.2 + Math.random() * 0.55,
      violet: Math.random() > 0.45,
    }));

    // 32 swirling orbital vortex particles around top-center eclipse
    const vortex = Array.from({ length: 32 }, (_, i) => ({
      angle: (i / 32) * Math.PI * 2 + Math.random() * 0.3,
      radiusX: 170 + (i % 4) * 34 + Math.random() * 14,
      radiusY: 58 + (i % 4) * 14 + Math.random() * 6,
      speed: 0.0022 + (i % 3) * 0.0009,
      size: 0.9 + (i % 2) * 0.7,
      alpha: 0.28 + Math.random() * 0.45,
    }));

    let isVisible = true;
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          isVisible = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.01 }
      );
      observer.observe(canvas);
    }

    let rafId = 0;
    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      // Rising star particles
      for (const s of stars) {
        if (!prefersReduced) {
          s.y -= s.vy;
          if (s.y < -4) {
            s.y = height + 4;
            s.x = Math.random() * width;
          }
        }
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = s.violet
          ? `rgba(186, 156, 255, ${s.alpha})`
          : `rgba(244, 240, 255, ${s.alpha * 0.85})`;
        ctx.fill();
      }

      // Swirling cosmic eclipse vortex centered near bottom-center of hero / top of preview
      const cx = width / 2;
      const cy = height - 40;
      for (const v of vortex) {
        if (!prefersReduced) {
          v.angle += v.speed;
        }
        const vx = cx + Math.cos(v.angle) * v.radiusX;
        const vy = cy + Math.sin(v.angle) * v.radiusY;
        ctx.beginPath();
        ctx.arc(vx, vy, v.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(207, 184, 255, ${v.alpha})`;
        ctx.fill();
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(() => {
          if (isVisible && !document.hidden) {
            drawFrame();
          } else {
            // Re-check gently when off-screen
            window.setTimeout(() => {
              rafId = window.requestAnimationFrame(drawFrame);
            }, 350);
          }
        });
      }
    };

    drawFrame();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      observer?.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none ${className}`}
    />
  );
};
