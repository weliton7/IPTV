import { describe, expect, it } from 'vitest';
import { fetchTextBounded, MAX_EPG_BYTES } from './http';

function streamed(chunks: string[], ok = true, status = 200): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    }
  });
  void ok;
  return new Response(body, { status });
}

const XML =
  '<tv><channel id="a"><display-name>A</display-name></channel><programme start="20260101000000 +0000" stop="20260101010000 +0000" channel="a"><title>Programa</title></programme></tv>';

describe('fetchTextBounded', () => {
  it('lê o corpo completo quando cabe no teto', async () => {
    const result = await fetchTextBounded('https://exemplo/epg.xml', {
      fetchImpl: (async () => streamed([XML])) as typeof fetch
    });
    expect(result.truncated).toBe(false);
    expect(result.text).toBe(XML);
    expect(result.bytes).toBe(XML.length);
  });

  it('para no teto e fecha o XML no último programa completo', async () => {
    const repeated = XML.repeat(20);
    const result = await fetchTextBounded('https://exemplo/epg.xml', {
      maxBytes: 200,
      fetchImpl: (async () =>
        streamed([repeated.slice(0, 120), repeated.slice(120, 400), repeated.slice(400)])) as typeof fetch
    });
    expect(result.truncated).toBe(true);
    expect(result.text.endsWith('</tv>')).toBe(true);
    expect(result.text).toContain('</programme>');
    expect(result.text.length).toBeLessThan(repeated.length);
  });

  it('traduz erro HTTP em mensagem clara', async () => {
    await expect(
      fetchTextBounded('https://exemplo/epg.xml', {
        fetchImpl: (async () => streamed(['erro'], false, 503)) as typeof fetch
      })
    ).rejects.toThrow(/503/);
  });

  it('mantém o teto padrão em 30 MB', () => {
    expect(MAX_EPG_BYTES).toBe(30 * 1024 * 1024);
  });
});
