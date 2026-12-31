import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

const excludeAiStudioUploads = () => ({
  name: 'exclude-aistudio-uploads',
  closeBundle() {
    const dir = path.resolve(__dirname, 'dist', 'assets', 'aistudio');
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
});

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), excludeAiStudioUploads()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
        'src': path.resolve(__dirname, 'src'),
        'three/webgpu': path.resolve(__dirname, 'src/utils/threeWebgpuShim.ts'),
        'three/tsl': path.resolve(__dirname, 'src/utils/threeTslShim.ts'),
      },
      dedupe: ['react', 'react-dom', 'three']
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'motion/react',
        'lucide-react',
        'zustand',
        'recharts',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'react-globe.gl',
        'react-markdown',
        'three',
        'web-vitals',
      ],
      exclude: ['@playwright/test', 'playwright', 'playwright-core'],
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      sourcemap: false,
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
