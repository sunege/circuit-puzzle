// 挿し絵の SVG(T146)。src/learn/illust/<name>.svg を文字列で読む。
const files = import.meta.glob('./illust/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const byName = new Map<string, string>(Object.entries(files).map(([path, svg]) => [path.replace(/^.*\//, '').replace(/\.svg$/, ''), svg]));

export function illustNames(): string[] {
  return [...byName.keys()].sort();
}

export function illustSvg(name: string): string {
  const svg = byName.get(name);
  if (svg === undefined) throw new Error(`挿し絵 ${name} はありません`);
  return svg;
}
