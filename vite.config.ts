import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const root = import.meta.dirname;

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    // Rust-сборка пишет тысячи файлов в target, Vite их отслеживать не нужно
    watch: { ignored: ['**/src-tauri/**'] },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        settings: resolve(root, 'settings.html'),
        ball: resolve(root, 'ball.html'),
        bubble: resolve(root, 'bubble.html'),
        twin: resolve(root, 'twin.html'),
        decor: resolve(root, 'decor.html'),
        guest: resolve(root, 'guest.html'),
        menu: resolve(root, 'menu.html'),
      },
    },
  },
});
