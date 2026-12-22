// ホームの丸ゴシックに入れる文字の一覧を src/ui/fonts/rounded-chars.txt に書き出す(T373)。
// 使い方: npm run font:chars(このあと woff2 を作り直す。手順は docs/architecture.md の 9 節)
// 文字の集め方は src/ui/fonts/roundedChars.ts。拡張子なしの import と `?raw` があるので Vite で読み込む。
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const { module } = await runnerImport<{ roundedChars(): string }>('/src/ui/fonts/roundedChars.ts', { root, configFile: false, logLevel: 'error' });
const chars = module.roundedChars();
writeFileSync(new URL('../src/ui/fonts/rounded-chars.txt', import.meta.url), `${chars}\n`);
console.log(`${[...chars].length} 字を src/ui/fonts/rounded-chars.txt に書きました`);
