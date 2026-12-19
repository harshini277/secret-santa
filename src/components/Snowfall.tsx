import { useEffect, useRef } from 'react';

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
  wobble: number;
  depth: 0 | 1; // 0 = far crisp speck, 1 = closer soft flake
}

interface SnowfallProps {
  variant?: 'light' | 'dark';
  density?: 'subtle' | 'normal';
}

export function Snowfall({ variant = 'light', density = 'subtle' }: SnowfallProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    let tick = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      const rect = parent
        ? parent.getBoundingClientRect()
        : { width: window.innerWidth, height: window.innerHeight };
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const baseCount = width < 640 ? 28 : width < 1024 ? 46 : 68;
      const count = density === 'subtle' ? Math.round(baseCount * 0.7) : baseCount;

      flakes = Array.from({ length: count }, (_, idx) => {
        const depth: 0 | 1 = idx % 3 === 0 ? 1 : 0;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          r: depth === 1 ? Math.random() * 2.4 + 2.1 : Math.random() * 1.4 + 0.7,
          vy: depth === 1 ? Math.random() * 0.55 + 0.42 : Math.random() * 0.3 + 0.16,
          vx: (Math.random() - 0.5) * 0.28,
          alpha: depth === 1 ? Math.random() * 0.38 + 0.24 : Math.random() * 0.42 + 0.22,
          wobble: Math.random() * Math.PI * 2,
          depth,
        };
      });
    };

    const draw = () => {
      if (document.hidden) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      tick += 0.011;
      const gust = Math.sin(tick * 0.4) * 0.25;
      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        const mult = f.depth === 1 ? 1.35 : 0.75;
        f.y += f.vy;
        f.x += (f.vx + gust) * mult + Math.sin(tick + f.wobble) * (f.depth === 1 ? 0.35 : 0.18);

        if (f.y > height + 10) {
          f.y = -10;
          f.x = Math.random() * width;
        }
        if (f.x > width + 10) f.x = -10;
        if (f.x < -10) f.x = width + 10;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        if (variant === 'dark') {
          ctx.fillStyle =
            f.depth === 1
              ? `rgba(245, 249, 252, ${f.alpha})`
              : `rgba(230, 240, 244, ${f.alpha * 0.85})`;
        } else {
          ctx.fillStyle = `rgba(26, 72, 62, ${f.alpha * 0.22})`;
        }
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    resize();
    rafId = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [variant, density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
