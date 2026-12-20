export type StudioThemeId = 'obsidian' | 'blueprint' | 'phosphor' | 'dojo';

export interface StudioThemePreset {
  id: StudioThemeId;
  label: string;
  bgVoid: string;
  bgSecondary: string;
  bgElevated: string;
  accent: string;
  accentRgb: [number, number, number];
  lineRgb: [number, number, number];
  mineral: string;
}

export const STUDIO_THEMES: Record<StudioThemeId, StudioThemePreset> = {
  obsidian: {
    id: 'obsidian',
    label: 'Obsidian Bronze',
    bgVoid: '#08090B',
    bgSecondary: '#101114',
    bgElevated: '#17191C',
    accent: '#B49A76',
    accentRgb: [196, 154, 98],
    lineRgb: [153, 119, 73],
    mineral: '#4ADE80',
  },
  blueprint: {
    id: 'blueprint',
    label: 'Blueprint CAD',
    bgVoid: '#060A10',
    bgSecondary: '#0C121D',
    bgElevated: '#121A29',
    accent: '#38BDF8',
    accentRgb: [56, 189, 248],
    lineRgb: [32, 130, 186],
    mineral: '#2DD4BF',
  },
  phosphor: {
    id: 'phosphor',
    label: 'Phosphor CRT',
    bgVoid: '#050B07',
    bgSecondary: '#0A140E',
    bgElevated: '#101E16',
    accent: '#34D399',
    accentRgb: [52, 211, 153],
    lineRgb: [30, 148, 102],
    mineral: '#4ADE80',
  },
  dojo: {
    id: 'dojo',
    label: 'Dojo Violet',
    bgVoid: '#090612',
    bgSecondary: '#110C20',
    bgElevated: '#19122D',
    accent: '#C084FC',
    accentRgb: [192, 132, 252],
    lineRgb: [134, 82, 198],
    mineral: '#A855F7',
  },
};

export function parseThemePrompt(raw: string): StudioThemeId | null {
  const q = raw.trim().toLowerCase();
  if (!q) return null;
  if (/(blueprint|cad|cyan|arch|ulpin|blue)/.test(q)) return 'blueprint';
  if (/(phosphor|green|matrix|crt|terminal|hack)/.test(q)) return 'phosphor';
  if (/(dojo|violet|purple|cyber|arcade|gaming|neon)/.test(q)) return 'dojo';
  if (/(obsidian|bronze|default|reset|dark|gold|luxury)/.test(q)) return 'obsidian';
  return null;
}

class LocalStudioThemeEngine {
  private current: StudioThemeId = 'obsidian';
  private readonly listeners = new Set<(preset: StudioThemePreset) => void>();

  public getTheme(): StudioThemePreset {
    return STUDIO_THEMES[this.current];
  }

  public getThemeId(): StudioThemeId {
    return this.current;
  }

  public setTheme(id: StudioThemeId): StudioThemePreset {
    this.current = id;
    const preset = STUDIO_THEMES[id];
    const root = document.documentElement;
    root.style.setProperty('--bg-void', preset.bgVoid);
    root.style.setProperty('--bg-secondary', preset.bgSecondary);
    root.style.setProperty('--bg-elevated', preset.bgElevated);
    root.style.setProperty('--accent-bronze', preset.accent);
    root.style.setProperty(
      '--accent-bronze-tint',
      `rgba(${preset.accentRgb[0]}, ${preset.accentRgb[1]}, ${preset.accentRgb[2]}, 0.12)`
    );
    root.style.setProperty(
      '--accent-bronze-border',
      `rgba(${preset.accentRgb[0]}, ${preset.accentRgb[1]}, ${preset.accentRgb[2]}, 0.38)`
    );
    root.style.setProperty('--mineral-green', preset.mineral);
    document.body.dataset.studioTheme = id;

    for (const cb of this.listeners) cb(preset);
    return preset;
  }

  public applyPrompt(promptText: string): StudioThemePreset | null {
    const matched = parseThemePrompt(promptText);
    if (!matched) return null;
    return this.setTheme(matched);
  }

  public subscribe(cb: (preset: StudioThemePreset) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}

export const StudioThemeEngine = new LocalStudioThemeEngine();
