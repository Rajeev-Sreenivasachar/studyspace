import './build-auth.mjs';
import { mkdirSync, readdirSync, copyFileSync, cpSync } from 'node:fs';
mkdirSync('dist', {recursive:true});
for(const name of readdirSync('.')) if(name.endsWith('.html') || ['styles.css','app.js','data.js','csit-data.js','sw.js','manifest.webmanifest'].includes(name)) copyFileSync(name,`dist/${name}`);
cpSync('assets','dist/assets',{recursive:true,filter:source=>!source.endsWith('auth.js')});
console.log('Static production assets built. Database SQL and developer reports are excluded.');
