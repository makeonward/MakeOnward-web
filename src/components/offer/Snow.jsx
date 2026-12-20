import React, { useEffect, useRef } from "react";
import { useTheme } from "../../context/ThemeContext";
import { usePrefersReducedMotion } from "../../animations/hooks";

const TAU = Math.PI * 2;

// Flakes are drawn once onto small canvases and stamped from there: a soft dot, and a six-armed crystal.
const sprite = (size, draw) => {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  draw(c.getContext("2d"), size / 2);
  return c;
};
const dotSprite = (color) =>
  sprite(32, (g, r) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(r, r, r * 0.8, 0, TAU);
    g.fill();
  });
const crystalSprite = (color) =>
  sprite(64, (g, r) => {
    g.strokeStyle = color;
    g.lineWidth = 2.6;
    g.lineCap = "round";
    g.translate(r, r);
    for (let arm = 0; arm < 6; arm += 1) {
      g.rotate(TAU / 6);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -r * 0.88);
      [0.42, 0.66].forEach((at) => {
        const twig = r * (0.95 - at) * 0.5;
        g.moveTo(-twig, -r * at - twig);
        g.lineTo(0, -r * at);
        g.lineTo(twig, -r * at - twig);
      });
      g.stroke();
    }
  });

/**
 * Falling snow at several depths, filling its parent. With `follow` it slides against the scroll.
 * Stops while the tab is hidden or it is off screen; not drawn for reduced motion.
 * `per` = screen area (px²) per flake.
 */
const Snow = ({ className = "", per = 22000, max = 80, follow = false, onDark = false }) => {
  const ref = useRef(null);
  const { theme } = useTheme();
  const reduce = usePrefersReducedMotion();
  const ivory = onDark || theme === "dark";

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || reduce) return undefined;
    const g = canvas.getContext("2d");
    const color = getComputedStyle(canvas).getPropertyValue(ivory ? "--snow-dark" : "--snow-light").trim();
    const dot = dotSprite(color);
    const crystal = crystalSprite(color);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0;
    let h = 0;
    let flakes = [];
    let frame = 0;
    let last = 0;
    let scroll = window.scrollY;
    let onScreen = true;

    const make = () => {
      const depth = Math.random(); // 0 far, 1 near
      const isCrystal = depth > 0.72;
      return {
        x: Math.random(),
        y: Math.random() * (h + 40) - 20,
        depth,
        img: isCrystal ? crystal : dot,
        size: isCrystal ? 10 + Math.random() * 10 : 2 + depth * 4,
        speed: 14 + depth * 34,
        sway: 8 + Math.random() * 22,
        phase: Math.random() * TAU,
        spin: (Math.random() - 0.5) * 0.7,
        alpha: 0.35 + depth * 0.5,
      };
    };
    const fit = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      const count = Math.min(max, Math.round((w * h) / per));
      flakes = Array.from({ length: count }, (_, i) => flakes[i] || make());
    };
    const tick = (now) => {
      const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
      last = now;
      const moved = follow ? Math.max(-60, Math.min(60, window.scrollY - scroll)) : 0;
      scroll = window.scrollY;
      const t = now / 1000;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      const span = h + 40;
      flakes.forEach((f) => {
        f.y += f.speed * dt - moved * f.depth * 0.35;
        f.y = ((((f.y + 20) % span) + span) % span) - 20; // out at one edge, in at the other
        const x = f.x * w + Math.sin(t * 0.5 + f.phase) * f.sway;
        g.globalAlpha = f.alpha;
        g.setTransform(dpr, 0, 0, dpr, x * dpr, f.y * dpr);
        if (f.img === crystal) g.rotate(t * f.spin + f.phase);
        g.drawImage(f.img, -f.size / 2, -f.size / 2, f.size, f.size);
      });
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (!onScreen || document.hidden) return;
      last = performance.now();
      scroll = window.scrollY;
      frame = requestAnimationFrame(tick);
    };

    const ro = new ResizeObserver(fit);
    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      run();
    });
    fit();
    ro.observe(canvas);
    io.observe(canvas);
    document.addEventListener("visibilitychange", run);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", run);
    };
  }, [ivory, reduce, per, max, follow]);

  if (reduce) return null;
  return <canvas ref={ref} className={`xm-snow ${className}`} aria-hidden="true" />;
};

export default Snow;
