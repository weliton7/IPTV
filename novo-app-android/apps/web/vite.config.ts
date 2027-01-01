import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import legacy from '@vitejs/plugin-legacy';
import { fileURLToPath } from 'node:url';

/**
 * Remove `crossorigin` de <script>/<link> gerados pelo build. Em file:// (webOS,
 * Tizen e builds abertos no navegador) a origem é "null" e o Chromium bloqueia
 * o CSS e os scripts marcados com crossorigin, deixando o app sem estilo.
 */
function stripCrossorigin(): Plugin {
  const strip = (html: string): string => html.replace(/\s+crossorigin(?=[\s>])/g, '');
  return {
    name: 'leveiptv-strip-crossorigin',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler: strip
    },
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type === 'asset' && item.fileName === 'index.html') {
          item.source = strip(String(item.source));
        }
      }
    }
  };
}

export default defineConfig({
  // Caminhos relativos: o pacote webOS/Tizen roda em file:// e não resolve "/assets".
  base: './',
  plugins: [
    preact(),
    // webOS 4.x (Chromium 53) não executa <script type="module">: gera também
    // um bundle clássico via SystemJS, carregado apenas por navegadores antigos.
    legacy({ targets: ['chrome >= 53'] }),
    stripCrossorigin()
  ],
  resolve: {
    alias: {
      '@leveiptv/core': fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url))
    }
  },
  build: {
    // Piso real: Chromium 53 (webOS 4.0 / Tizen 5.5).
    target: 'chrome53',
    cssTarget: 'chrome53',
    cssCodeSplit: false,
    reportCompressedSize: true,
    rollupOptions: {
      output: {
        manualChunks: { hls: ['hls.js'] }
      }
    }
  },
  server: { host: '127.0.0.1', port: 5173 }
});
