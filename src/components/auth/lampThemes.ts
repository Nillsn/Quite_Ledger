export interface LampTheme {
  id: string;
  name: string;
  /** Primary accent color (hex) */
  primary: string;
  /** Inner bulb core glow color (hex) */
  bulbGlow: string;
  /** Primary action button background (hex) */
  buttonBg: string;
  /** Primary action button hover background (hex) */
  buttonHoverBg: string;
  /** Foreground text color on primary action button (hex) */
  buttonText: string;
  /** Dark ambient room tint overlay (CSS color/rgba) */
  ambientTint: string;
  /** RGB triplet string ("r, g, b") for layered alpha gradients */
  primaryRgb: string;
  /** RGB triplet string ("r, g, b") for bulb glow gradients */
  bulbGlowRgb: string;
  /** Subtle focus/border ring color */
  ringColor: string;
}

export const LAMP_THEMES: readonly LampTheme[] = [
  {
    id: "emerald",
    name: "Emerald",
    primary: "#10b981",
    bulbGlow: "#6ee7b7",
    buttonBg: "#059669",
    buttonHoverBg: "#047857",
    buttonText: "#ffffff",
    ambientTint: "rgba(6, 78, 59, 0.34)",
    primaryRgb: "16, 185, 129",
    bulbGlowRgb: "110, 231, 183",
    ringColor: "rgba(16, 185, 129, 0.35)",
  },
  {
    id: "warm-gold",
    name: "Warm Gold",
    primary: "#f59e0b",
    bulbGlow: "#fde68a",
    buttonBg: "#e5a93c",
    buttonHoverBg: "#d97706",
    buttonText: "#0f172a",
    ambientTint: "rgba(120, 53, 15, 0.32)",
    primaryRgb: "245, 158, 11",
    bulbGlowRgb: "253, 230, 138",
    ringColor: "rgba(245, 158, 11, 0.35)",
  },
  {
    id: "electric-cyan",
    name: "Electric Cyan",
    primary: "#38bdf8",
    bulbGlow: "#bae6fd",
    buttonBg: "#0284c7",
    buttonHoverBg: "#0369a1",
    buttonText: "#ffffff",
    ambientTint: "rgba(12, 74, 110, 0.34)",
    primaryRgb: "56, 189, 248",
    bulbGlowRgb: "186, 230, 253",
    ringColor: "rgba(56, 189, 248, 0.35)",
  },
  {
    id: "neon-rose",
    name: "Neon Rose",
    primary: "#f43f5e",
    bulbGlow: "#fda4af",
    buttonBg: "#e11d48",
    buttonHoverBg: "#be123c",
    buttonText: "#ffffff",
    ambientTint: "rgba(136, 19, 55, 0.32)",
    primaryRgb: "244, 63, 94",
    bulbGlowRgb: "253, 164, 175",
    ringColor: "rgba(244, 63, 94, 0.35)",
  },
  {
    id: "soft-violet",
    name: "Soft Violet",
    primary: "#a855f7",
    bulbGlow: "#e9d5ff",
    buttonBg: "#9333ea",
    buttonHoverBg: "#7e22ce",
    buttonText: "#ffffff",
    ambientTint: "rgba(88, 28, 135, 0.34)",
    primaryRgb: "168, 85, 247",
    bulbGlowRgb: "233, 213, 255",
    ringColor: "rgba(168, 85, 247, 0.35)",
  },
  {
    id: "pearl-white",
    name: "Pearl White",
    primary: "#f8fafc",
    bulbGlow: "#ffffff",
    buttonBg: "#e2e8f0",
    buttonHoverBg: "#cbd5e1",
    buttonText: "#0f172a",
    ambientTint: "rgba(148, 163, 184, 0.2)",
    primaryRgb: "248, 250, 252",
    bulbGlowRgb: "255, 255, 255",
    ringColor: "rgba(226, 232, 240, 0.45)",
  },
] as const;

/**
 * Advances sequentially to the next distinct lamp theme index whenever the lamp
 * is switched from OFF to ON, cycling back to Emerald after Pearl White.
 */
export function getNextLampThemeIndex(currentIndex: number): number {
  const count = LAMP_THEMES.length;
  if (count <= 1) return 0;
  const safeIndex = Number.isFinite(currentIndex)
    ? ((Math.trunc(currentIndex) % count) + count) % count
    : 0;
  return (safeIndex + 1) % count;
}

export function getLampTheme(index: number): LampTheme {
  const count = LAMP_THEMES.length;
  const safeIndex = Number.isFinite(index)
    ? ((Math.trunc(index) % count) + count) % count
    : 0;
  return LAMP_THEMES[safeIndex];
}
