interface TvScope {
  webapis?: {
    network?: { getMac?: () => string };
    productinfo?: { getDuid?: () => string };
  };
  /** Ponte nativa do casco Android TV (MainActivity.NativeBridge). */
  LeveIPTVNative?: { deviceId?: () => string };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const STORAGE_KEY = 'leveiptv.deviceId';
const MAC_PATTERN = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/;

/** MAC em maiúsculas e com dois-pontos; null quando o valor não é um MAC válido. */
export function normalizeMac(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const mac = value.trim().replace(/-/g, ':').toUpperCase();
  if (!MAC_PATTERN.test(mac) || mac === '00:00:00:00:00:00') return null;
  return mac;
}

function tvScope(): TvScope {
  return (typeof window !== 'undefined' ? window : {}) as unknown as TvScope;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** MAC da TV Samsung/Tizen; exige o privilégio network.public no config.xml. */
export function readTvMac(scope: TvScope = tvScope()): string | null {
  try {
    return normalizeMac(scope.webapis?.network?.getMac?.());
  } catch {
    /* sem privilégio, sem rede ou emulador sem plugin */
    return null;
  }
}

/** DUID da TV Samsung (productinfo). Muda após reset de fábrica. */
export function readTvDuid(scope: TvScope = tvScope()): string | null {
  try {
    const duid = scope.webapis?.productinfo?.getDuid?.();
    if (typeof duid !== 'string') return null;
    const clean = duid.trim().toUpperCase();
    return clean ? clean : null;
  } catch {
    return null;
  }
}

/** ID nativo do Android TV (Settings.Secure.ANDROID_ID com prefixo ATV-). */
export function readNativeDeviceId(scope: TvScope = tvScope()): string | null {
  try {
    const value = scope.LeveIPTVNative?.deviceId?.();
    if (typeof value !== 'string') return null;
    const clean = value.trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,64}$/.test(clean)) return null;
    return clean;
  } catch {
    return null;
  }
}

/** ID aleatório salvo no aparelho, usado quando a TV não informa MAC, DUID nem ID nativo (emulador/navegador). */
export function fallbackDeviceId(storage: StorageLike | null = defaultStorage()): string {
  try {
    const saved = storage?.getItem(STORAGE_KEY);
    if (saved && /^[A-Z0-9-]{4,64}$/.test(saved)) return saved;
  } catch {
    /* armazenamento indisponível */
  }
  const generated = `TV-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
  try {
    storage?.setItem(STORAGE_KEY, generated);
  } catch {
    /* sem armazenamento: o ID vale só nesta sessão */
  }
  return generated;
}

/** Ordem: MAC da TV → DUID → ID nativo Android TV → ID aleatório salvo no aparelho. */
export function resolveDeviceId(scope: TvScope = tvScope(), storage: StorageLike | null = defaultStorage()): string {
  return readTvMac(scope) ?? readTvDuid(scope) ?? readNativeDeviceId(scope) ?? fallbackDeviceId(storage);
}
