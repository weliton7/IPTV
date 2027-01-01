import { normalizeServer } from '../sanitize';

export interface XtCategory {
  category_id: string;
  category_name: string;
}

export interface XtLiveStream {
  stream_id: number;
  name: string;
  stream_icon?: string;
  category_id?: string;
  num?: number;
  epg_channel_id?: string | null;
  tv_archive?: number;
  tv_archive_duration?: number;
}

export interface XtVodStream {
  stream_id: number;
  name: string;
  stream_icon?: string;
  category_id?: string;
  rating?: string;
  year?: string;
  added?: string;
  container_extension?: string;
}

export interface XtSeries {
  series_id: number;
  name: string;
  cover?: string;
  category_id?: string;
  plot?: string;
  year?: string;
  rating?: string;
  last_modified?: string;
}

export interface XtEpisode {
  id: string;
  episode_num: number;
  season: number;
  title: string;
  container_extension?: string;
  info?: {
    plot?: string;
    duration?: string;
    movie_image?: string;
    releasedate?: string;
  };
}

export interface XtSeriesInfo {
  info?: { plot?: string; cover?: string; rating?: string; releasedate?: string };
  episodes?: Record<string, XtEpisode[]>;
}

/** Dados da conta devolvidos em `user_info`; não são persistidos. */
export interface AccountInfo {
  auth: number;
  status: string;
  isTrial: boolean;
  /** Epoch em milissegundos; null quando o servidor não informa validade. */
  expiresAt: number | null;
  maxConnections?: number;
}

export type XtreamErrorKind =
  | 'network'
  | 'timeout'
  | 'http'
  | 'invalid'
  | 'credentials'
  | 'expired'
  | 'disabled'
  | 'server';

export class XtreamError extends Error {
  readonly kind: XtreamErrorKind;
  readonly status?: number;

  constructor(message: string, kind: XtreamErrorKind = 'server', options: { cause?: unknown; status?: number } = {}) {
    super(message);
    this.name = 'XtreamError';
    this.kind = kind;
    this.status = options.status;
    if (options.cause !== undefined) (this as Error & { cause?: unknown }).cause = options.cause;
  }
}

export interface XtreamClientOptions {
  /** Tempo máximo por requisição; usado curto durante a descoberta de porta. */
  timeoutMs?: number;
  /** Aborta a validação inteira (troca de servidor cancelada ou orçamento esgotado). */
  signal?: AbortSignal;
}

const REQUEST_TIMEOUT = 25_000;

function httpMessage(status: number): string {
  if (status === 404) return 'O endereço respondeu, mas não encontrou a API Xtream (código 404).';
  if (status === 525 || status === 526) return 'O certificado de segurança do servidor do provedor está inválido. Só o provedor pode corrigir.';
  if (status === 401 || status === 403) return 'O servidor recusou o acesso (código ' + status + ').';
  return `O servidor respondeu ${status}. Verifique o endereço e tente novamente.`;
}

export class XtreamClient {
  readonly base: string;
  readonly username: string;
  readonly password: string;
  private readonly timeoutMs: number;
  private readonly signal?: AbortSignal;

  constructor(server: string, username: string, password: string, options: XtreamClientOptions = {}) {
    const normalized = normalizeServer(server);
    if (!normalized) throw new XtreamError('Endereço do servidor inválido.');
    this.base = normalized;
    this.username = username.trim();
    this.password = password;
    this.timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT;
    this.signal = options.signal;
  }

  private async request<T>(params: Record<string, string> = {}): Promise<T> {
    const query = new URLSearchParams({
      username: this.username,
      password: this.password,
      ...params
    });
    // Evita respostas em cache (Cloudflare) sem CORS: cada URL fica única.
    query.set('_', Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    const url = `${this.base}/player_api.php?${query.toString()}`;
    if (this.signal?.aborted) {
      throw new XtreamError('Validação cancelada.', 'timeout');
    }
    const controller = new AbortController();
    const abort = (): void => controller.abort();
    this.signal?.addEventListener('abort', abort);
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
      if (!response.ok) {
        throw new XtreamError(httpMessage(response.status), 'http', { status: response.status });
      }
      const text = await response.text();
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new XtreamError('O endereço respondeu, mas não é uma API Xtream (retornou uma página, não dados).', 'invalid');
      }
    } catch (error) {
      if (error instanceof XtreamError) throw error;
      if ((error as Error)?.name === 'AbortError') {
        throw new XtreamError('O servidor demorou para responder. Tente novamente.', 'timeout', { cause: error });
      }
      throw new XtreamError('Não foi possível conectar. Verifique a internet e o endereço do servidor.', 'network', {
        cause: error
      });
    } finally {
      clearTimeout(timer);
      this.signal?.removeEventListener('abort', abort);
    }
  }

  async checkLogin(): Promise<AccountInfo> {
    const data = await this.request<{
      user_info?: {
        auth?: number | string;
        status?: string;
        is_trial?: number | string | boolean;
        exp_date?: number | string | null;
        max_connections?: number | string;
      };
      status?: string;
    }>();
    const info = data.user_info;
    if (!info) {
      throw new XtreamError(
        'O servidor não retornou os dados da conta. Confirme a URL/porta da API Xtream.',
        'invalid'
      );
    }
    const auth = Number(info.auth);
    const status = String(info.status ?? 'Active');
    const exp = Number(info.exp_date);
    const maxConnections = Number(info.max_connections);
    const account: AccountInfo = {
      auth,
      status,
      isTrial: info.is_trial === true || Number(info.is_trial) === 1,
      expiresAt: Number.isFinite(exp) && exp > 0 ? exp * 1000 : null,
      maxConnections: Number.isFinite(maxConnections) ? maxConnections : undefined
    };
    const normalizedStatus = status.toLowerCase();
    if (account.expiresAt !== null && account.expiresAt <= Date.now()) {
      const error = new XtreamError('A conta expirou. Renove com o provedor.', 'expired');
      (error as XtreamError & { account?: AccountInfo }).account = account;
      throw error;
    }
    if (normalizedStatus.includes('expir')) {
      const error = new XtreamError('A conta expirou. Renove com o provedor.', 'expired');
      (error as XtreamError & { account?: AccountInfo }).account = account;
      throw error;
    }
    if (auth !== 1) {
      const error = new XtreamError('Usuário ou senha recusados pelo servidor.', 'credentials');
      (error as XtreamError & { account?: AccountInfo }).account = account;
      throw error;
    }
    if (normalizedStatus !== 'active') {
      const error = new XtreamError('Conta bloqueada ou desativada pelo provedor.', 'disabled');
      (error as XtreamError & { account?: AccountInfo }).account = account;
      throw error;
    }
    return account;
  }

  getLiveCategories(): Promise<XtCategory[]> {
    return this.request<XtCategory[]>({ action: 'get_live_categories' });
  }

  getLiveStreams(categoryId?: string): Promise<XtLiveStream[]> {
    return this.request<XtLiveStream[]>({
      action: 'get_live_streams',
      ...(categoryId ? { category_id: categoryId } : {})
    });
  }

  getVodCategories(): Promise<XtCategory[]> {
    return this.request<XtCategory[]>({ action: 'get_vod_categories' });
  }

  getVodStreams(categoryId?: string): Promise<XtVodStream[]> {
    return this.request<XtVodStream[]>({
      action: 'get_vod_streams',
      ...(categoryId ? { category_id: categoryId } : {})
    });
  }

  getSeriesCategories(): Promise<XtCategory[]> {
    return this.request<XtCategory[]>({ action: 'get_series_categories' });
  }

  getSeries(categoryId?: string): Promise<XtSeries[]> {
    return this.request<XtSeries[]>({
      action: 'get_series',
      ...(categoryId ? { category_id: categoryId } : {})
    });
  }

  getSeriesInfo(seriesId: number | string): Promise<XtSeriesInfo> {
    return this.request<XtSeriesInfo>({ action: 'get_series_info', series_id: String(seriesId) });
  }

  getShortEpg(streamId: number | string, limit = 8): Promise<{ epg_listings?: Array<Record<string, string>> }> {
    return this.request({ action: 'get_short_epg', stream_id: String(streamId), limit: String(limit) });
  }

  liveUrl(streamId: number | string, extension = 'm3u8'): string {
    return `${this.base}/live/${encodeURIComponent(this.username)}/${encodeURIComponent(this.password)}/${streamId}.${extension}`;
  }

  vodUrl(streamId: number | string, extension = 'mp4'): string {
    return `${this.base}/movie/${encodeURIComponent(this.username)}/${encodeURIComponent(this.password)}/${streamId}.${extension}`;
  }

  episodeUrl(episodeId: number | string, extension = 'mp4'): string {
    return `${this.base}/series/${encodeURIComponent(this.username)}/${encodeURIComponent(this.password)}/${episodeId}.${extension}`;
  }

  epgUrl(): string {
    const query = new URLSearchParams({ username: this.username, password: this.password });
    return `${this.base}/xmltv.php?${query.toString()}`;
  }
}
