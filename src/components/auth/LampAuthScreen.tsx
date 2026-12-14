"use client";

import React, { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { FirebaseConfigNotice } from "@/components/FirebaseConfigNotice";
import { InteractiveLamp } from "@/components/auth/InteractiveLamp";
import { LampAuthCard, type AuthMode } from "@/components/auth/LampAuthCard";
import { getLampTheme } from "@/components/auth/lampThemes";
import { cn } from "@/lib/utils";

export interface LampAuthScreenProps {
  /** Initial authentication mode ("signin" on /login, "signup" on /signup). */
  initialMode?: AuthMode;
}

/**
 * Full-screen interactive desk-lamp authentication experience.
 * Pull the cord or tap the lamp shade to illuminate the studio, cycle light
 * themes automatically, and reveal the QuiteLedger sign-in / sign-up card.
 */
export function LampAuthScreen({
  initialMode = "signin",
}: LampAuthScreenProps) {
  const { isConfigured } = useAuth();

  const [isLampOn, setIsLampOn] = useState(false);
  const [themeIndex, setThemeIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const [mode, setMode] = useState<AuthMode>(initialMode);

  const activeTheme = getLampTheme(themeIndex);

  if (!isConfigured) {
    return <FirebaseConfigNotice />;
  }

  return (
    <div
      className="relative flex min-h-dvh w-full flex-col overflow-x-clip overflow-y-auto bg-[#060911] text-white"
      style={{ colorScheme: "dark" }}
    >
      {/* Ambient Room Tint Layer (500ms smooth color transition) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 transition-all duration-500 ease-out"
        style={{
          opacity: isLampOn ? 1 : 0,
          background: `radial-gradient(circle at 34% 38%, rgba(${activeTheme.primaryRgb}, 0.24) 0%, ${activeTheme.ambientTint} 44%, rgba(6, 9, 17, 0.96) 84%)`,
        }}
      />

      {/* Wide Atmospheric Light Wash Extending Rightward Across the Room */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-12 left-[10%] h-[130%] w-[96%] blur-3xl transition-opacity duration-500 ease-out"
        style={{
          opacity: isLampOn ? 0.85 : 0,
        }}
      >
        <div
          className="h-full w-full transition-colors duration-500 ease-out"
          style={{
            clipPath: "polygon(16% 24%, 28% 20%, 100% 62%, 100% 100%, 4% 100%)",
            background: `radial-gradient(ellipse at 24% 30%, rgba(${activeTheme.bulbGlowRgb}, 0.34) 0%, rgba(${activeTheme.primaryRgb}, 0.18) 38%, rgba(${activeTheme.primaryRgb}, 0.04) 68%, transparent 86%)`,
          }}
        />
      </div>

      {/* Focused Right-Angled Conical Beam Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 blur-2xl transition-opacity duration-500 ease-out"
        style={{
          opacity: isLampOn ? 0.68 : 0,
        }}
      >
        <div
          className="h-full w-full transition-colors duration-500 ease-out"
          style={{
            clipPath: "polygon(22% 33%, 30% 30%, 96% 84%, 44% 100%)",
            background: `linear-gradient(128deg, rgba(${activeTheme.bulbGlowRgb}, 0.42) 0%, rgba(${activeTheme.primaryRgb}, 0.16) 46%, transparent 86%)`,
          }}
        />
      </div>

      {/* Subtle Desk Surface Illumination Pool */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-4 left-[22%] h-28 w-[68%] rounded-full blur-2xl transition-all duration-500 ease-out"
        style={{
          opacity: isLampOn ? 0.72 : 0,
          background: `radial-gradient(ellipse at center, rgba(${activeTheme.primaryRgb}, 0.26) 0%, rgba(${activeTheme.primaryRgb}, 0.08) 52%, transparent 78%)`,
        }}
      />

      {/* Dim Room Vignette When OFF */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 transition-opacity duration-500"
        style={{
          opacity: isLampOn ? 0.2 : 0.76,
          background:
            "radial-gradient(circle at 30% 42%, rgba(30, 41, 59, 0.22) 0%, rgba(4, 7, 13, 0.9) 74%)",
        }}
      />

      {/* Top Studio Controls Bar */}
      <header className="safe-area-top pointer-events-none fixed inset-x-0 top-0 z-30">
        <div className="mx-auto flex w-full max-w-6xl items-start justify-between gap-2 px-3 pt-3 sm:px-6 sm:pt-5">
          {/* Left Status Pill */}
          <div className="pointer-events-auto inline-flex min-w-0 items-center gap-2 rounded-full border border-white/10 bg-[#0b0f19]/75 px-3 py-1.5 text-[11px] font-medium text-slate-300 shadow-lg backdrop-blur-md">
            <span
              className="h-2 w-2 shrink-0 rounded-full transition-all duration-500"
              style={{
                backgroundColor: isLampOn ? activeTheme.primary : "#475569",
                boxShadow: isLampOn
                  ? `0 0 10px rgba(${activeTheme.primaryRgb}, 0.9)`
                  : "none",
              }}
            />
            <span className="truncate">
              <span className="hidden text-slate-500 sm:inline">Light: </span>
              {isLampOn ? activeTheme.name : "Off"}
            </span>
          </div>

          {/* Right Sound Mute Toggle */}
          <div className="pointer-events-auto flex items-center">
            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              aria-pressed={muted}
              aria-label={
                muted ? "Unmute lamp switch sound" : "Mute lamp switch sound"
              }
              title={muted ? "Unmute switch sound" : "Mute switch sound"}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#0b0f19]/80 text-slate-300 shadow-lg backdrop-blur-md transition-colors hover:border-white/20 hover:text-white active:scale-95 sm:h-10 sm:w-10"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-slate-400" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Studio Stage */}
      <main className="safe-area-bottom relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-4 px-4 pt-16 pb-8 sm:gap-6 sm:px-6 sm:pt-20 sm:pb-10 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:px-10">
        {/* Interactive Pull-Cord Desk Lamp */}
        <div className="relative flex w-full max-w-[270px] shrink-0 flex-col items-center sm:max-w-[330px] lg:max-w-[380px]">
          <InteractiveLamp
            embedded
            isOn={isLampOn}
            onToggle={setIsLampOn}
            themeIndex={themeIndex}
            onThemeChange={setThemeIndex}
            muted={muted}
            lampSvgClassName="max-w-[260px] sm:max-w-[320px] lg:max-w-[360px]"
          />
        </div>

        {/* Illuminated Auth Card Slot */}
        <div
          aria-hidden={!isLampOn}
          inert={!isLampOn}
          className={cn(
            "grid w-full max-w-[430px] transition-[grid-template-rows,opacity,transform] duration-500 ease-out lg:flex-1 lg:grid-rows-[1fr]",
            isLampOn
              ? "pointer-events-auto grid-rows-[1fr] translate-y-0 scale-100 opacity-100"
              : "pointer-events-none grid-rows-[0fr] translate-y-2 scale-[0.985] opacity-0"
          )}
        >
          <div
            className={cn(
              "min-h-0 lg:overflow-visible",
              isLampOn ? "overflow-visible" : "overflow-hidden"
            )}
          >
            <LampAuthCard
              theme={activeTheme}
              isLampOn={isLampOn}
              mode={mode}
              onModeChange={setMode}
            />
          </div>
        </div>
      </main>
    </div>
  );
}

export default LampAuthScreen;
