import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { copyFileSync, mkdirSync } from 'node:fs';
const pages=['index','account','analytics','boss','bots','collab','creators','dashboard','editor','inspiration','manual','playground','voice','workshop'];
export default defineConfig({
  worker:{format:"es"},
  build:{rollupOptions:{input:Object.fromEntries([...pages.map(p=>[p,resolve(process.cwd(),p+'.html')]),['workspace',resolve(process.cwd(),'workspace/index.html')],['plugin-analytics',resolve(process.cwd(),'plugins/analytics/index.html')]])}},
  plugins:[{name:'netlify-routing',closeBundle(){copyFileSync('_redirects','dist/_redirects');copyFileSync('manifest.json','dist/manifest.json');mkdirSync('dist/cpu-runtime',{recursive:true});for(const name of ['ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm'])copyFileSync('node_modules/@huggingface/transformers/dist/'+name,'dist/cpu-runtime/'+name)}}]
});
