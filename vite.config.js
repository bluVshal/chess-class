import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The built page may only load code from, and talk to, its own address.
const csp = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";
const lockDown = { name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' }] };

export default defineConfig({ plugins: [react(), lockDown], build: { chunkSizeWarningLimit: 1500 } });
