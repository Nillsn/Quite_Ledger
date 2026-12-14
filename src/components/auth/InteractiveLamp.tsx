"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { getLampTheme, getNextLampThemeIndex } from "@/components/auth/lampThemes";
import { playLampSwitchSound } from "@/lib/lampSound";

const MAX_PULL_PX = 75;
const TRIGGER_THRESHOLD_PX = 38;
const TAP_TOLERANCE_PX = 6;

interface DustParticle {
  id: number;
  left: string;
  top: string;
  size: number;
  duration: number;
  delay: number;
  driftX: number;
  driftY: number;
  opacity: number;
}

const DUST_PARTICLES: readonly DustParticle[] = [
  { id: 1, left: "34%", top: "42%", size: 2.5, duration: 8.5, delay: 0.2, driftX: 14, driftY: -26, opacity: 0.55 },
  { id: 2, left: "41%", top: "54%", size: 2, duration: 10.2, delay: 1.4, driftX: -10, driftY: -32, opacity: 0.4 },
  { id: 3, left: "48%", top: "36%", size: 3, duration: 9.4, delay: 0.8, driftX: 18, driftY: -22, opacity: 0.5 },
  { id: 4, left: "53%", top: "62%", size: 1.8, duration: 11.6, delay: 2.1, driftX: 12, driftY: -30, opacity: 0.35 },
  { id: 5, left: "58%", top: "48%", size: 2.6, duration: 7.8, delay: 0.5, driftX: -14, driftY: -24, opacity: 0.6 },
  { id: 6, left: "63%", top: "70%", size: 2.2, duration: 12.1, delay: 3.0, driftX: 16, driftY: -34, opacity: 0.42 },
  { id: 7, left: "68%", top: "39%", size: 1.6, duration: 9.0, delay: 1.9, driftX: -8, driftY: -20, opacity: 0.45 },
  { id: 8, left: "73%", top: "56%", size: 2.8, duration: 10.8, delay: 0.9, driftX: 20, driftY: -28, opacity: 0.52 },
  { id: 9, left: "78%", top: "45%", size: 2, duration: 8.2, delay: 2.7, driftX: -12, driftY: -25, opacity: 0.38 },
  { id: 10, left: "84%", top: "64%", size: 2.4, duration: 11.2, delay: 1.1, driftX: 10, driftY: -32, opacity: 0.44 },
  { id: 11, left: "45%", top: "74%", size: 1.8, duration: 9.8, delay: 3.4, driftX: -15, driftY: -22, opacity: 0.32 },
  { id: 12, left: "56%", top: "28%", size: 2.2, duration: 10.5, delay: 0.4, driftX: 11, driftY: -18, opacity: 0.48 },
  { id: 13, left: "66%", top: "80%", size: 2.5, duration: 12.6, delay: 2.3, driftX: -10, driftY: -28, opacity: 0.36 },
  { id: 14, left: "76%", top: "73%", size: 1.7, duration: 8.9, delay: 1.6, driftX: 14, driftY: -24, opacity: 0.4 },
  { id: 15, left: "89%", top: "52%", size: 2.1, duration: 11.8, delay: 2.9, driftX: -11, driftY: -26, opacity: 0.34 },
  { id: 16, left: "38%", top: "66%", size: 2.0, duration: 9.2, delay: 4.0, driftX: 9, driftY: -20, opacity: 0.46 },
];

export interface InteractiveLampProps {
  /** Controlled lamp on/off state. Omit for uncontrolled internal state. */
  isOn?: boolean;
  /** Called whenever the lamp switches on or off. */
  onToggle?: (nextIsOn: boolean) => void;
  /** Controlled theme index into LAMP_THEMES. */
  themeIndex?: number;
  /** Called when the theme advances on OFF -> ON transitions. */
  onThemeChange?: (nextThemeIndex: number) => void;
  /** Initial uncontrolled on/off state (defaults to false). */
  defaultOn?: boolean;
  /** Initial uncontrolled theme index (defaults to 0 = Emerald). */
  defaultThemeIndex?: number;
  /** Mute the synthesized mechanical switch sound. */
  muted?: boolean;
  /** Hint text displayed near the pull-bead while the lamp is off. */
  offHint?: string;
  /** Subtle cue displayed near the pull-bead while the lamp is on. */
  onHint?: string;
  /** Secondary helper line for the on-state cue. */
  onSubHint?: string;
  /** Optional wrapper classes. */
  className?: string;
  /** Render only the lamp, SVG light cone, and dust motes without the standalone room backdrop. */
  embedded?: boolean;
  /** Optional sizing classes for the SVG lamp element (defaults to "max-w-[360px]"). */
  lampSvgClassName?: string;
  /** Optional content rendered inside the lit room beside/under the light cone. */
  children?: React.ReactNode;
}

export function InteractiveLamp({
  isOn: controlledIsOn,
  onToggle,
  themeIndex: controlledThemeIndex,
  onThemeChange,
  defaultOn = false,
  defaultThemeIndex = 0,
  muted = false,
  offHint = "Pull cord or tap lamp to sign in",
  onHint = "Switch light color",
  onSubHint = "Pull again or tap dots",
  className = "",
  embedded = false,
  lampSvgClassName = "max-w-[360px]",
  children,
}: InteractiveLampProps) {
  const rawUid = useId();
  const uid = rawUid.replace(/:/g, "");

  const [uncontrolledIsOn, setUncontrolledIsOn] = useState(defaultOn);
  const [uncontrolledThemeIndex, setUncontrolledThemeIndex] =
    useState(defaultThemeIndex);

  const isOn = controlledIsOn !== undefined ? controlledIsOn : uncontrolledIsOn;
  const activeThemeIndex =
    controlledThemeIndex !== undefined
      ? controlledThemeIndex
      : uncontrolledThemeIndex;
  const theme = getLampTheme(activeThemeIndex);

  const [pullY, setPullY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isCordFocused, setIsCordFocused] = useState(false);

  // Refs for pointer drag physics and spring snap-back
  const isOnRef = useRef(isOn);
  const themeIndexRef = useRef(activeThemeIndex);
  const hasLitOnceRef = useRef(Boolean(defaultOn || controlledIsOn));
  const dragActiveRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const startYRef = useRef(0);
  const maxDistanceRef = useRef(0);
  const triggeredInDragRef = useRef(false);
  const pullYRef = useRef(0);
  const velocityRef = useRef(0);
  const springRafRef = useRef<number | null>(null);

  useEffect(() => {
    isOnRef.current = isOn;
    if (isOn) {
      hasLitOnceRef.current = true;
    }
  }, [isOn]);

  useEffect(() => {
    themeIndexRef.current = activeThemeIndex;
  }, [activeThemeIndex]);

  const stopSpring = useCallback(() => {
    if (springRafRef.current !== null) {
      cancelAnimationFrame(springRafRef.current);
      springRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopSpring();
    };
  }, [stopSpring]);

  useEffect(() => {
    if (!isDragging || typeof document === "undefined") return;
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = "grabbing";
    return () => {
      document.body.style.cursor = prevCursor;
    };
  }, [isDragging]);

  const startSpringSnapBack = useCallback(
    (initialPull?: number) => {
      stopSpring();

      if (typeof initialPull === "number") {
        pullYRef.current = initialPull;
        setPullY(initialPull);
      }

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      if (prefersReducedMotion) {
        pullYRef.current = 0;
        velocityRef.current = 0;
        setPullY(0);
        return;
      }

      velocityRef.current = 0;
      let lastTime = performance.now();

      const step = (now: number) => {
        const dt = Math.min(0.032, Math.max(0.004, (now - lastTime) / 1000));
        lastTime = now;

        // Underdamped spring for crisp mechanical cord snap-back with subtle bounce
        const stiffness = 360;
        const damping = 18;
        const x = pullYRef.current;
        const v = velocityRef.current;

        const acceleration = -stiffness * x - damping * v;
        const nextV = v + acceleration * dt;
        const nextX = x + nextV * dt;

        // Prevent upward overshoot from clipping into the lamp shade
        const clampedX = Math.max(-7, Math.min(MAX_PULL_PX, nextX));

        pullYRef.current = clampedX;
        velocityRef.current = nextV;
        setPullY(clampedX);

        if (Math.abs(clampedX) < 0.25 && Math.abs(nextV) < 4) {
          pullYRef.current = 0;
          velocityRef.current = 0;
          setPullY(0);
          springRafRef.current = null;
          return;
        }

        springRafRef.current = requestAnimationFrame(step);
      };

      springRafRef.current = requestAnimationFrame(step);
    },
    [stopSpring]
  );

  const toggleLamp = useCallback(() => {
    const nextIsOn = !isOnRef.current;
    isOnRef.current = nextIsOn;

    if (nextIsOn) {
      if (hasLitOnceRef.current) {
        const nextTheme = getNextLampThemeIndex(themeIndexRef.current);
        themeIndexRef.current = nextTheme;
        if (controlledThemeIndex === undefined) {
          setUncontrolledThemeIndex(nextTheme);
        }
        onThemeChange?.(nextTheme);
      } else {
        hasLitOnceRef.current = true;
      }
    }

    if (controlledIsOn === undefined) {
      setUncontrolledIsOn(nextIsOn);
    }
    onToggle?.(nextIsOn);
    playLampSwitchSound(nextIsOn, muted);
  }, [controlledIsOn, controlledThemeIndex, muted, onThemeChange, onToggle]);

  const handleCordPointerDown = useCallback(
    (e: React.PointerEvent<SVGGElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      stopSpring();

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unavailable on synthetic events
      }

      dragActiveRef.current = true;
      pointerIdRef.current = e.pointerId;
      startYRef.current = e.clientY;
      maxDistanceRef.current = 0;
      triggeredInDragRef.current = false;
      setIsDragging(true);
    },
    [stopSpring]
  );

  const handleCordPointerMove = useCallback(
    (e: React.PointerEvent<SVGGElement>) => {
      if (!dragActiveRef.current || pointerIdRef.current !== e.pointerId) return;

      const deltaY = e.clientY - startYRef.current;
      maxDistanceRef.current = Math.max(
        maxDistanceRef.current,
        Math.abs(deltaY)
      );

      const clampedPull = Math.max(0, Math.min(MAX_PULL_PX, deltaY));
      pullYRef.current = clampedPull;
      setPullY(clampedPull);

      if (clampedPull >= TRIGGER_THRESHOLD_PX && !triggeredInDragRef.current) {
        triggeredInDragRef.current = true;
        toggleLamp();
      }
    },
    [toggleLamp]
  );

  const finishCordDrag = useCallback(
    (e: React.PointerEvent<SVGGElement>, isCancel = false) => {
      if (!dragActiveRef.current || pointerIdRef.current !== e.pointerId) return;

      dragActiveRef.current = false;
      pointerIdRef.current = null;
      setIsDragging(false);

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }

      const wasQuickTap =
        !isCancel &&
        !triggeredInDragRef.current &&
        maxDistanceRef.current <= TAP_TOLERANCE_PX;

      if (wasQuickTap) {
        toggleLamp();
        startSpringSnapBack(18);
        return;
      }

      if (pullYRef.current !== 0) {
        startSpringSnapBack();
      }
    },
    [startSpringSnapBack, toggleLamp]
  );

  const handleShadeClick = useCallback(() => {
    toggleLamp();
    startSpringSnapBack(16);
  }, [startSpringSnapBack, toggleLamp]);

  const handleCordClick = useCallback(
    (e: React.MouseEvent<SVGGElement>) => {
      // Only handle keyboard activation (detail === 0); pointer taps are handled in pointerUp
      if (e.detail === 0) {
        e.stopPropagation();
        toggleLamp();
        startSpringSnapBack(18);
      }
    },
    [startSpringSnapBack, toggleLamp]
  );

  const handleAccessibleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.code === "Space") {
        e.preventDefault();
        e.stopPropagation();
        toggleLamp();
        startSpringSnapBack(18);
      }
    },
    [startSpringSnapBack, toggleLamp]
  );

  // Tactile shade tilt: 0deg at rest -> up to 3deg downward tilt when pulled
  const positivePull = Math.max(0, pullY);
  const shadeTiltDeg = Math.min(3, (positivePull / MAX_PULL_PX) * 3);
  const cordX = 204;
  const cordAnchorY = 182 + shadeTiltDeg * 0.5;
  const beadY = 268 + pullY;
  const pullProgress = Math.min(1, positivePull / TRIGGER_THRESHOLD_PX);

  // Unique SVG defs IDs
  const shadeOuterGradId = `${uid}-shade-outer`;
  const shadeRimGradId = `${uid}-shade-rim`;
  const shadeInnerGradId = `${uid}-shade-inner`;
  const metalGradId = `${uid}-metal`;
  const armGradId = `${uid}-arm`;
  const baseGradId = `${uid}-base`;
  const bulbGradId = `${uid}-bulb`;
  const bulbGlowFilterId = `${uid}-bulb-glow`;
  const coneGradPrimaryId = `${uid}-cone-primary`;
  const coneGradCoreId = `${uid}-cone-core`;
  const coneBlurFilterId = `${uid}-cone-blur`;
  const beadGradId = `${uid}-bead`;

  return (
    <div
      className={
        embedded
          ? `relative overflow-visible text-white select-none ${className}`
          : `relative overflow-hidden bg-[#060911] text-white select-none ${className}`
      }
    >
      <style>{`
        @keyframes ql-dust-float {
          0%, 100% {
            transform: translate3d(0px, 0px, 0) scale(0.92);
            opacity: 0.12;
          }
          35% {
            opacity: 0.72;
          }
          50% {
            transform: translate3d(var(--ql-dx, 12px), var(--ql-dy, -26px), 0) scale(1.15);
            opacity: 0.58;
          }
          80% {
            opacity: 0.25;
          }
        }

        @keyframes ql-hint-pulse {
          0%, 100% {
            opacity: 0.55;
            transform: translateY(0px);
          }
          50% {
            opacity: 1;
            transform: translateY(3px);
          }
        }
      `}</style>

      {!embedded && (
        <>
          {/* Ambient Room Tint Layer (500ms smooth color transition) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-all duration-500 ease-out"
            style={{
              opacity: isOn ? 1 : 0,
              background: `radial-gradient(circle at 38% 36%, rgba(${theme.primaryRgb}, 0.24) 0%, ${theme.ambientTint} 44%, rgba(6, 9, 17, 0.96) 82%)`,
            }}
          />

          {/* Wide Atmospheric Light Wash Extending Rightward Across the Room */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 left-[14%] h-[130%] w-[92%] blur-3xl transition-opacity duration-500 ease-out"
            style={{
              opacity: isOn ? 0.85 : 0,
            }}
          >
            <div
              className="h-full w-full transition-colors duration-500 ease-out"
              style={{
                clipPath: "polygon(16% 24%, 28% 20%, 100% 62%, 100% 100%, 4% 100%)",
                background: `radial-gradient(ellipse at 24% 30%, rgba(${theme.bulbGlowRgb}, 0.34) 0%, rgba(${theme.primaryRgb}, 0.18) 38%, rgba(${theme.primaryRgb}, 0.04) 68%, transparent 86%)`,
              }}
            />
          </div>

          {/* Focused Right-Angled Conical Beam Overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 blur-2xl transition-opacity duration-500 ease-out"
            style={{
              opacity: isOn ? 0.68 : 0,
            }}
          >
            <div
              className="h-full w-full transition-colors duration-500 ease-out"
              style={{
                clipPath: "polygon(22% 33%, 30% 30%, 96% 84%, 44% 100%)",
                background: `linear-gradient(128deg, rgba(${theme.bulbGlowRgb}, 0.42) 0%, rgba(${theme.primaryRgb}, 0.16) 46%, transparent 86%)`,
              }}
            />
          </div>

          {/* Subtle Desk Surface Illumination Pool */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-4 left-[28%] h-24 w-[62%] rounded-full blur-2xl transition-all duration-500 ease-out"
            style={{
              opacity: isOn ? 0.72 : 0,
              background: `radial-gradient(ellipse at center, rgba(${theme.primaryRgb}, 0.26) 0%, rgba(${theme.primaryRgb}, 0.08) 52%, transparent 78%)`,
            }}
          />
        </>
      )}

      {/* Floating Illuminated Dust Motes */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ease-out ${
          embedded ? "overflow-visible" : "overflow-hidden"
        }`}
        style={{ opacity: isOn ? 1 : 0 }}
      >
        {DUST_PARTICLES.map((particle) => (
          <span
            key={particle.id}
            className="absolute rounded-full transition-colors duration-500"
            style={
              {
                left: particle.left,
                top: particle.top,
                width: `${particle.size}px`,
                height: `${particle.size}px`,
                backgroundColor: theme.bulbGlow,
                boxShadow: `0 0 ${particle.size * 3.2}px rgba(${theme.primaryRgb}, 0.75)`,
                opacity: particle.opacity,
                "--ql-dx": `${particle.driftX}px`,
                "--ql-dy": `${particle.driftY}px`,
                animation: `ql-dust-float ${particle.duration}s ease-in-out ${particle.delay}s infinite`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Dim Room Subtle Vignette When OFF */}
      {!embedded && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            opacity: isOn ? 0.2 : 0.75,
            background:
              "radial-gradient(circle at 30% 42%, rgba(30, 41, 59, 0.22) 0%, rgba(4, 7, 13, 0.88) 72%)",
          }}
        />
      )}

      {/* Foreground Stage: Desk Lamp + Optional Right-Side Content */}
      <div
        className={
          embedded
            ? "relative z-10 flex w-full flex-col items-center justify-center"
            : "relative z-10 flex w-full flex-col items-center justify-center gap-6 px-4 py-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:px-10"
        }
      >
        {/* Interactive SVG Desk Lamp */}
        <div
          className={
            embedded
              ? "relative flex w-full flex-col items-center"
              : "relative flex w-full max-w-[380px] shrink-0 flex-col items-center"
          }
        >
          <svg
            viewBox="0 0 380 430"
            className={`h-auto w-full overflow-visible transition-all duration-500 ease-out drop-shadow-[0_24px_40px_rgba(0,0,0,0.75)] ${lampSvgClassName}`}
            role="img"
            aria-label="Interactive pull-cord desk lamp"
          >
            <defs>
              {/* Matte Charcoal Shade Gradients */}
              <linearGradient
                id={shadeOuterGradId}
                x1="15%"
                y1="10%"
                x2="85%"
                y2="92%"
              >
                <stop offset="0%" stopColor="#334155" />
                <stop offset="32%" stopColor="#1e293b" />
                <stop offset="72%" stopColor="#0f172a" />
                <stop offset="100%" stopColor="#070b14" />
              </linearGradient>

              <linearGradient
                id={shadeRimGradId}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#475569" stopOpacity="0.65" />
                <stop offset="50%" stopColor="#1e293b" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#0f172a" stopOpacity="0.95" />
              </linearGradient>

              {/* Inner Shade Reflection (colored by active theme) */}
              <radialGradient
                id={shadeInnerGradId}
                cx="50%"
                cy="35%"
                r="65%"
              >
                <stop
                  offset="0%"
                  stopColor={isOn ? theme.bulbGlow : "#1e293b"}
                  stopOpacity={isOn ? 0.92 : 0.7}
                  style={{ transition: "stop-color 500ms ease, stop-opacity 500ms ease" }}
                />
                <stop
                  offset="55%"
                  stopColor={isOn ? theme.primary : "#0f172a"}
                  stopOpacity={isOn ? 0.45 : 0.88}
                  style={{ transition: "stop-color 500ms ease, stop-opacity 500ms ease" }}
                />
                <stop offset="100%" stopColor="#090d16" stopOpacity="0.98" />
              </radialGradient>

              {/* Brushed Gunmetal / Steel Joint Gradient */}
              <linearGradient id={metalGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#94a3b8" />
                <stop offset="45%" stopColor="#475569" />
                <stop offset="100%" stopColor="#1e293b" />
              </linearGradient>

              {/* Articulated Dark Arm Gradient */}
              <linearGradient id={armGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#334155" />
                <stop offset="45%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>

              {/* Weighted Base Gradient */}
              <linearGradient id={baseGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#334155" />
                <stop offset="50%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#090d16" />
              </linearGradient>

              {/* Bulb Core Glow */}
              <radialGradient id={bulbGradId} cx="50%" cy="45%" r="55%">
                <stop
                  offset="0%"
                  stopColor={isOn ? "#ffffff" : "#475569"}
                  style={{ transition: "stop-color 400ms ease" }}
                />
                <stop
                  offset="48%"
                  stopColor={isOn ? theme.bulbGlow : "#1e293b"}
                  style={{ transition: "stop-color 500ms ease" }}
                />
                <stop
                  offset="100%"
                  stopColor={isOn ? theme.primary : "#0f172a"}
                  stopOpacity={isOn ? 0.9 : 0.95}
                  style={{ transition: "stop-color 500ms ease" }}
                />
              </radialGradient>

              {/* Pull-Bead Metallic Gradient */}
              <radialGradient id={beadGradId} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#e2e8f0" />
                <stop offset="45%" stopColor="#64748b" />
                <stop offset="100%" stopColor="#1e293b" />
              </radialGradient>

              {/* Volumetric SVG Light Cone Gradients */}
              <linearGradient
                id={coneGradPrimaryId}
                x1="15%"
                y1="5%"
                x2="88%"
                y2="95%"
              >
                <stop
                  offset="0%"
                  stopColor={theme.bulbGlow}
                  stopOpacity="0.46"
                  style={{ transition: "stop-color 500ms ease" }}
                />
                <stop
                  offset="38%"
                  stopColor={theme.primary}
                  stopOpacity="0.2"
                  style={{ transition: "stop-color 500ms ease" }}
                />
                <stop
                  offset="100%"
                  stopColor={theme.primary}
                  stopOpacity="0"
                  style={{ transition: "stop-color 500ms ease" }}
                />
              </linearGradient>

              <linearGradient
                id={coneGradCoreId}
                x1="10%"
                y1="0%"
                x2="85%"
                y2="92%"
              >
                <stop
                  offset="0%"
                  stopColor="#ffffff"
                  stopOpacity="0.42"
                />
                <stop
                  offset="30%"
                  stopColor={theme.bulbGlow}
                  stopOpacity="0.22"
                  style={{ transition: "stop-color 500ms ease" }}
                />
                <stop
                  offset="85%"
                  stopColor={theme.primary}
                  stopOpacity="0"
                  style={{ transition: "stop-color 500ms ease" }}
                />
              </linearGradient>

              <filter
                id={bulbGlowFilterId}
                x="-120%"
                y="-120%"
                width="340%"
                height="340%"
              >
                <feGaussianBlur stdDeviation="10" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              <filter
                id={coneBlurFilterId}
                x="-30%"
                y="-30%"
                width="160%"
                height="160%"
              >
                <feGaussianBlur stdDeviation="14" />
              </filter>
            </defs>

            {/* Layered SVG Volumetric Light Cone (radiating downward & right) */}
            <g
              aria-hidden="true"
              style={{
                opacity: isOn ? 1 : 0,
                transition: "opacity 500ms ease-out",
                pointerEvents: "none",
              }}
            >
              {/* Soft wide outer cone aligned to rotated shade lip */}
              <polygon
                points="174,209 276,160 445,355 210,435"
                fill={`url(#${coneGradPrimaryId})`}
                filter={`url(#${coneBlurFilterId})`}
              />
              {/* Focused inner beam */}
              <polygon
                points="194,198 258,168 395,372 246,426"
                fill={`url(#${coneGradCoreId})`}
                filter={`url(#${coneBlurFilterId})`}
              />
            </g>

            {/* Dynamic Desk Cast Shadow, Contact Occlusion & Base Light Reflection */}
            <g aria-hidden="true">
              {/* Directional cast shadow projecting softly left away from light cone */}
              <ellipse
                cx="106"
                cy="397"
                rx="78"
                ry="13"
                fill="#010308"
                filter={`url(#${coneBlurFilterId})`}
                style={{
                  opacity: isOn ? 0.92 : 0.45,
                  transform: isOn
                    ? `translate(${(-10 - shadeTiltDeg * 1.1).toFixed(2)}px, 1px) scaleX(1.08)`
                    : "translate(0px, 0px) scaleX(0.92)",
                  transformOrigin: "112px 396px",
                  transition: "opacity 500ms ease, transform 500ms ease",
                }}
              />
              {/* Crisp contact occlusion directly beneath the weighted base */}
              <ellipse
                cx="112"
                cy="395"
                rx="66"
                ry="11.5"
                fill="#020409"
                style={{
                  opacity: isOn ? 0.95 : 0.72,
                  transition: "opacity 500ms ease",
                }}
              />
              {/* Subtle colored bounce glow pooling near base front/right edge */}
              <ellipse
                cx="154"
                cy="396"
                rx="54"
                ry="10"
                fill={theme.primary}
                filter={`url(#${coneBlurFilterId})`}
                style={{
                  opacity: isOn ? 0.24 : 0,
                  transition: "opacity 500ms ease, fill 500ms ease",
                }}
              />
              {/* Wider desk surface light wash */}
              <ellipse
                cx="235"
                cy="398"
                rx="125"
                ry="16"
                fill={theme.primary}
                style={{
                  opacity: isOn ? 0.16 : 0,
                  transition: "opacity 500ms ease, fill 500ms ease",
                }}
                filter={`url(#${coneBlurFilterId})`}
              />
            </g>

            {/* Weighted Circular Desk Base */}
            <g aria-hidden="true">
              {/* Outer bottom lip */}
              <ellipse
                cx="112"
                cy="388"
                rx="60"
                ry="12"
                fill="#0b1120"
                stroke="#334155"
                strokeWidth="1.2"
              />
              {/* Base tapered body */}
              <path
                d="M 54 385 C 58 369, 166 369, 170 385 C 166 394, 58 394, 54 385 Z"
                fill={`url(#${baseGradId})`}
              />
              {/* Top bevel highlight */}
              <ellipse
                cx="112"
                cy="374"
                rx="46"
                ry="8.5"
                fill="#1e293b"
                stroke="#475569"
                strokeWidth="0.9"
                strokeOpacity="0.65"
              />
              {/* Colored specular catchlight on right edge of base facing the bulb */}
              <path
                d="M 122 366 C 147 367, 165 373, 168 383"
                fill="none"
                stroke={theme.bulbGlow}
                strokeWidth="1.35"
                strokeLinecap="round"
                style={{
                  opacity: isOn ? 0.36 : 0,
                  transition: "opacity 500ms ease, stroke 500ms ease",
                }}
              />
              {/* Base collar */}
              <rect
                x="100"
                y="357"
                width="24"
                height="16"
                rx="4"
                fill={`url(#${metalGradId})`}
              />
              <ellipse cx="112" cy="357" rx="12" ry="3.2" fill="#64748b" />
            </g>

            {/* Articulated Lower Arm (Base Pivot -> Elbow Pivot) */}
            <g aria-hidden="true">
              {/* Twin parallel architectural struts */}
              <line
                x1="107"
                y1="358"
                x2="58"
                y2="236"
                stroke={`url(#${armGradId})`}
                strokeWidth="7.5"
                strokeLinecap="round"
              />
              <line
                x1="117"
                y1="358"
                x2="68"
                y2="236"
                stroke="#0b1120"
                strokeWidth="6"
                strokeLinecap="round"
              />
              <line
                x1="106"
                y1="355"
                x2="57"
                y2="238"
                stroke="#64748b"
                strokeOpacity="0.35"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              {/* Tension spring accent near base */}
              <line
                x1="97"
                y1="340"
                x2="82"
                y2="300"
                stroke="#64748b"
                strokeWidth="1.6"
                strokeDasharray="2.5 2.5"
                strokeLinecap="round"
              />
            </g>

            {/* Articulated Upper Arm (Elbow Pivot -> Neck Swivel) */}
            <g aria-hidden="true">
              <line
                x1="63"
                y1="236"
                x2="168"
                y2="126"
                stroke={`url(#${armGradId})`}
                strokeWidth="9.5"
                strokeLinecap="round"
              />
              <line
                x1="62"
                y1="233"
                x2="165"
                y2="124"
                stroke="#94a3b8"
                strokeOpacity="0.28"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </g>

            {/* Metallic Pivot Joints (Base & Elbow) */}
            <g aria-hidden="true">
              {/* Base Pivot */}
              <circle
                cx="112"
                cy="358"
                r="10.5"
                fill={`url(#${metalGradId})`}
                stroke="#0f172a"
                strokeWidth="1.5"
              />
              <circle cx="112" cy="358" r="4.2" fill="#cbd5e1" opacity="0.7" />
              <circle cx="112" cy="358" r="2" fill="#0f172a" />

              {/* Elbow Pivot */}
              <circle
                cx="63"
                cy="236"
                r="12.5"
                fill={`url(#${metalGradId})`}
                stroke="#0f172a"
                strokeWidth="1.8"
              />
              <circle
                cx="63"
                cy="236"
                r="7.5"
                fill="#1e293b"
                stroke="#94a3b8"
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              <circle cx="63" cy="236" r="3.4" fill="#cbd5e1" opacity="0.85" />
            </g>

            {/* Hanging Vertical Pull-Cord & Weighted Pull-Bead */}
            <g
              className={`touch-none outline-none ${
                isDragging ? "cursor-grabbing" : "cursor-grab"
              }`}
              style={{
                cursor: isDragging ? "grabbing" : "grab",
                pointerEvents: "all",
              }}
              role="switch"
              tabIndex={0}
              aria-checked={isOn}
              aria-label={
                isOn
                  ? "Lamp switch on. Pull cord or press Enter or Space to toggle off; pull again or tap top-right color dots to switch light color."
                  : "Lamp switch off. Pull cord or press Enter or Space to turn lamp on."
              }
              onPointerDown={handleCordPointerDown}
              onPointerMove={handleCordPointerMove}
              onPointerUp={(e) => finishCordDrag(e, false)}
              onPointerCancel={(e) => finishCordDrag(e, true)}
              onClick={handleCordClick}
              onKeyDown={handleAccessibleKeyDown}
              onFocus={(e) => {
                try {
                  if (e.currentTarget.matches(":focus-visible")) {
                    setIsCordFocused(true);
                  }
                } catch {
                  setIsCordFocused(true);
                }
              }}
              onBlur={() => setIsCordFocused(false)}
            >
              <title>
                {isOn
                  ? "Switch light color — pull again or tap top-right color dots"
                  : "Pull cord or press Enter / Space to turn on lamp"}
              </title>

              {/* Generous invisible hit area (>=48x48 CSS px even on 360px mobile) */}
              <rect
                x={cordX - 36}
                y={cordAnchorY - 6}
                width="72"
                height={Math.max(128, beadY - cordAnchorY + 52)}
                rx="36"
                fill="transparent"
                style={{ pointerEvents: "all" }}
              />
              <circle
                cx={cordX}
                cy={beadY + 8}
                r="36"
                fill="transparent"
                style={{ pointerEvents: "all" }}
              />

              {/* Accessible keyboard focus-visible halo around pull bead */}
              {isCordFocused && (
                <circle
                  cx={cordX}
                  cy={beadY + 8}
                  r="17"
                  fill="none"
                  stroke={theme.bulbGlow}
                  strokeWidth="2"
                  opacity="0.92"
                />
              )}

              {/* Subtle tension progress ring around bead while dragging */}
              {isDragging && (
                <circle
                  cx={cordX}
                  cy={beadY + 9}
                  r={14 + pullProgress * 5}
                  fill="none"
                  stroke={
                    pullProgress >= 1 ? theme.bulbGlow : "rgba(148,163,184,0.45)"
                  }
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                  opacity={0.35 + pullProgress * 0.55}
                />
              )}

              {/* Metallic Eyelet under Shade */}
              <circle
                cx={cordX}
                cy={cordAnchorY}
                r="3.2"
                fill={`url(#${metalGradId})`}
              />

              {/* Braided / Beaded Vertical Pull-Cord */}
              <line
                x1={cordX}
                y1={cordAnchorY + 2}
                x2={cordX}
                y2={beadY}
                stroke="#94a3b8"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <line
                x1={cordX}
                y1={cordAnchorY + 4}
                x2={cordX}
                y2={beadY - 2}
                stroke="#e2e8f0"
                strokeOpacity="0.45"
                strokeWidth="1"
                strokeDasharray="2 3"
                strokeLinecap="round"
              />

              {/* Weighted Pull-Bead Assembly */}
              <g transform={`translate(${cordX}, ${beadY})`}>
                {/* Bead top collar */}
                <rect
                  x="-3.5"
                  y="-1"
                  width="7"
                  height="4.5"
                  rx="1.5"
                  fill="#94a3b8"
                />
                {/* Weighted acorn/bell pull-bead */}
                <path
                  d="M -5.5 3.5 C -6.5 9, -6.8 14.5, 0 16.5 C 6.8 14.5, 6.5 9, 5.5 3.5 Z"
                  fill={`url(#${beadGradId})`}
                  stroke="#0f172a"
                  strokeWidth="1"
                />
                {/* Specular highlight */}
                <ellipse
                  cx="-2"
                  cy="8.5"
                  rx="1.4"
                  ry="3.6"
                  fill="#ffffff"
                  opacity="0.45"
                />
                {/* Subtle accent indicator ring on bead */}
                <ellipse
                  cx="0"
                  cy="12.2"
                  rx="4.3"
                  ry="1.2"
                  fill={isOn ? theme.primary : "#64748b"}
                  style={{
                    opacity: isOn ? 0.9 : 0.45,
                    transition: "fill 500ms ease, opacity 300ms ease",
                  }}
                />
              </g>
            </g>

            {/* Lamp Shade & Glowing Bulb Assembly (tilts 1-3deg when cord pulled) */}
            <g
              transform={`rotate(${shadeTiltDeg.toFixed(2)}, 168, 126)`}
              className="cursor-pointer outline-none"
              role="button"
              tabIndex={0}
              aria-pressed={isOn}
              aria-label={
                isOn ? "Tap lamp shade to turn off" : "Tap lamp shade to turn on"
              }
              onClick={handleShadeClick}
              onKeyDown={handleAccessibleKeyDown}
            >
              {/* Neck Swivel Joint */}
              <circle
                cx="168"
                cy="126"
                r="10"
                fill={`url(#${metalGradId})`}
                stroke="#0f172a"
                strokeWidth="1.5"
              />
              <circle cx="168" cy="126" r="3.6" fill="#cbd5e1" opacity="0.8" />

              {/* Short Neck Bracket into Shade Crown */}
              <path
                d="M 173 122 L 195 112 L 200 124 L 176 132 Z"
                fill={`url(#${metalGradId})`}
              />

              {/* Shade Crown Housing (Rear Cap) */}
              <g transform="rotate(-26, 214, 146)">
                <path
                  d="M 192 98 C 192 84, 222 84, 222 98 L 226 116 L 188 116 Z"
                  fill="#1e293b"
                  stroke="#334155"
                  strokeWidth="1"
                />
                {/* Metallic trim ring */}
                <rect
                  x="187"
                  y="113"
                  width="40"
                  height="5"
                  rx="2.5"
                  fill={`url(#${metalGradId})`}
                />

                {/* Main Matte Charcoal Dome Shade */}
                <path
                  d="M 186 118 C 168 124, 152 152, 148 186 L 266 186 C 262 152, 246 124, 228 118 Z"
                  fill={`url(#${shadeOuterGradId})`}
                  stroke="#334155"
                  strokeOpacity="0.55"
                  strokeWidth="1.1"
                />

                {/* Subtle Matte Specular Rim Along Left Curve */}
                <path
                  d="M 187 122 C 173 130, 160 152, 156 179"
                  fill="none"
                  stroke="#94a3b8"
                  strokeOpacity="0.22"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />

                {/* Shade Opening Ellipse (Inner Cavity) */}
                <ellipse
                  cx="207"
                  cy="186"
                  rx="59"
                  ry="15"
                  fill={`url(#${shadeInnerGradId})`}
                  stroke={`url(#${shadeRimGradId})`}
                  strokeWidth="2"
                />

                {/* Glowing Bulb Core Inside Shade */}
                <g
                  filter={isOn ? `url(#${bulbGlowFilterId})` : undefined}
                  style={{ transition: "opacity 300ms ease" }}
                >
                  {/* Bulb aura */}
                  <ellipse
                    cx="207"
                    cy="178"
                    rx={isOn ? 28 : 14}
                    ry={isOn ? 16 : 9}
                    fill={isOn ? theme.primary : "#1e293b"}
                    style={{
                      opacity: isOn ? 0.52 : 0.35,
                      transition: "all 500ms ease",
                    }}
                  />
                  {/* Bulb glass core */}
                  <ellipse
                    cx="207"
                    cy="176"
                    rx="15"
                    ry="11"
                    fill={`url(#${bulbGradId})`}
                  />
                  {/* Hot filament / LED center */}
                  <ellipse
                    cx="207"
                    cy="175"
                    rx="7"
                    ry="4.5"
                    fill="#ffffff"
                    style={{
                      opacity: isOn ? 0.95 : 0.12,
                      transition: "opacity 350ms ease",
                    }}
                  />
                </g>

                {/* Subtle theme rim bounce along front lip when ON */}
                <path
                  d="M 151 187 C 172 201, 242 201, 263 187"
                  fill="none"
                  stroke={theme.bulbGlow}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  style={{
                    opacity: isOn ? 0.55 : 0,
                    transition: "opacity 500ms ease, stroke 500ms ease",
                  }}
                />
              </g>
            </g>
          </svg>

          {/* Subtle Pulsing Hint Near Pull-Bead While OFF */}
          <div
            aria-hidden={isOn}
            className={`pointer-events-none absolute left-[59%] top-[61%] max-w-[118px] sm:max-w-[176px] rounded-xl border border-white/10 bg-slate-900/85 px-2.5 py-1.5 text-[10.5px] sm:px-3 sm:text-[11px] font-medium leading-snug tracking-wide text-slate-200 shadow-lg backdrop-blur-sm transition-all duration-300 ${
              isOn || isDragging
                ? "translate-x-1 opacity-0"
                : "translate-x-0 opacity-100"
            }`}
            style={
              !isOn && !isDragging
                ? { animation: "ql-hint-pulse 2.4s ease-in-out infinite" }
                : undefined
            }
          >
            <div className="flex items-start gap-1.5 sm:gap-2">
              <span
                className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
                style={{
                  backgroundColor: theme.primary,
                  boxShadow: `0 0 8px ${theme.primary}`,
                }}
              />
              <span>{offHint}</span>
            </div>
          </div>

          {/* Subtle "Switch light color" Discovery Cue While ON */}
          <div
            aria-hidden={!isOn}
            className={`pointer-events-none absolute left-[59%] top-[61%] max-w-[120px] sm:max-w-[180px] rounded-xl border border-white/[0.08] bg-slate-900/75 px-2.5 py-1.5 shadow-lg backdrop-blur-sm transition-all duration-500 ${
              isOn && !isDragging
                ? "translate-y-0 opacity-85"
                : "translate-y-1 opacity-0"
            }`}
          >
            <div className="flex items-start gap-1.5 sm:gap-2">
              <span
                className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full transition-colors duration-500"
                style={{
                  backgroundColor: theme.primary,
                  boxShadow: `0 0 8px ${theme.primary}`,
                }}
              />
              <div className="min-w-0">
                <p className="text-[10.5px] sm:text-[11px] font-semibold leading-tight tracking-wide text-slate-200">
                  {onHint}
                </p>
                <p className="mt-0.5 text-[9.5px] sm:text-[10px] leading-tight text-slate-400">
                  {onSubHint}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Optional Lit-Room Content Slot (for future auth card integration) */}
        {children ? (
          <div className="relative z-10 w-full max-w-md flex-1">{children}</div>
        ) : null}
      </div>
    </div>
  );
}
