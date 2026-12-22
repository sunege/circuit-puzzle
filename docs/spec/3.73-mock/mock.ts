// フェーズ 3.73 の試作(見本)。アプリには入らない。アイコンの形(NAV・W・star・lock)の元。
import { deskIcon, deskKitIcon, headerIcon, speakerIcon, deskPlantIcon } from '@/ui/deskIcons';
import { stageThumb, thumbY, thumbRange } from '@/ui/thumb';
import { getTarget } from '@/stages/target';
import { allStages } from '@/stages';
import { WORLDS, displayNo, groupByWorld } from '@/stages/worlds';
import { unlockSources } from '@/game/progress';
import type { StageDef } from '@/stages/types';

const e = 'di-edge';
const ic = (body: string): string => `<svg class="desk-icon" viewBox="0 0 40 40" aria-hidden="true">${body}</svg>`;
const R = (x:number,y:number,w:number,h:number,c:string,r=0):string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${c}"/>`;
const C = (x:number,y:number,r:number,c:string):string => `<circle cx="${x}" cy="${y}" r="${r}" class="${c}"/>`;
const P = (d:string,c:string):string => `<path d="${d}" class="${c}"/>`;
const NAV: Record<string,string> = {
  puzzle: ic(P('M5 12 H14 C12 5 22 5 20 12 H28 V20 C36 18 36 28 28 26 V35 H5 V27 C12 29 12 19 5 21 Z', `di-green ${e}`)),
  learn: ic(P('M3 10 H17 L20 12 L23 10 H37 V34 H23 L20 36 L17 34 H3 Z', `di-accent ${e}`)+P('M6 7 Q13 5 20 10 V32 Q13 28 6 30 Z',`di-board ${e}`)+P('M34 7 Q27 5 20 10 V32 Q27 28 34 30 Z',`di-board ${e}`)+P('M10 13 L16 14.5 M10 18 L16 19.5 M10 23 L16 24.5 M30 13 L24 14.5 M30 18 L24 19.5','di-line di-ink')),
  lab: ic(P('M20 27 V31 H29 V27 M11 27 V34 H33 V24','di-line di-wire-red')+P('M12 22 V14 a8 8 0 0 1 16 0 V22 Z',`di-yellow ${e}`)+R(10,22,20,5,`di-metal ${e}`,1.5)+P('M16 14 a4 4 0 0 1 4 -4','di-line di-shine')),
  shop: ic(R(6,17,28,19,`di-board ${e}`,1)+R(10,23,8,13,`di-wood ${e}`,1)+R(22,23,9,7,`di-accent ${e}`,1)+P('M7 5 H33 L37 15 a4.25 4.25 0 0 1 -8.5 0 a4.25 4.25 0 0 1 -8.5 0 a4.25 4.25 0 0 1 -8.5 0 a4.25 4.25 0 0 1 -8.5 0 Z',`di-board ${e}`)+P('M13.5 5 H20 V15 a4.25 4.25 0 0 1 -8.5 0 Z M26.5 5 H33 L37 15 a4.25 4.25 0 0 1 -8.5 0 Z',`di-red ${e}`)),
};
const W: string[] = [
  R(8,9,24,28,`di-yellow ${e}`,3)+R(15,4,10,5,`di-metal ${e}`,1)+P('M20 15 V23 M16 19 H24 M16 30 H24','di-line di-ink di-thick'),
  P('M15 30 V38 M25 30 V35','di-line di-dim')+R(10,5,20,26,`di-accent ${e}`,4)+R(23,5,4,26,'di-board'),
  P('M2 24 H8 M32 24 H38','di-line di-dim')+R(6,17,28,14,`di-metal ${e}`,3)+[10,16,22,28].map(x=>P(`M${x} 14 V34`,'di-line di-coil')).join(''),
  P('M13 26 V38 M20 26 V38 M27 26 V38','di-line di-dim')+P('M9 27 V16 a11 11 0 0 1 22 0 V27 Z',`di-hole ${e}`)+P('M14 20 H26','di-line di-light'),
  P('M3 14 H9 M3 26 H9 M34 20 H39','di-line di-dim')+P('M8 5 L35 20 L8 35 Z',`di-pot ${e}`)+P('M12 14 H17 M12 26 H17 M14.5 23.5 V28.5','di-line di-white'),
  P('M25 25 L35 35','di-line di-handle')+C(17,17,12,`di-metal ${e}`)+C(17,17,8.5,`di-lcd ${e}`)+P('M12 17 Q14.5 11 17 17 T22 17','di-line di-ink'),
  P('M14 25 L17 35 H22 L20 25',`di-metal ${e}`)+P('M6 14 H16 L31 6 V34 L16 26 H6 Z',`di-red ${e}`)+R(3,14,7,12,`di-board ${e}`,2)+P('M35 15 Q38 20 35 25','di-line di-thick'),
  P('M2 14 H10 M2 26 H10 M32 20 H39','di-line di-dim')+P('M8 6 H19 a14 14 0 0 1 0 28 H8 Z',`di-green ${e}`),
  P('M14 4 V11 M24 4 V11','di-line di-metalline')+R(7,10,24,20,`di-hole ${e}`,4)+P('M19 30 C19 38 33 38 35 30','di-line di-dim')+C(19,20,3,'di-green'),
  R(8,3,24,34,`di-wood ${e}`,3)+C(20,12,5,`di-metal ${e}`)+C(20,26,8,`di-hole ${e}`)+C(20,26,3,'di-metal'),
  P('M10 12 L28 3','di-line di-dim')+R(3,12,34,23,`di-pot ${e}`,4)+C(13,23.5,7,`di-board ${e}`)+R(23,17,10,5,`di-lcd ${e}`,1)+C(25.5,29,2.2,'di-yellow')+C(31.5,29,2.2,'di-yellow'),
  '', C(20,21,15,`di-metal ${e}`)+C(20,21,10.5,`di-accent ${e}`)+P('M20 21 L26 14','di-line di-white di-thick'),
  R(8,3,24,34,`di-red ${e}`,4)+C(15,11,3.2,`di-board ${e}`)+C(25,11,3.2,`di-board ${e}`)+R(12,20,16,12,`di-metal ${e}`,2),
  P('M9 12 V4 M16 12 V4 M24 12 V4 M31 12 V4 M9 28 V36 M16 28 V36 M24 28 V36 M31 28 V36','di-line di-metalline')+R(5,10,30,20,`di-hole ${e}`,3)+P('M22 13 L16 21 H20 L18 27 L25 18.5 H20.5 Z','di-yellow'),
];
const worldIcon = (id:number):string => id===12 ? deskKitIcon('desk-synth').outerHTML : ic(W[id-1]);
const star = (on:boolean):string => `<svg class="star ${on?'on':''}" viewBox="0 0 24 24"><path d="M12 3.2 L14.6 8.9 L20.8 9.6 L16.2 13.8 L17.5 19.9 L12 16.8 L6.5 19.9 L7.8 13.8 L3.2 9.6 L9.4 8.9 Z"/></svg>`;
const lock = `<svg class="lock" viewBox="0 0 24 24"><path d="M7.5 11 V8 a4.5 4.5 0 0 1 9 0 V11" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="5" y="10.5" width="14" height="10.5" rx="2.5" fill="currentColor"/></svg>`;

const order = WORLDS.flatMap(w=>w.stages);
const cleared = new Set(order.slice(0,20));
const got = (id:number):boolean[] => { const i=order.indexOf(id); return !cleared.has(id)?[false,false,false]:i<17?[true,true,i%5!==3]:[true,i!==18,i%4!==2]; };
const next = order[20];
const playable = (id:number):boolean => cleared.has(id)||id===next||id===order[21]||id===40;

function thumb(st:StageDef):string {
  const svg = stageThumb(st);
  const t = getTarget(st);
  if (!(st.judge.type==='envelope' && t.envelope)) {
    const y0 = thumbY(0, thumbRange(t.samples)).toFixed(1);
    const l = svg.querySelector('.thumb-line.probe-0')!;
    const a = document.createElementNS('http://www.w3.org/2000/svg','path');
    a.setAttribute('class','thumb-area'); a.setAttribute('d',`${l.getAttribute('d')} L142,${y0} L8,${y0} Z`);
    svg.insertBefore(a, svg.querySelector('.thumb-line'));
  }
  return svg.outerHTML;
}
function card(st:StageDef):string {
  const n = displayNo(st.id), ok = playable(st.id), c = cleared.has(st.id), nx = st.id===next;
  const src = unlockSources(st.id).map((x) => displayNo(x)).join(' か ');
  return `<li><button class="card ${c?'done':''} ${ok?'':'locked'} ${nx?'next':''}"><span class="scr">${thumb(st)}</span>
  <span class="row"><span class="no">${n}</span><span class="nm">${st.title}</span></span>
  <span class="row foot">${ok?`<span class="stars">${got(st.id).map(star).join('')}</span>`:`<span class="lk">${lock}${src} をクリア</span>`}${nx?'<b class="tag">つぎはここ</b>':st.practice?'<span class="pr">練習</span>':''}</span></button></li>`;
}
const groups = groupByWorld(allStages());
const q = new URLSearchParams(location.search);
const st = { mode: q.get('mode')??'dark', w: q.get('w')??'pc' };
const sum = (ids:readonly number[]):number => ids.reduce((a,id)=>a+got(id).filter(Boolean).length,0);
const navBtn = (k:string,l:string,on=false):string => `<button class="nb ${on?'on':''}">${NAV[k]}<span>${l}</span></button>`;
const navs = navBtn('puzzle','パズル',true)+navBtn('learn','学ぶ')+navBtn('lab','実験室')+navBtn('shop','ショップ');
const orn = (ids:string[]):string => ids.map(i=>`<span class="orn">${i==='desk-plant'?deskPlantIcon(2).outerHTML:i.match(/synth|tracer|pen/)?deskKitIcon(i).outerHTML:deskIcon(i).outerHTML}</span>`).join('');
const L=['desk-mug','desk-plant','desk-tester','desk-iron','desk-breadboard','desk-tube'], Rr=['desk-scope','desk-trophy','desk-synth','desk-tracer','desk-pen'];
document.querySelector('#frame')!.innerHTML = `
<aside class="shelf">${orn(L)}</aside>
<main class="app">
 <header class="top"><h1>回路パズル</h1><nav class="navs">${navs}</nav><span class="coin"><i></i>1240</span><button class="gear" aria-label="設定">${headerIcon('settings').outerHTML}</button></header>
 <div class="body">
  <nav class="worlds"><p class="tot">${star(true)}<b>${sum(order)}</b> / 426</p>${groups.map(g=>{const op=g.world.stages.some(playable);return `<button class="wi ${g.world.id===1?'on':''} ${op?'':'off'}"><span class="wx">${g.world.id}</span>${worldIcon(g.world.id)}<span class="wn">${g.world.title}</span><span class="wc">${op?`${sum(g.world.stages)}/${g.world.stages.length*3}`:lock}</span></button>`;}).join('')}</nav>
  <div class="list"><div class="strip">${orn([...L,...Rr])}</div>${groups.slice(0,3).map(g=>`<section><h2>${worldIcon(g.world.id)}<span class="ht"><span class="hx">${g.world.id}</span>${g.world.title}</span><span class="hs">${star(true)}${sum(g.world.stages)} / ${g.world.stages.length*3}</span><button class="lb">${NAV.learn}<span>学ぶ</span></button></h2><ul>${g.stages.map(card).join('')}</ul></section>`).join('')}</div>
 </div>
 <nav class="bottom">${navs}</nav>
</main>
<aside class="shelf">${orn(Rr)}</aside>`;
const apply = ():void => { document.documentElement.dataset.mode=st.mode; document.documentElement.dataset.w=st.w;
 document.querySelectorAll<HTMLElement>('#ctl button').forEach(b=>b.setAttribute('aria-pressed',String((st as Record<string,string>)[b.dataset.k!]===b.dataset.v))); };
document.querySelectorAll<HTMLElement>('#ctl button').forEach(b=>b.addEventListener('click',()=>{(st as Record<string,string>)[b.dataset.k!]=b.dataset.v!;apply();}));
apply();

if(q.get('y')) document.querySelector('.list')!.scrollTop=Number(q.get('y'));
