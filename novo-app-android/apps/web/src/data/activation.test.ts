import { describe, expect, it, vi } from 'vitest';
import { checkActivation } from './activation';
import {
  fallbackDeviceId,
  normalizeMac,
  readNativeDeviceId,
  readTizenWifiMac,
  readTvDuid,
  readTvMac,
  resolveDeviceId
} from './deviceId';

const config = { url: 'https://projeto.supabase.co', anonKey: 'anon-key' };

function response(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

const asFetch = (mock: ReturnType<typeof vi.fn>): typeof fetch => mock as unknown as typeof fetch;

describe('deviceId', () => {
  it('normaliza MAC em maiúsculas com dois-pontos e rejeita valores inválidos', () => {
    expect(normalizeMac('aa-bb-cc-dd-ee-ff')).toBe('AA:BB:CC:DD:EE:FF');
    expect(normalizeMac(' 50:b7:a3:c2:96:11 ')).toBe('50:B7:A3:C2:96:11');
    expect(normalizeMac('f0704fa4d79a')).toBe('F0:70:4F:A4:D7:9A');
    expect(normalizeMac('F0 70 4F A4 D7 9A')).toBe('F0:70:4F:A4:D7:9A');
    expect(normalizeMac('00:00:00:00:00:00')).toBeNull();
    expect(normalizeMac('TV-ABC12345')).toBeNull();
    expect(normalizeMac(undefined)).toBeNull();
  });

  it('lê MAC e DUID quando webapis existe', () => {
    const scope = {
      webapis: {
        network: { getMac: () => '50:b7:a3:c2:96:11' },
        productinfo: { getDuid: () => ' P7CJJ2SSUB3DW ' }
      }
    };
    expect(readTvMac(scope)).toBe('50:B7:A3:C2:96:11');
    expect(readTvDuid(scope)).toBe('P7CJJ2SSUB3DW');
  });

  it('usa o MAC do Wi-Fi do Tizen quando webapis.network falha', () => {
    const scope = {
      webapis: {
        network: {
          getMac: () => {
            throw new Error('NotSupportedError');
          }
        }
      },
      tizen: { network: { wifi: { getMacAddress: () => 'f0-70-4f-a4-d7-9a' } } }
    };
    expect(readTizenWifiMac(scope)).toBe('F0:70:4F:A4:D7:9A');
    expect(resolveDeviceId(scope, null)).toBe('F0:70:4F:A4:D7:9A');
  });

  it('usa o ID nativo do Android TV quando não há webapis', () => {
    const scope = { LeveIPTVNative: { deviceId: () => ' atv-a1b2c3d4e5f60708 ' } };
    expect(readNativeDeviceId(scope)).toBe('ATV-A1B2C3D4E5F60708');
    expect(resolveDeviceId(scope, null)).toBe('ATV-A1B2C3D4E5F60708');
  });

  it('ignora ID nativo inválido e cai no código local', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      }
    };
    const scope = { LeveIPTVNative: { deviceId: () => 'x' } };
    expect(readNativeDeviceId(scope)).toBeNull();
    expect(resolveDeviceId(scope, storage)).toMatch(/^TV-/);
  });

  it('cai para DUID, ID nativo e depois para ID salvo quando getMac falha', () => {
    const failing = {
      webapis: {
        network: {
          getMac: () => {
            throw new Error('SecurityError');
          }
        },
        productinfo: { getDuid: () => 'P7CJJ2SSUB3DW' }
      }
    };
    expect(resolveDeviceId(failing, null)).toBe('P7CJJ2SSUB3DW');

    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      }
    };
    const first = fallbackDeviceId(storage);
    expect(first).toMatch(/^TV-[A-Z0-9]{8}$/);
    expect(fallbackDeviceId(storage)).toBe(first);
    expect(resolveDeviceId({}, storage)).toBe(first);
  });
});

describe('checkActivation', () => {
  it('chama a RPC com o MAC e devolve as credenciais', async () => {
    const fetchMock = vi.fn(async () =>
      response(200, [{ usuario_iptv: 'u1', senha_iptv: 's1', servidor_url: 'http://whdhehshe.top/' }])
    );
    const outcome = await checkActivation('AA:BB:CC:DD:EE:FF', { config, fetchImpl: asFetch(fetchMock) });

    expect(outcome).toEqual({
      status: 'active',
      credentials: { usuario: 'u1', senha: 's1', servidor: 'http://whdhehshe.top' }
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://projeto.supabase.co/rest/v1/rpc/ativar_dispositivo');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ p_mac: 'AA:BB:CC:DD:EE:FF' });
    expect((init.headers as Record<string, string>).apikey).toBe('anon-key');
  });

  it('lista vazia significa aparelho não cadastrado', async () => {
    const fetchMock = vi.fn(async () => response(200, []));
    await expect(checkActivation('TV-ABC', { config, fetchImpl: asFetch(fetchMock) })).resolves.toEqual({
      status: 'not-activated'
    });
  });

  it('separa erro de servidor de aparelho não cadastrado', async () => {
    const fetchMock = vi.fn(async () => response(404, { message: 'not found' }));
    const outcome = await checkActivation('TV-ABC', { config, fetchImpl: asFetch(fetchMock) });
    if (outcome.status !== 'error') throw new Error('esperava erro');
    expect(outcome.message).toContain('schema.sql');
  });

  it('mostra erro quando o cadastro está incompleto', async () => {
    const fetchMock = vi.fn(async () =>
      response(200, [{ usuario_iptv: 'u1', senha_iptv: '', servidor_url: 'http://x.top' }])
    );
    const outcome = await checkActivation('TV-ABC', { config, fetchImpl: asFetch(fetchMock) });
    expect(outcome.status).toBe('error');
  });

  it('trata falha de rede como erro, não como bloqueio', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const outcome = await checkActivation('TV-ABC', { config, fetchImpl: asFetch(fetchMock) });
    if (outcome.status !== 'error') throw new Error('esperava erro');
    expect(outcome.message).toContain('conectar');
  });
});
