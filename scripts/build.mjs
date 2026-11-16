import {build as viteBuild} from 'vite';
import {build as esbuild} from 'esbuild';
import {mkdir,readdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import path from 'node:path';
await viteBuild();
const files={};async function walk(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())await walk(p);else files['/'+path.relative('dist/client',p).replaceAll('\\','/')]=await readFile(p,'utf8');}}
await walk('dist/client');
await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
await esbuild({stdin:{contents:`import {api} from './server/api.ts'; const assets=${JSON.stringify(files)}; export default {async fetch(request,env){const path=new URL(request.url).pathname;if(path.startsWith('/api/'))return api(request,env);if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405});const found=assets[path];if(!found&&path.includes('.'))return new Response('Not found',{status:404});const body=found||assets['/index.html'];const type=path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html';return new Response(request.method==='HEAD'?null:body,{headers:{'content-type':type+'; charset=utf-8','cache-control':found&&path.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com; base-uri 'self'; form-action 'self'"}});}}`,resolveDir:process.cwd(),sourcefile:'worker-entry.ts'},outfile:'dist/server/index.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true});
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
console.log('Built React client and D1 Worker.');
