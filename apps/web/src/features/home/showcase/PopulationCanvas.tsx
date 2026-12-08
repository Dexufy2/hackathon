import { useEffect, useRef, type MouseEvent } from 'react';

export interface Point { x: number; y: number; color: string; radius: number }

export function PopulationCanvas({ points, onSelect, visible }: { points: Point[]; onSelect?: (index: number) => void; visible: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef<Point[]>([]);
  const bounds = useRef({ width: 1, height: 1 });

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const origin = current.current;
    const disappearing = points.length > 0 ? origin.slice(points.length).map((_, index) => ({
      ...points[index % points.length]!, radius: 0,
    })) : [];
    const targets = [...points, ...disappearing];
    const painted = targets.map((point) => ({ ...point }));
    let start: number | undefined;
    let frame: number | undefined;
    const draw = (now: number) => {
      frame = undefined;
      if (document.hidden) return;
      start ??= now;
      const t = motion.matches ? 1 : Math.min(1, (now - start) / 620);
      const ease = 1 - (1 - t) ** 3;
      const { width, height } = bounds.current;
      context.clearRect(0, 0, width, height);
      const count = t === 1 ? points.length : targets.length;
      for (let index = 0; index < count; index++) {
        const point = targets[index]!;
        const from = origin[index];
        const drawn = painted[index]!;
        const drift = motion.matches ? 0 : Math.sin(now / 1400 + index * 1.7) * 0.003;
        drawn.x = point.x + ((from?.x ?? .5) - point.x) * (1 - ease) + drift;
        drawn.y = point.y + ((from?.y ?? .5) - point.y) * (1 - ease) + drift * 1.3;
        context.fillStyle = point.color;
        context.beginPath();
        context.arc(drawn.x * width, drawn.y * height, point.radius || (1 - t) * 1.55, 0, Math.PI * 2);
        context.fill();
      }
      if (t === 1) painted.length = points.length;
      current.current = painted;
      if (!motion.matches && ((visible && points.length > 0) || t < 1)) frame = requestAnimationFrame(draw);
    };
    const schedule = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = document.hidden ? undefined : requestAnimationFrame(draw);
    };
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = element;
      const scale = Math.min(devicePixelRatio, 2);
      bounds.current = { width, height };
      element.width = width * scale;
      element.height = height * scale;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      schedule();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    motion.addEventListener('change', schedule);
    document.addEventListener('visibilitychange', schedule);
    resize();
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      observer.disconnect();
      motion.removeEventListener('change', schedule);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [points, visible]);

  const select = (event: MouseEvent) => {
    if (!onSelect) return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    let nearest = -1;
    let distance = 17 ** 2;
    current.current.forEach((point, index) => {
      const candidate = (event.clientX - left - point.x * width) ** 2 + (event.clientY - top - point.y * height) ** 2;
      if (candidate < distance) {
        distance = candidate;
        nearest = index;
      }
    });
    if (nearest >= 0) onSelect(nearest);
  };

  return <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full" onClick={select} />;
}
