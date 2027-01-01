export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface TtlCacheOptions {
  namespace: string;
  ttlMs?: number;
  storage?: StorageLike | null;
  /** Entradas maiores que isso ficam apenas em memória (limite de cota do localStorage). */
  maxBytes?: number;
  now?: () => number;
}

interface Entry {
  value: unknown;
  expires: number;
}

function detectStorage(): StorageLike | null {
  try {
    const storage = (globalThis as { localStorage?: StorageLike }).localStorage;
    if (!storage) return null;
    const probe = '__leveiptv_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

const DEFAULT_TTL = 6 * 60 * 60 * 1000;
const DEFAULT_MAX_BYTES = 2_500_000;

export class TtlCache {
  private readonly namespace: string;
  private readonly ttlMs: number;
  private readonly storage: StorageLike | null;
  private readonly maxBytes: number;
  private readonly now: () => number;
  private readonly memory = new Map<string, Entry>();
  private readonly written = new Set<string>();

  constructor(options: TtlCacheOptions) {
    this.namespace = options.namespace;
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL;
    this.storage = options.storage === undefined ? detectStorage() : options.storage;
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
    this.now = options.now ?? (() => Date.now());
  }

  private key(key: string): string {
    return `${this.namespace}:${key}`;
  }

  get<T>(key: string): T | null {
    const memoryEntry = this.memory.get(key);
    if (memoryEntry && memoryEntry.expires > this.now()) return memoryEntry.value as T;

    if (!this.storage) return null;
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(this.key(key));
    } catch {
      return null;
    }
    if (!raw) return null;

    try {
      const entry = JSON.parse(raw) as Entry;
      if (entry.expires > this.now()) {
        this.memory.set(key, entry);
        return entry.value as T;
      }
    } catch {
      /* entrada corrompida: descarta abaixo */
    }
    this.delete(key);
    return null;
  }

  set<T>(key: string, value: T, ttlMs = this.ttlMs): void {
    const entry: Entry = { value, expires: this.now() + ttlMs };
    this.memory.set(key, entry);
    if (!this.storage) return;
    try {
      const serialized = JSON.stringify(entry);
      if (serialized.length > this.maxBytes) {
        this.storage.removeItem(this.key(key));
        return;
      }
      this.storage.setItem(this.key(key), serialized);
      this.written.add(key);
    } catch {
      /* cota cheia: mantém apenas memória */
    }
  }

  delete(key: string): void {
    this.memory.delete(key);
    try {
      this.storage?.removeItem(this.key(key));
    } catch {
      /* ignore */
    }
  }

  clear(): void {
    for (const key of this.written) this.delete(key);
    this.written.clear();
    this.memory.clear();
  }
}
