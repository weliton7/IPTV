import { computed, signal } from '@preact/signals';
import {
  DEFAULT_PREFERENCES,
  isFinished,
  isGroupBlocked,
  type Catalog,
  type Channel,
  type Episode,
  type EpgData,
  type HistoryEntry,
  type Movie,
  type Preferences,
  type Profile,
  type Serie,
  groupProgrammesByChannel,
  warmSearchIndex
} from '@leveiptv/core';
import { activationConfig } from './config/activation';
import { checkActivation, type ActivationCredentials } from './data/activation';
import { migrateLegacyCache } from './data/catalogStore';
import { resolveDeviceId } from './data/deviceId';
import { clearCatalogCache, loadCatalog, loadEpgData, loadSeriesEpisodes } from './data/repository';
import { decodeSecret, encodeSecret, hashPin, readJSON, verifyPin, writeJSON } from './data/storage';
import { setLocale, type Locale } from './i18n';

interface PersistedState {
  profiles: Profile[];
  activeProfileId: string | null;
  prefs: Preferences;
  favorites: string[];
  history: HistoryEntry[];
  pinHash: string | null;
  searches: string[];
}

function readState(): PersistedState {
  const stored = readJSON<Partial<PersistedState>>('state', {});
  const profiles = (stored.profiles ?? []).map((profile) => ({
    ...profile,
    // Senha legada em texto puro ou com ofuscação antiga é aceita em vez de
    // descartada em silêncio; o próximo persist() grava no formato atual.
    password: profile.password ? (decodeSecret(profile.password) ?? profile.password) : undefined
  }));
  const activeProfileId = stored.activeProfileId ?? profiles[0]?.id ?? null;
  const scope = activeProfileId ?? '';
  const favorites = (stored.favorites ?? []).map((key) => (key.includes('|') ? key : `${scope}|${key}`));
  const history = (stored.history ?? []).map((entry) => {
    const legacyId = entry.id ?? `${entry.kind}:${entry.refId}`;
    const profileId = entry.profileId ?? activeProfileId ?? undefined;
    return {
      ...entry,
      profileId,
      id: legacyId.includes('|') ? legacyId : `${profileId ?? ''}|${legacyId}`
    };
  });
  return {
    profiles,
    activeProfileId,
    prefs: { ...DEFAULT_PREFERENCES, ...(stored.prefs ?? {}) },
    favorites,
    history,
    pinHash: stored.pinHash ?? null,
    searches: stored.searches ?? []
  };
}

const initial = readState();

export const profiles = signal<Profile[]>(initial.profiles);
export const activeProfileId = signal<string | null>(initial.activeProfileId ?? initial.profiles[0]?.id ?? null);
export const prefs = signal<Preferences>(initial.prefs);
export const favorites = signal<string[]>(initial.favorites);
export const history = signal<HistoryEntry[]>(initial.history);
export const searches = signal<string[]>(initial.searches);
export const pinHash = signal<string | null>(initial.pinHash);
export const parentalUnlocked = signal(false);

export const catalog = signal<Catalog | null>(null);
export const catalogLoading = signal(false);
export const catalogError = signal<string | null>(null);
export const epg = signal<EpgData | null>(null);
export const online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
export const toastMessage = signal<string | null>(null);

export const activeProfile = computed(
  () => profiles.value.find((profile) => profile.id === activeProfileId.value) ?? null
);

export const needsOnboarding = computed(() => profiles.value.length === 0);

/* ---------- Ativação por MAC/código do aparelho (Supabase) ---------- */

export type ActivationStatus = 'idle' | 'checking' | 'active' | 'blocked' | 'error';

/** 'blocked' = aparelho fora da tabela clientes (ou TV/servidor inativo no painel). */
export const activationStatus = signal<ActivationStatus>('idle');
export const activationDeviceId = signal<string>('');
export const activationError = signal<string | null>(null);

/** Sem configuração de ativação o app abre no fluxo normal (login manual / M3U / demonstração). */
export const activationRequired = computed(() => {
  if (!activationConfig()) return false;
  if (activationStatus.value !== 'active') return true;
  return profiles.value.length === 0;
});

const ACTIVATED_PROFILE_ID = 'ativado';
let activationInFlight: Promise<void> | null = null;

function grantActivatedProfile(credentials: ActivationCredentials): void {
  const existing = profiles.value.find((profile) => profile.id === ACTIVATED_PROFILE_ID);
  const base = {
    id: ACTIVATED_PROFILE_ID,
    name: existing?.name ?? 'Minha conta',
    createdAt: existing?.createdAt ?? Date.now()
  };
  // O painel define a conexão de cada TV: conta Xtream (servidor, usuário e senha)
  // ou uma lista M3U (link e EPG opcional).
  const profile: Profile =
    'listaM3u' in credentials
      ? {
          ...base,
          kind: 'm3u',
          url: credentials.listaM3u,
          ...(credentials.epgUrl ? { epgUrl: credentials.epgUrl } : {})
        }
      : {
          ...base,
          kind: 'xtream',
          server: credentials.servidor,
          username: credentials.usuario,
          password: credentials.senha
        };
  // Painel trocou o servidor, a lista ou as credenciais desta TV: o catálogo
  // em cache aponta para a conexão antiga e precisa ser descartado e buscado de novo.
  const changed =
    Boolean(existing) &&
    (existing?.kind !== profile.kind ||
      existing?.server !== profile.server ||
      existing?.username !== profile.username ||
      existing?.password !== profile.password ||
      existing?.url !== profile.url ||
      existing?.epgUrl !== profile.epgUrl);
  if (changed) clearCatalogCache(ACTIVATED_PROFILE_ID);
  addProfile(profile);
  if (changed) void ensureCatalog(true);
}

/**
 * Consulta o Supabase e só libera o app quando o aparelho está cadastrado e ativo.
 * Falha de rede/servidor mantém a tela de ativação com o botão de tentar de novo.
 */
export function ensureActivation(force = false): Promise<void> {
  const config = activationConfig();
  if (!config) {
    activationStatus.value = 'active';
    activationError.value = null;
    return Promise.resolve();
  }
  if (activationInFlight) return activationInFlight;
  if (!force && activationStatus.value === 'active') return Promise.resolve();

  const deviceId = resolveDeviceId();
  activationDeviceId.value = deviceId;
  activationError.value = null;
  activationStatus.value = 'checking';

  const task = checkActivation(deviceId, { config })
    .then((outcome) => {
      if (outcome.status === 'active') {
        grantActivatedProfile(outcome.credentials);
        activationStatus.value = 'active';
        void ensureCatalog();
      } else if (outcome.status === 'not-activated') {
        activationStatus.value = 'blocked';
      } else {
        activationError.value = outcome.message;
        activationStatus.value = 'error';
      }
    })
    .catch(() => {
      activationError.value = 'Não foi possível verificar a ativação. Tente novamente.';
      activationStatus.value = 'error';
    })
    .finally(() => {
      if (activationInFlight === task) activationInFlight = null;
    });
  activationInFlight = task;
  return task;
}

/**
 * Abre o catálogo de demonstração mesmo sem ativação (usado na tela de bloqueio
 * para testar o app em aparelhos/revisores ainda não cadastrados).
 */
export function enterDemoMode(): void {
  const existing = profiles.value.find((profile) => profile.id === 'demo');
  addProfile({
    id: 'demo',
    name: existing?.name ?? 'Demonstração',
    kind: 'm3u',
    demo: true,
    createdAt: existing?.createdAt ?? Date.now()
  });
  activationError.value = null;
  activationStatus.value = 'active';
  if (!catalog.value) void ensureCatalog();
}

let storageWarned = false;

function persist(): boolean {
  const state: PersistedState = {
    profiles: profiles.value.map((profile) => ({
      ...profile,
      password: encodeSecret(profile.password)
    })),
    activeProfileId: activeProfileId.value,
    prefs: prefs.value,
    favorites: favorites.value,
    history: history.value,
    pinHash: pinHash.value,
    searches: searches.value
  };
  const saved = writeJSON('state', state);
  if (!saved && !storageWarned) {
    storageWarned = true;
    showToast('Não foi possível salvar no armazenamento do aparelho. As mudanças podem ser perdidas ao fechar o app.');
  }
  return saved;
}

export function applyTheme(): void {
  try {
    document.documentElement.dataset.theme = prefs.value.darkMode ? 'dark' : 'light';
  } catch {
    /* ignore */
  }
}

setLocale(prefs.value.locale);
applyTheme();
void migrateLegacyCache();

interface CatalogLoad {
  token: number;
  profileId: string;
  promise: Promise<void>;
}

let inFlight: CatalogLoad | null = null;
let catalogGeneration = 0;
let epgGeneration = 0;
let epgInFlight: CatalogLoad | null = null;

function invalidateLoads(): void {
  catalogGeneration += 1;
  epgGeneration += 1;
  inFlight = null;
  epgInFlight = null;
  catalogLoading.value = false;
}

export function ensureCatalog(force = false): Promise<void> {
  const profile = activeProfile.value;
  if (!profile) return Promise.resolve();
  if (catalog.value && !force) return Promise.resolve();
  // Uma troca de perfil ou servidor não pode esperar o carregamento anterior.
  if (!force && inFlight && inFlight.profileId === profile.id) return inFlight.promise;

  const token = (catalogGeneration += 1);
  catalogLoading.value = true;
  catalogError.value = null;
  const promise = loadCatalog(profile, { force })
    .then((loaded) => {
      if (token !== catalogGeneration) return;
      catalog.value = loaded;
      warmSearchIndex(loaded);
      void ensureEpg(force);
    })
    .catch((error: unknown) => {
      if (token !== catalogGeneration) return;
      catalogError.value = (error as Error)?.message || 'Não foi possível carregar sua lista.';
    })
    .finally(() => {
      if (token !== catalogGeneration) return;
      catalogLoading.value = false;
      if (inFlight?.token === token) inFlight = null;
    });
  inFlight = { token, profileId: profile.id, promise };
  return promise;
}

export function ensureEpg(force = false): Promise<void> {
  const profile = activeProfile.value;
  if (!profile) return Promise.resolve();
  if (epg.value && !force) return Promise.resolve();
  if (!force && epgInFlight && epgInFlight.profileId === profile.id) return epgInFlight.promise;
  const token = (epgGeneration += 1);
  const promise = loadEpgData(profile, { force })
    .then((data) => {
      if (token !== epgGeneration) return;
      if (!data) return;
      epg.value = data;
      // Agrupa até 30 mil programas por canal (~0,4 s na TV) em tempo ocioso,
      // para abrir o TV ao Vivo sem espera.
      const index = (): void => {
        groupProgrammesByChannel(data.programmes);
      };
      if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(index, { timeout: 3000 });
      } else {
        window.setTimeout(index, 600);
      }
    })
    .catch(() => undefined)
    .finally(() => {
      if (epgInFlight?.token === token) epgInFlight = null;
    });
  epgInFlight = { token, profileId: profile.id, promise };
  return promise;
}

export function setActiveProfile(id: string | null): void {
  const previous = activeProfile.value;
  if (previous) clearCatalogCache(previous.id);
  activeProfileId.value = id;
  invalidateLoads();
  catalog.value = null;
  catalogError.value = null;
  epg.value = null;
  persist();
  if (id) void ensureCatalog();
}

export function addProfile(profile: Profile): void {
  profiles.value = [...profiles.value.filter((item) => item.id !== profile.id), profile];
  activeProfileId.value = profile.id;
  invalidateLoads();
  catalog.value = null;
  catalogError.value = null;
  epg.value = null;
  persist();
}

export function updateProfile(profile: Profile): void {
  profiles.value = profiles.value.map((item) => (item.id === profile.id ? profile : item));
  if (activeProfileId.value === profile.id) {
    clearCatalogCache(profile.id);
    invalidateLoads();
    catalog.value = null;
    catalogError.value = null;
    epg.value = null;
  }
  persist();
}

export function removeProfile(id: string): void {
  clearCatalogCache(id);
  const wasActive = activeProfileId.value === id;
  profiles.value = profiles.value.filter((profile) => profile.id !== id);
  favorites.value = favorites.value.filter((key) => !key.startsWith(`${id}|`));
  history.value = history.value.filter((entry) => entry.profileId !== id);
  if (wasActive) {
    activeProfileId.value = profiles.value[0]?.id ?? null;
    invalidateLoads();
    catalog.value = null;
    catalogError.value = null;
    epg.value = null;
  }
  persist();
  // Sem isto, remover a lista ativa com outra lista salva deixava a Home em skeleton.
  if (wasActive && activeProfileId.value) void ensureCatalog();
}

export function updatePrefs(patch: Partial<Preferences>): void {
  prefs.value = { ...prefs.value, ...patch };
  if (patch.locale) setLocale(patch.locale as Locale);
  applyTheme();
  persist();
}

function profileScope(): string {
  return activeProfileId.value ?? '';
}

export function favoriteKey(kind: 'channel' | 'movie' | 'serie', id: string): string {
  return `${profileScope()}|${kind}:${id}`;
}

export function isFavorite(kind: 'channel' | 'movie' | 'serie', id: string): boolean {
  const key = favoriteKey(kind, id);
  const legacy = `${kind}:${id}`;
  return favorites.value.includes(key) || favorites.value.includes(legacy);
}

export function toggleFavorite(kind: 'channel' | 'movie' | 'serie', id: string): boolean {
  const key = favoriteKey(kind, id);
  const legacy = `${kind}:${id}`;
  const exists = isFavorite(kind, id);
  favorites.value = exists
    ? favorites.value.filter((item) => item !== key && item !== legacy)
    : [key, ...favorites.value];
  persist();
  return !exists;
}

function favoriteIds(kind: 'channel' | 'movie' | 'serie'): string[] {
  const prefix = `${profileScope()}|${kind}:`;
  const legacyPrefix = `${kind}:`;
  const ids: string[] = [];
  for (const key of favorites.value) {
    if (key.startsWith(prefix)) ids.push(key.slice(prefix.length));
    else if (key.startsWith(legacyPrefix)) ids.push(key.slice(legacyPrefix.length));
  }
  return ids;
}

function currentProfileHistory(): HistoryEntry[] {
  const pid = activeProfileId.value ?? undefined;
  return history.value.filter((entry) => (entry.profileId ?? undefined) === pid);
}

export function historyEntry(kind: HistoryEntry['kind'], refId: string): HistoryEntry | null {
  const pid = activeProfileId.value ?? undefined;
  return (
    history.value.find((entry) => entry.id === `${pid ?? ''}|${kind}:${refId}`) ??
    history.value.find(
      (entry) => entry.id === `${kind}:${refId}` && (entry.profileId ?? undefined) === pid
    ) ??
    null
  );
}

export function saveProgress(entry: Omit<HistoryEntry, 'id' | 'updatedAt'>): void {
  const pid = activeProfileId.value ?? undefined;
  const id = `${pid ?? ''}|${entry.kind}:${entry.refId}`;
  const previous = history.value.find((item) => item.id === id);
  const position = Math.max(entry.position, 0);
  const record: HistoryEntry = {
    ...entry,
    id,
    profileId: pid,
    position,
    duration: entry.duration || previous?.duration || 0,
    updatedAt: Date.now()
  };
  history.value = [record, ...history.value.filter((item) => item.id !== id)].slice(0, 120);
  persist();
}

export function clearHistory(): void {
  const pid = activeProfileId.value ?? undefined;
  history.value = history.value.filter((entry) => (entry.profileId ?? undefined) !== pid);
  persist();
}

export const continueWatching = computed(() =>
  currentProfileHistory()
    .filter((entry) => entry.kind !== 'channel' && entry.position > 10 && !isFinished(entry.position, entry.duration))
    .slice(0, 12)
);

export const recentChannels = computed(() => {
  const items = catalog.value?.channels ?? [];
  const seen = new Set<string>();
  const result: Channel[] = [];
  for (const entry of currentProfileHistory()) {
    if (entry.kind !== 'channel') continue;
    const channel = items.find((item) => item.id === entry.refId);
    if (channel && !seen.has(channel.id)) {
      seen.add(channel.id);
      result.push(channel);
    }
    if (result.length >= 8) break;
  }
  return result;
});

export const favoriteChannels = computed(() => {
  const items = catalog.value?.channels ?? [];
  return favoriteIds('channel')
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is Channel => Boolean(item));
});

export const favoriteMovies = computed(() => {
  const items = catalog.value?.movies ?? [];
  return favoriteIds('movie')
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is Movie => Boolean(item));
});

export const favoriteSeries = computed(() => {
  const items = catalog.value?.series ?? [];
  return favoriteIds('serie')
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is Serie => Boolean(item));
});

export function findMovie(id: string): Movie | null {
  return catalog.value?.movies.find((movie) => movie.id === id) ?? null;
}

export function findSerie(id: string): Serie | null {
  return catalog.value?.series.find((serie) => serie.id === id) ?? null;
}

export function findChannel(id: string): Channel | null {
  return catalog.value?.channels.find((channel) => channel.id === id) ?? null;
}

export function findEpisode(serieId: string, episodeId: string): { serie: Serie; episode: Episode } | null {
  const serie = findSerie(serieId);
  if (!serie) return null;
  for (const season of serie.seasons) {
    const episode = season.episodes.find((item) => item.id === episodeId);
    if (episode) return { serie, episode };
  }
  return null;
}

export function replaceSerie(updated: Serie): void {
  const current = catalog.value;
  if (!current) return;
  catalog.value = {
    ...current,
    series: current.series.map((serie) => (serie.id === updated.id ? updated : serie))
  };
}

const loadingSeries = new Set<string>();

export async function ensureSerieEpisodes(serieId: string): Promise<Serie | null> {
  const profile = activeProfile.value;
  const serie = findSerie(serieId);
  if (!profile || !serie) return null;
  if (serie.seasons.length > 0) return serie;
  if (loadingSeries.has(serieId)) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    return findSerie(serieId);
  }
  loadingSeries.add(serieId);
  try {
    const updated = await loadSeriesEpisodes(profile, serie);
    replaceSerie(updated);
    return updated;
  } catch {
    return serie;
  } finally {
    loadingSeries.delete(serieId);
  }
}

export function addSearch(term: string): void {
  const value = term.trim();
  if (value.length < 2) return;
  searches.value = [value, ...searches.value.filter((item) => item !== value)].slice(0, 10);
  persist();
}

export function clearSearches(): void {
  searches.value = [];
  persist();
}

export function showToast(message: string): void {
  toastMessage.value = message;
  setTimeout(() => {
    if (toastMessage.value === message) toastMessage.value = null;
  }, 2200);
}

export function parseAgeRating(rating?: string): number | null {
  if (!rating) return null;
  const match = /(\d{1,2})/.exec(rating);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

/** Verifica se o conteúdo exige PIN por classificação ou por categoria bloqueada. */
export function requiresPin(rating?: string, group?: string): boolean {
  if (!prefs.value.parentalEnabled) return false;
  if (parentalUnlocked.value) return false;
  // Sem hash guardado não há como validar o PIN: bloqueia até definir um novo
  // em Configurações (antes, qualquer PIN liberava).
  if (!pinHash.value) return true;
  if (isGroupBlocked(group, prefs.value.blockedGroups)) return true;
  const age = parseAgeRating(rating);
  const limit = prefs.value.parentalMaxRating;
  if (age === null) return false;
  return age > limit;
}

export async function setParentalPin(pin: string): Promise<void> {
  pinHash.value = await hashPin(pin);
  parentalUnlocked.value = true;
  persist();
}

export async function checkParentalPin(pin: string): Promise<boolean> {
  const valid = await verifyPin(pin, pinHash.value);
  if (valid) parentalUnlocked.value = true;
  return valid;
}

export function lockParental(): void {
  parentalUnlocked.value = false;
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    online.value = true;
    if (!catalog.value) void ensureCatalog();
  });
  window.addEventListener('offline', () => {
    online.value = false;
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') lockParental();
  });
}

export function historyProgress(entry: HistoryEntry): number {
  return entry.duration > 0 ? Math.min(1, entry.position / entry.duration) : 0;
}
