export interface ActivationConfig {
  url: string;
  anonKey: string;
}

function envValue(name: string): string {
  const env = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  const value = env?.[name];
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Configuração do Supabase lida no build (Vite). Sem URL e chave o app abre no
 * fluxo normal (login manual / M3U) e nenhuma consulta de ativação é feita.
 */
export function activationConfig(): ActivationConfig | null {
  const url = envValue('VITE_SUPABASE_URL').replace(/\/+$/, '');
  const anonKey = envValue('VITE_SUPABASE_ANON_KEY');
  if (!url || !anonKey) return null;
  if (!/^https?:\/\/[^\s/]+/i.test(url)) return null;
  return { url, anonKey };
}

export function activationConfigured(): boolean {
  return activationConfig() !== null;
}
