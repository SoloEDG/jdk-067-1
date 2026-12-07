import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { Workspace } from '../src/app/Workspace';

const html = renderToString(createElement(Workspace));

const expectations: [string, boolean][] = [
  ['渲染包含升降厢面板', html.includes('升降厢')],
  ['渲染包含厢体标记', html.includes('lift-car-marker')],
  ['渲染包含井道格', html.includes('shaft')],
  ['渲染包含上/下端踏板状态', html.includes('lift-call-upper') && html.includes('lift-call-lower')],
  ['渲染包含可登乘指示', html.includes('lift-boarder')],
  ['渲染包含撤离层出口', html.includes('出口')],
];

let failed = 0;
for (const [label, ok] of expectations) {
  console.log((ok ? 'PASS ' : 'FAIL ') + label);
  if (!ok) failed++;
}
if (failed > 0) throw new Error(`界面冒烟测试失败：${failed} 项未通过`);
console.log('界面冒烟测试通过');
