export interface Settings {
  /** 0-1. */
  music: number;
  sfx: number;
  /** Ekran sarsıntısı. */
  shake: boolean;
}

const KEY = 'omuz-omuza-ayarlar';

/** Kayıtlı ayarları okur; eksik ya da bozuk alanlar varsayılana döner. */
export function loadSettings(
  storage: Pick<Storage, 'getItem'>,
  reducedMotion: boolean,
): Settings {
  const defaults: Settings = { music: 0.5, sfx: 0.8, shake: !reducedMotion };
  let saved: Partial<Record<keyof Settings, unknown>> = {};
  try {
    saved = (JSON.parse(storage.getItem(KEY) ?? '{}') ?? {}) as typeof saved;
  } catch {
    // Bozuk kayıt yok sayılır.
  }
  const volume = (value: unknown, fallback: number): number =>
    typeof value === 'number' && value >= 0 && value <= 1 ? value : fallback;
  return {
    music: volume(saved.music, defaults.music),
    sfx: volume(saved.sfx, defaults.sfx),
    shake: typeof saved.shake === 'boolean' ? saved.shake : defaults.shake,
  };
}

export function saveSettings(storage: Pick<Storage, 'setItem'>, settings: Settings): void {
  storage.setItem(KEY, JSON.stringify(settings));
}
