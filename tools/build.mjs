// Bundle game and separate art inspector into self-contained static Pages entrypoints.
import { build } from 'esbuild';
import fs from 'node:fs';

const font = fs
  .readFileSync('node_modules/@fontsource/share-tech-mono/files/share-tech-mono-latin-400-normal.woff2')
  .toString('base64');
for(const [entry, template, output] of [
  ['src/main.js','src/page.html','index.html'],
  ['src/model-viewer.js','src/models.html','models.html'],
]) {
  const result=await build({
    entryPoints:[entry], bundle:true, minify:true, write:false, format:'iife',
    target:'es2021', legalComments:'none',
  });
  const js=result.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
  const page=fs.readFileSync(template,'utf8').replace('__FONT__',()=>font).replace('__JS__',()=>js);
  fs.writeFileSync(output,page);
  console.log(`${output}  ${Math.round(page.length/1024)} KB`);
}
