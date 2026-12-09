// テスト用: DOM なし(node)で svg の要素を組み立てる小さな偽の document(createElementNS だけ)。
import { vi } from 'vitest';

export function stubSvgDocument(): void {
  vi.stubGlobal('document', {
    createElementNS(_ns: string, tag: string) {
      const attrs = new Map<string, string>();
      const el = {
        tagName: tag,
        setAttribute: (k: string, v: string) => void attrs.set(k, v),
        getAttribute: (k: string) => attrs.get(k) ?? null,
        append: () => undefined,
      };
      return el;
    },
  });
}
