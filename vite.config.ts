import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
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
