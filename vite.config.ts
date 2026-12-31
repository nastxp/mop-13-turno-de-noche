import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// `vite build --mode artifact` genera un único módulo sin Phaser (que se carga desde cdnjs)
export default defineConfig(({ mode }) => ({
  base: './',
  // LiteSpeed puede servir index.html directamente. Solo Vite debe cargar el TypeScript.
  plugins: [{
    name: 'mop-client-entry',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html
          .replace('<!-- mop-preload -->', '<link rel="preload" as="image" href="/src/ui/art/turno.webp" />')
          .replace(/<script id="mop-static">[^<]*<\/script>/, '<script type="module" src="/src/main.ts"></script>');
      },
    },
  }],
  resolve: mode === 'artifact'
    ? { alias: { phaser: fileURLToPath(new URL('./src/phaser-global.ts', import.meta.url)) } }
    : {},
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
    rollupOptions: mode === 'offline' ? { output: { inlineDynamicImports: true } } : mode === 'artifact' ? {} : {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three';
          if (id.includes('/node_modules/phaser/')) return 'phaser';
        },
      },
    },
    assetsInlineLimit: 0,
    // La distribución Node contiene el único cliente compilado, también para vite preview.
    outDir: mode === 'artifact' ? 'dist-artifact' : 'deploy/dist',
  },
  // en desarrollo, el multijugador se reenvía al servidor de deploy/server.js (npm start en :3000)
  server: { port: 5173, strictPort: true, proxy: { '/mp': { target: 'http://localhost:3000', ws: true } } },
}));
