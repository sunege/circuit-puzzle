// 試作を 1 枚の HTML にする: node docs/spec/3.73-mock/build.mjs → dist/home-mock.html(git には入らない)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('../../../', import.meta.url));
const viteDir = createRequire(`${root}package.json`).resolve('vite/package.json');
const { rolldown } = await import(pathToFileURL(createRequire(viteDir).resolve('rolldown')).href);
const bundle = await rolldown({
  input: `${here}mock.ts`,
  resolve: { alias: { '@': `${root}src` } },
  transform: { define: { 'import.meta.env.DEV': 'false' } },
});
const { output } = await bundle.generate({ format: 'iife', minify: true, codeSplitting: false });
const js = output[0].code.replaceAll('</script', '<\\/script');
const btn = (k, v, l) => `<button data-k="${k}" data-v="${v}">${l}</button>`;
const ctl = `<span>${btn('mode', 'dark', '暗い')}${btn('mode', 'light', '明るい')}</span><span>${btn('w', 'pc', 'PC')}${btn('w', 'sp', 'スマホ')}</span>`;
fs.mkdirSync(`${root}dist`, { recursive: true });
fs.writeFileSync(
  `${root}dist/home-mock.html`,
  `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ホーム画面の試作</title><style>${fs.readFileSync(`${here}mock.css`, 'utf8')}</style><body><div id="ctl">${ctl}</div><div id="frame"></div><script>${js}</script></body></html>`,
);
console.log('dist/home-mock.html');
