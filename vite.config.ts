import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({plugins:[react(),tailwindcss()],build:{outDir:'dist/client'},server:{host:'127.0.0.1',port:5173,proxy:{'/api':{target:'http://127.0.0.1:5174',changeOrigin:false}}}});
