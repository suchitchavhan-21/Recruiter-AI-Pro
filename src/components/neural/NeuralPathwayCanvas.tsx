import React, { useEffect, useRef } from "react";

export type NeuralCanvasIntensity = "hero" | "workspace" | "boardroom" | "minimal";

interface NeuralPathwayCanvasProps {
  intensity?: NeuralCanvasIntensity;
  activityLevel?: number;
  className?: string;
}

interface PathwayNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  tone: "cobalt" | "gold" | "ice";
  phase: number;
}

interface SignalPulse {
  fromIdx: number;
  toIdx: number;
  progress: number;
  speed: number;
  tone: "cobalt" | "gold";
}

const INTENSITY_CONFIG: Record<
  NeuralCanvasIntensity,
  {
    nodeCount: number;
    maxDistance: number;
    lineAlpha: number;
    nodeAlpha: number;
    pulseCount: number;
    speedScale: number;
    parallax: number;
  }
> = {
  hero: {
    nodeCount: 34,
    maxDistance: 230,
    lineAlpha: 0.24,
    nodeAlpha: 0.72,
    pulseCount: 14,
    speedScale: 0.34,
    parallax: 18
  },
  workspace: {
    nodeCount: 22,
    maxDistance: 210,
    lineAlpha: 0.13,
    nodeAlpha: 0.42,
    pulseCount: 8,
    speedScale: 0.24,
    parallax: 10
  },
  boardroom: {
    nodeCount: 16,
    maxDistance: 195,
    lineAlpha: 0.1,
    nodeAlpha: 0.34,
    pulseCount: 5,
    speedScale: 0.18,
    parallax: 6
  },
  minimal: {
    nodeCount: 12,
    maxDistance: 180,
    lineAlpha: 0.08,
    nodeAlpha: 0.28,
    pulseCount: 3,
    speedScale: 0.14,
    parallax: 4
  }
};

function createDeterministicNodes(width: number, height: number, count: number, speedScale: number): PathwayNode[] {
  const nodes: PathwayNode[] = [];
  for (let i = 0; i < count; i++) {
    const seed = (i + 1) * 1.61803398875;
    const fx = (Math.sin(seed * 12.9898) * 43758.5453) % 1;
    const fy = (Math.sin(seed * 78.233) * 23421.631) % 1;
    const nx = Math.abs(fx);
    const ny = Math.abs(fy);
    const angle = (i * 2.39996) % (Math.PI * 2);
    const velocity = (0.18 + (i % 4) * 0.07) * speedScale;

    nodes.push({
      x: nx * width,
      y: ny * height,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      radius: i % 5 === 0 ? 2.4 : i % 3 === 0 ? 1.8 : 1.35,
      tone: i % 5 === 0 ? "gold" : i % 3 === 0 ? "ice" : "cobalt",
      phase: i * 0.85
    });
  }
  return nodes;
}

export const NeuralPathwayCanvas: React.FC<NeuralPathwayCanvasProps> = ({
  intensity = "workspace",
  activityLevel = 0,
  className = ""
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activityRef = useRef<number>(activityLevel);

  useEffect(() => {
    activityRef.current = Math.max(0, Math.min(1, activityLevel));
  }, [activityLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === "undefined") return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      return;
    }
    if (!ctx) return;

    const cfg = INTENSITY_CONFIG[intensity];
    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = Math.max(canvas.clientWidth || window.innerWidth, 320);
    let height = Math.max(canvas.clientHeight || window.innerHeight, 240);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const parent = canvas.parentElement;
      width = Math.max(parent?.clientWidth || window.innerWidth, 320);
      height = Math.max(parent?.clientHeight || window.innerHeight, 240);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const nodes = createDeterministicNodes(width, height, cfg.nodeCount, cfg.speedScale);
    const pulses: SignalPulse[] = [];

    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointer.targetX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      pointer.targetY = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };

    if (!prefersReducedMotion) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
    }
    window.addEventListener("resize", resize, { passive: true });

    let rafId = 0;
    let paused = document.hidden;
    let tick = 0;

    const onVisibilityChange = () => {
      paused = document.hidden;
      if (!paused && !prefersReducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const drawRibbonArcs = (offsetX: number, offsetY: number, boost: number) => {
      if (!ctx) return;
      const ribbonAlpha = (intensity === "hero" ? 0.16 : 0.085) + boost * 0.08;

      const gradBlue = ctx.createLinearGradient(0, height * 0.85, width, height * 0.12);
      gradBlue.addColorStop(0, "rgba(59, 130, 246, 0)");
      gradBlue.addColorStop(0.45, `rgba(96, 165, 250, ${ribbonAlpha})`);
      gradBlue.addColorStop(1, "rgba(59, 130, 246, 0)");

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-40 + offsetX * 0.5, height * 0.82 + offsetY * 0.4);
      ctx.bezierCurveTo(
        width * 0.28 + offsetX,
        height * 0.52 + offsetY,
        width * 0.62 - offsetX * 0.7,
        height * 0.36 - offsetY * 0.5,
        width + 40,
        height * 0.12
      );
      ctx.strokeStyle = gradBlue;
      ctx.lineWidth = intensity === "hero" ? 1.5 : 1.1;
      ctx.stroke();

      const gradGold = ctx.createLinearGradient(0, height * 0.94, width, height * 0.26);
      gradGold.addColorStop(0, "rgba(223, 185, 91, 0)");
      gradGold.addColorStop(0.55, `rgba(223, 185, 91, ${ribbonAlpha * 0.72})`);
      gradGold.addColorStop(1, "rgba(223, 185, 91, 0)");

      ctx.beginPath();
      ctx.moveTo(-20 + offsetX * 0.35, height * 0.94 + offsetY * 0.3);
      ctx.bezierCurveTo(
        width * 0.36 + offsetX * 0.6,
        height * 0.68 + offsetY * 0.4,
        width * 0.72 - offsetX * 0.4,
        height * 0.48 - offsetY * 0.3,
        width + 40,
        height * 0.26
      );
      ctx.strokeStyle = gradGold;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    };

    const drawFrame = () => {
      if (!ctx) return;
      tick += 0.014;
      const boost = activityRef.current;

      pointer.x += (pointer.targetX - pointer.x) * 0.05;
      pointer.y += (pointer.targetY - pointer.y) * 0.05;
      const offsetX = pointer.x * cfg.parallax;
      const offsetY = pointer.y * cfg.parallax;

      ctx.clearRect(0, 0, width, height);

      drawRibbonArcs(offsetX, offsetY, boost);

      // Move nodes
      if (!prefersReducedMotion) {
        const motionFactor = 1 + boost * 0.9;
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          n.x += n.vx * motionFactor;
          n.y += n.vy * motionFactor;

          if (n.x < -30) n.x = width + 30;
          else if (n.x > width + 30) n.x = -30;
          if (n.y < -30) n.y = height + 30;
          else if (n.y > height + 30) n.y = -30;
        }
      }

      // Draw organic synaptic connections
      const connectedPairs: Array<[number, number]> = [];
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const ax = a.x + offsetX * (a.tone === "gold" ? 0.9 : 0.55);
        const ay = a.y + offsetY * (a.tone === "gold" ? 0.9 : 0.55);

        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const bx = b.x + offsetX * (b.tone === "gold" ? 0.9 : 0.55);
          const by = b.y + offsetY * (b.tone === "gold" ? 0.9 : 0.55);

          const dx = bx - ax;
          const dy = by - ay;
          const dist = Math.hypot(dx, dy);

          if (dist < cfg.maxDistance) {
            connectedPairs.push([i, j]);
            const proximity = 1 - dist / cfg.maxDistance;
            const alpha = proximity * (cfg.lineAlpha + boost * 0.1);
            const isGoldEdge = a.tone === "gold" || b.tone === "gold";

            const midX = (ax + bx) * 0.5 - dy * 0.08;
            const midY = (ay + by) * 0.5 + dx * 0.08;

            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.quadraticCurveTo(midX, midY, bx, by);
            ctx.strokeStyle = isGoldEdge
              ? `rgba(223, 185, 91, ${alpha * 0.82})`
              : `rgba(123, 176, 255, ${alpha})`;
            ctx.lineWidth = isGoldEdge ? 0.85 : 0.95;
            ctx.stroke();
          }
        }
      }

      // Spawn & advance luminous signal impulses along active synaptic edges
      if (!prefersReducedMotion && connectedPairs.length > 0) {
        while (pulses.length < cfg.pulseCount) {
          const pair = connectedPairs[Math.floor(Math.random() * connectedPairs.length)];
          pulses.push({
            fromIdx: pair[0],
            toIdx: pair[1],
            progress: Math.random(),
            speed: 0.004 + Math.random() * 0.0055,
            tone: Math.random() > 0.72 ? "gold" : "cobalt"
          });
        }

        for (let pIdx = pulses.length - 1; pIdx >= 0; pIdx--) {
          const pulse = pulses[pIdx];
          pulse.progress += pulse.speed * (1 + boost * 1.4);
          if (pulse.progress >= 1) {
            pulses.splice(pIdx, 1);
            continue;
          }

          const a = nodes[pulse.fromIdx];
          const b = nodes[pulse.toIdx];
          if (!a || !b) {
            pulses.splice(pIdx, 1);
            continue;
          }

          const ax = a.x + offsetX * (a.tone === "gold" ? 0.9 : 0.55);
          const ay = a.y + offsetY * (a.tone === "gold" ? 0.9 : 0.55);
          const bx = b.x + offsetX * (b.tone === "gold" ? 0.9 : 0.55);
          const by = b.y + offsetY * (b.tone === "gold" ? 0.9 : 0.55);

          const dx = bx - ax;
          const dy = by - ay;
          if (Math.hypot(dx, dy) > cfg.maxDistance * 1.15) {
            pulses.splice(pIdx, 1);
            continue;
          }

          const midX = (ax + bx) * 0.5 - dy * 0.08;
          const midY = (ay + by) * 0.5 + dx * 0.08;
          const t = pulse.progress;
          const inv = 1 - t;
          const px = inv * inv * ax + 2 * inv * t * midX + t * t * bx;
          const py = inv * inv * ay + 2 * inv * t * midY + t * t * by;

          const fade = Math.sin(t * Math.PI);
          const glowRadius = pulse.tone === "gold" ? 5.5 : 6;
          const radial = ctx.createRadialGradient(px, py, 0, px, py, glowRadius);
          if (pulse.tone === "gold") {
            radial.addColorStop(0, `rgba(245, 217, 138, ${0.85 * fade})`);
            radial.addColorStop(1, "rgba(223, 185, 91, 0)");
          } else {
            radial.addColorStop(0, `rgba(147, 197, 253, ${0.9 * fade})`);
            radial.addColorStop(1, "rgba(59, 130, 246, 0)");
          }

          ctx.fillStyle = radial;
          ctx.beginPath();
          ctx.arc(px, py, glowRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw synaptic nodes
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const nx = n.x + offsetX * (n.tone === "gold" ? 0.9 : 0.55);
        const ny = n.y + offsetY * (n.tone === "gold" ? 0.9 : 0.55);
        const pulseScale = prefersReducedMotion ? 1 : 0.82 + 0.18 * Math.sin(tick * 1.8 + n.phase);
        const alpha = (cfg.nodeAlpha + boost * 0.18) * pulseScale;

        if (n.tone === "gold") {
          ctx.fillStyle = `rgba(223, 185, 91, ${alpha})`;
        } else if (n.tone === "ice") {
          ctx.fillStyle = `rgba(186, 214, 255, ${alpha * 0.85})`;
        } else {
          ctx.fillStyle = `rgba(96, 165, 250, ${alpha})`;
        }

        ctx.beginPath();
        ctx.arc(nx, ny, n.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReducedMotion && !paused) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none block w-full h-full ${className}`}
    />
  );
};
