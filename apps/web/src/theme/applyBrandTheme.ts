import { brand } from "../brand";

const map: Record<string, string> = {
  "--color-primary": brand.colors.primary,
  "--color-primary-dark": brand.colors.primaryDark,
  "--color-primary-alt": brand.colors.primaryAlt,
  "--color-primary-soft": brand.colors.primarySoft,
  "--color-accent": brand.colors.accent,
  "--color-accent-bright": brand.colors.accentBright,
  "--color-surface": brand.colors.surface,
  "--color-surface-warm": brand.colors.surfaceWarm,
  "--color-surface-muted": brand.colors.surfaceMuted,
  "--color-text": brand.colors.text,
  "--color-text-muted": brand.colors.textMuted,
  "--color-border": brand.colors.border,
  "--color-success": brand.colors.success,
  "--color-warning": brand.colors.warning,
  "--color-danger": brand.colors.danger,
  "--color-info": brand.colors.info
};

export function applyBrandTheme(): void {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(map)) {
    root.style.setProperty(key, value);
  }
  document.title = brand.airlineName;
}
