// npm run dev   -> watch + serve on http://localhost:5180
// npm run build -> dist/index.html (one self-contained file)
import * as esbuild from 'esbuild';
import fs from 'node:fs';

const serve = process.argv.includes('--serve');
const template = fs.readFileSync('index.html', 'utf8');
const opts = { entryPoints: ['src/main.ts'], bundle: true, format: 'iife', target: 'es2020', minify: !serve };

if (serve) {
  fs.mkdirSync('www', { recursive: true });
  const page = () => fs.writeFileSync('www/index.html', fs.readFileSync('index.html', 'utf8').replace('<!--GAME-->', () => '<script src="game.js"></script>'));
  page();
  fs.watchFile('index.html', { interval: 500 }, page);
  const ctx = await esbuild.context({ ...opts, outfile: 'www/game.js', sourcemap: true });
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: 'www', port: 5180 });
  console.log(`Mapmaker dev server: http://localhost:${port}`);
} else {
  const res = await esbuild.build({ ...opts, write: false });
  const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  fs.mkdirSync('dist', { recursive: true });
  fs.writeFileSync('dist/index.html', template.replace('<!--GAME-->', () => `<script>${js}</script>`));
  console.log(`dist/index.html  ${(fs.statSync('dist/index.html').size / 1024).toFixed(1)} KB`);
}
