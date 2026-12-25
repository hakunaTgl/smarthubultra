import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { copyFileSync } from 'node:fs';
const pages=['index','account','analytics','boss','bots','collab','creators','dashboard','editor','inspiration','manual','playground','voice','workshop'];
export default defineConfig({
  worker:{format:"es"},
  build:{rollupOptions:{input:Object.fromEntries([...pages.map(p=>[p,resolve(process.cwd(),p+'.html')]),['workspace',resolve(process.cwd(),'workspace/index.html')],['plugin-analytics',resolve(process.cwd(),'plugins/analytics/index.html')]])}},
  plugins:[{name:'netlify-routing',closeBundle(){copyFileSync('_redirects','dist/_redirects');copyFileSync('manifest.json','dist/manifest.json')}}]
});
