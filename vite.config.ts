import { readFileSync } from 'node:fs';
import { loadEnv, type Plugin } from 'vite';
import { configDefaults, defineConfig } from 'vitest/config';

/**
 * 本番ビルドのときだけ、環境変数 VITE_GA_ID(例 G-XXXXXXXXXX)があれば GA4 のタグを <head> に入れる。
 * 開発中(npm run dev)と ID 未設定のビルドには入れないので、手元の操作が計測に混ざらない。
 */
function googleAnalytics(): Plugin {
  let id = '';
  return {
    name: 'inject-google-analytics',
    apply: 'build',
    configResolved(config) {
      id = loadEnv(config.mode, config.root, 'VITE_').VITE_GA_ID ?? '';
    },
    transformIndexHtml() {
      if (!/^G-[A-Z0-9]+$/.test(id)) return [];
      return [
        { tag: 'script', attrs: { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${id}` }, injectTo: 'head' },
        {
          tag: 'script',
          children: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${id}');`,
          injectTo: 'head',
        },
      ];
    },
  };
}

/** 同梱した字体(T373)の使用条件を、配る物(dist)にも入れる。 */
function fontLicense(): Plugin {
  return {
    name: 'emit-font-license',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'assets/OFL.txt', source: readFileSync(new URL('./src/ui/fonts/OFL.txt', import.meta.url)) });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [googleAnalytics(), fontLicense()],
  test: {
    environment: 'node',
    passWithNoTests: true,
    // 速さを測るテスト(*.speed.test.ts)は、ほかのテストが全部終わってから 1 本だけで流す。
    // 並列のワーカーが高効率コアに載ると、計算が単独のときの 2 倍ほど遅くなるため。
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          exclude: [...configDefaults.exclude, 'src/**/*.speed.test.ts'],
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: {
          name: 'speed',
          include: ['src/**/*.speed.test.ts'],
          maxWorkers: 1,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
