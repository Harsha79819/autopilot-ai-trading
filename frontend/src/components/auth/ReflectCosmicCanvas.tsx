import React, { useEffect, useRef } from 'react';

interface ReflectCosmicCanvasProps {
  className?: string;
}

/**
 * Lightweight, GPU-friendly ambient cosmic canvas inspired by Reflect.app.
 * Strictly pauses when off-screen or tab-hidden and throttles to ~24fps to prevent heating.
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

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    let width = 0;
    let height = 0;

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

    const stars = Array.from({ length: isMobile ? 28 : 42 }, () => ({
      x: Math.random() * (width || 1200),
      y: Math.random() * (height || 520),
      r: 0.6 + Math.random() * 1.1,
      vy: 0.25 + Math.random() * 0.4,
      alpha: 0.22 + Math.random() * 0.5,
      violet: Math.random() > 0.45,
    }));

    const vortex = Array.from({ length: isMobile ? 20 : 28 }, (_, i) => ({
      angle: (i / (isMobile ? 20 : 28)) * Math.PI * 2 + Math.random() * 0.3,
      radiusX: (isMobile ? 120 : 170) + (i % 4) * (isMobile ? 22 : 34),
      radiusY: (isMobile ? 42 : 58) + (i % 4) * (isMobile ? 10 : 14),
      speed: 0.004 + (i % 3) * 0.0015,
      size: 0.9 + (i % 2) * 0.6,
      alpha: 0.28 + Math.random() * 0.42,
    }));

    let isVisible = true;
    let rafId = 0;
    let lastDraw = 0;

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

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

      const cx = width / 2;
      const cy = height - 40;
      for (const v of vortex) {
        if (!prefersReduced) v.angle += v.speed;
        const vx = cx + Math.cos(v.angle) * v.radiusX;
        const vy = cy + Math.sin(v.angle) * v.radiusY;
        ctx.beginPath();
        ctx.arc(vx, vy, v.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(207, 184, 255, ${v.alpha})`;
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      if (!isVisible || document.hidden || prefersReduced) {
        rafId = 0;
        return;
      }
      if (now - lastDraw >= 40) {
        lastDraw = now;
        drawFrame();
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!prefersReduced && isVisible && !document.hidden && !rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          isVisible = Boolean(entries[0]?.isIntersecting);
          if (isVisible) startLoop();
        },
        { threshold: 0.01 }
      );
      observer.observe(canvas);
    }

    const onVisibility = () => {
      if (!document.hidden && isVisible) startLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    drawFrame();
    startLoop();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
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
