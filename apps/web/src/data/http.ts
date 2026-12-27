/** Teto de download do EPG: 30 MB (ver docs/RISKS.md, R4). */
export const MAX_EPG_BYTES = 30 * 1024 * 1024;

export interface BoundedTextOptions {
  maxBytes?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  /** Fecha o XMLTV no último programa completo quando corta (padrão: true). */
  xml?: boolean;
}

export interface BoundedText {
  text: string;
  truncated: boolean;
  bytes: number;
}

/** Fecha o XML no último programa completo para o parser não receber tag aberta. */
function closeXml(text: string): string {
  const lastProgramme = text.lastIndexOf('</programme>');
  if (lastProgramme >= 0) return `${text.slice(0, lastProgramme + '</programme>'.length)}\n</tv>`;
  const lastChannel = text.lastIndexOf('</channel>');
  if (lastChannel >= 0) return `${text.slice(0, lastChannel + '</channel>'.length)}\n</tv>`;
  return text;
}

/**
 * Lê a resposta em streaming, parando em maxBytes. Evita `response.text()` seguido
 * de parse de um XML de dezenas de MB na memória da TV.
 */
export async function fetchTextBounded(url: string, options: BoundedTextOptions = {}): Promise<BoundedText> {
  const maxBytes = options.maxBytes ?? MAX_EPG_BYTES;
  const timeoutMs = options.timeoutMs ?? 60_000;
  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      headers: { Accept: '*/*' },
      redirect: 'follow'
    });
    if (!response.ok) {
      throw new Error(`O servidor respondeu ${response.status}. Confira o endereço da lista.`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      const text = await response.text();
      return { text, truncated: false, bytes: text.length };
    }

    const decoder = new TextDecoder('utf-8');
    let bytes = 0;
    let text = '';
    let truncated = false;

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        const room = value.byteLength - (bytes - maxBytes);
        text += decoder.decode(value.subarray(0, Math.max(0, room)), { stream: true });
        truncated = true;
        try {
          await reader.cancel();
        } catch {
          /* cancelamento é melhor esforço */
        }
        break;
      }
      text += decoder.decode(value, { stream: true });
    }

    text += decoder.decode();
    const keepXmlOpen = options.xml !== false;
    return { text: truncated && keepXmlOpen ? closeXml(text) : text, truncated, bytes };
  } catch (error) {
    const name = (error as Error)?.name;
    if (name === 'AbortError') throw new Error('O servidor demorou para responder. Verifique sua conexão.');
    if (error instanceof TypeError) throw new Error('Não foi possível conectar. Verifique a internet e a URL.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
