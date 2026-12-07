import { advanceTurn, initialTurn, runActions, type Turn } from '../src/app/turn';
import { station } from '../src/features/scene/model/level';
import { makeTape } from '../src/features/recording/model/tracks';
import { roundTicks } from '../src/shared/clock';
import type { Action, Level, Tape } from '../src/shared/document';

let failures = 0;
function check(label: string, ok: boolean, detail?: unknown) {
  if (ok) console.log('PASS ' + label);
  else {
    failures++;
    console.log('FAIL ' + label + (detail === undefined ? '' : ' — ' + JSON.stringify(detail)));
  }
}

const pad = (actions: Action[]): Action[] =>
  [...actions, ...Array<Action>(Math.max(0, roundTicks - actions.length)).fill('wait')];
const waits = (n: number): Action[] => Array<Action>(n).fill('wait');
const at = (tape: Tape, tick: number) => tape.frames[tick - 1];

function record(level: Level, past: Tape[], actions: Action[], reference?: Tape) {
  const turns = runActions(level, past, actions, reference);
  const final = turns[turns.length - 1];
  return { turns, final, tape: makeTape(past.length + 1, final.recorded) };
}

// ---------------------------------------------------------------------------
// 场景一：两次按钮同时按下、离板时刻不同 —— 守住踏板的一端先换层
// 分身1/2 守闸门踏板；分身3 先乘厢到下端，第 20 拍踩下端踏板、第 21 拍离板；
// 分身4 第 20 拍踩上端踏板并一直守住。两端同拍发起召唤，下端预约先失效。
// ---------------------------------------------------------------------------
const actionsA = pad(['up', 'up', 'right']);
const actionsB = pad(['down', 'down', 'right']);
const actionsC = pad([
  ...Array<Action>(10).fill('right'),       // 1-10 沿通道到 (11,4)
  'down', 'down', 'down',                   // 11-13 到上端踏板 (11,7)
  ...waits(6),                              // 14 登厢，15-16 随厢，17 到下端，18-19 等待
  'right',                                  // 20 踩下端踏板 (11,10)
  'left',                                   // 21 离板 → 下端预约失效
]);
const actionsD = pad([
  ...Array<Action>(10).fill('right'),       // 1-10 沿通道到 (11,4)
  'down', 'down',                           // 11-12 到 (11,6)
  ...waits(7),                              // 13-19 等待
  'down',                                   // 20 踩上端踏板 (11,7)，之后一直守住
]);

const r1 = record(station, [], actionsA);
const r2 = record(station, [r1.tape], actionsB);
const r3 = record(station, [r1.tape, r2.tape], actionsC);
const r4 = record(station, [r1.tape, r2.tape, r3.tape], actionsD);
const log = r4.final.world.lift!.log;

check('S1 四轮录制全程无回放偏差', r4.final.divergences.length === 0, r4.final.divergences);
check('S1 分身3 第14拍于上端登厢', at(r3.tape, 14).outcome.kind === 'board'
  && at(r3.tape, 14).position.x === 11 && at(r3.tape, 14).position.y === 7, at(r3.tape, 14));
check('S1 分身3 运行三拍随厢移动', at(r3.tape, 15).outcome.kind === 'ride'
  && at(r3.tape, 15).position.x === 11 && at(r3.tape, 15).position.y === 8
  && at(r3.tape, 16).outcome.kind === 'ride'
  && at(r3.tape, 16).position.x === 11 && at(r3.tape, 16).position.y === 9,
  [at(r3.tape, 15), at(r3.tape, 16)]);
check('S1 分身3 第17拍到站离厢至下端厢门', at(r3.tape, 17).outcome.kind === 'alight'
  && at(r3.tape, 17).position.x === 10 && at(r3.tape, 17).position.y === 10, at(r3.tape, 17));
check('S1 分身3 离板后未再换层',
  !r3.tape.frames.slice(17).some(f => f.outcome.kind === 'board' || f.outcome.kind === 'ride' || f.outcome.kind === 'alight'));
check('S1 下端预约于第21拍失效', log.some(e => e.kind === 'expired' && e.end === 'lower' && e.tick === 21),
  log.filter(e => e.kind === 'expired'));
check('S1 上端预约始终保留（未失效）', !log.some(e => e.kind === 'expired' && e.end === 'upper'));
check('S1 同拍请求后空厢于第21拍驶往上端（对侧优先）',
  log.some(e => e.kind === 'depart' && e.tick === 21 && e.to === 'upper'));
const firstBoard = log.find(e => e.kind === 'board' && e.tick >= 20);
check('S1 先换层的是守住踏板的分身4（第25拍登厢）',
  firstBoard !== undefined && firstBoard.kind === 'board' && firstBoard.actor === 4 && firstBoard.tick === 25, firstBoard);
check('S1 分身4 第28拍抵达下端', at(r4.tape, 28).outcome.kind === 'alight'
  && at(r4.tape, 28).position.x === 10 && at(r4.tape, 28).position.y === 10, at(r4.tape, 28));
check('S1 分身1/2 守住双门（3、4 未被闸门阻挡）',
  ![...r3.tape.frames, ...r4.tape.frames].some(f => f.outcome.kind === 'gate'));

// ---------------------------------------------------------------------------
// 场景二：原动作在没有真实厢体时必须明确失配
// 用同一批录像在没有升降厢的关卡里回放，登厢/随厢/到站帧必须报偏差。
// ---------------------------------------------------------------------------
const noLift: Level = { ...station, lift: undefined };
const control = runActions(noLift, [r1.tape, r2.tape, r3.tape], actionsD, r4.tape);
const divergences = control[control.length - 1].divergences;
const div3 = divergences.find(d => d.actor === 3);
const div4 = divergences.find(d => d.actor === 4);
check('S2 无厢体时分身3的原动作明确失配（第14拍 登厢→等待）',
  div3 !== undefined && div3.tick === 14 && div3.expected.outcome.kind === 'board' && div3.actual.outcome.kind === 'wait', div3);
check('S2 无厢体时分身4的原动作明确失配（第25拍 登厢→等待）',
  div4 !== undefined && div4.tick === 25 && div4.expected.outcome.kind === 'board' && div4.actual.outcome.kind === 'wait', div4);

// ---------------------------------------------------------------------------
// 场景三：厢内人和他持有的信标随厢移动
// ---------------------------------------------------------------------------
let seed: Turn = initialTurn(station, 1);
seed = {
  ...seed,
  world: {
    ...seed.world,
    actors: [{ id: 1, position: { x: 10, y: 7 } }],
    beacon: { holder: 1 },
  },
};
const turns3: Turn[] = [seed];
for (const action of ['right', 'wait', 'wait', 'wait', 'wait'] as Action[]) {
  turns3.push(advanceTurn(station, turns3[turns3.length - 1], [], action));
}
const end3 = turns3[turns3.length - 1];
check('S3 持信标者登厢后随厢换层', end3.world.actors[0].position.x === 10 && end3.world.actors[0].position.y === 10,
  end3.world.actors[0].position);
check('S3 信标全程由乘客持有并随厢到站', 'holder' in end3.world.beacon && end3.world.beacon.holder === 1, end3.world.beacon);
check('S3 运行中信标随厢（乘客位于井道内）',
  turns3[3].world.actors[0].position.x === 11 && turns3[3].world.actors[0].position.y === 8
  && 'holder' in turns3[3].world.beacon && turns3[3].world.beacon.holder === 1, turns3[3].world);
check('S3 帧序列为 登厢/随厢/到站',
  end3.recorded[1].outcome.kind === 'board' && end3.recorded[2].outcome.kind === 'ride'
  && end3.recorded[3].outcome.kind === 'ride' && end3.recorded[4].outcome.kind === 'alight',
  end3.recorded.map(f => f.outcome.kind));

// ---------------------------------------------------------------------------
// 场景四：优先响应等待较久的一端
// 下端第1拍起召唤、上端第3拍起召唤，厢在第4拍就绪时先驶往下端。
// ---------------------------------------------------------------------------
const tapeS4 = makeTape(1, [
  { action: 'wait', position: { x: 10, y: 7 }, outcome: { kind: 'wait' } },
  { action: 'wait', position: { x: 10, y: 7 }, outcome: { kind: 'wait' } },
  { action: 'right', position: { x: 11, y: 7 }, outcome: { kind: 'move' } },
  { action: 'wait', position: { x: 11, y: 7 }, outcome: { kind: 'wait' } },
]);
let seed4: Turn = initialTurn(station, 2);
seed4 = {
  ...seed4,
  world: {
    ...seed4.world,
    actors: [{ id: 1, position: { x: 10, y: 7 } }, { id: 2, position: { x: 10, y: 10 } }],
    lift: { car: { kind: 'docked', at: 'upper', readyAt: 4 }, calls: { upper: undefined, lower: undefined }, log: [] },
  },
};
let turn4 = seed4;
for (const action of ['right', 'wait', 'wait', 'wait'] as Action[]) {
  turn4 = advanceTurn(station, turn4, [tapeS4], action);
}
const car4 = turn4.world.lift!.car;
check('S4 等待较久的下端优先（空厢驶往下端，上端召唤继续等待）',
  car4.kind === 'transit' && car4.to === 'lower' && car4.passenger === null, car4);
check('S4 上端先踩板者未被提前载走', turn4.world.actors[0].position.x === 11 && turn4.world.actors[0].position.y === 7
  && turn4.world.lift!.log.some(e => e.kind === 'depart' && e.tick === 4 && e.to === 'lower'), turn4.world.lift!.log);

// ---------------------------------------------------------------------------
// 场景五：同拍请求先处理对侧
// 两端第1拍同时发起召唤，厢在上端，应先空驶向下端。
// ---------------------------------------------------------------------------
const tapeS5 = makeTape(1, [
  { action: 'wait', position: { x: 11, y: 7 }, outcome: { kind: 'wait' } },
  { action: 'wait', position: { x: 11, y: 7 }, outcome: { kind: 'wait' } },
]);
let seed5: Turn = initialTurn(station, 2);
seed5 = {
  ...seed5,
  world: {
    ...seed5.world,
    actors: [{ id: 1, position: { x: 11, y: 7 } }, { id: 2, position: { x: 11, y: 10 } }],
    lift: { car: { kind: 'docked', at: 'upper', readyAt: 0 }, calls: { upper: undefined, lower: undefined }, log: [] },
  },
};
let turn5 = seed5;
for (const action of ['wait', 'wait'] as Action[]) {
  turn5 = advanceTurn(station, turn5, [tapeS5], action);
}
const car5 = turn5.world.lift!.car;
check('S5 同拍请求先处理对侧（厢在上端却先驶往下端）',
  car5.kind === 'transit' && car5.to === 'lower' && car5.passenger === null, car5);
check('S5 同拍时本端乘客未抢先登厢', turn5.world.actors[0].position.x === 11 && turn5.world.actors[0].position.y === 7
  && !turn5.world.lift!.log.some(e => e.kind === 'board'), turn5.world.lift!.log);

// ---------------------------------------------------------------------------
// 场景六：三轮接力通关 —— 信标 1→2→3 交接，分身3 乘升降厢到撤离层出口
// ---------------------------------------------------------------------------
const actionsW1 = pad(['up', 'interact', 'up', 'right']);
const actionsW2 = pad(['right', 'up', 'wait', 'interact', 'down', 'down', 'down']);
const actionsW3 = pad([
  'down', 'down', ...waits(4), 'interact',  // 接过信标
  'up', 'up', ...Array<Action>(10).fill('right'),  // 穿过双门到 (11,4)
  'down', 'down', 'down',                   // 到上端踏板 (11,7)
  ...waits(4),                              // 登厢、随厢、到站
  'down', 'left',                           // 前往出口 (9,11)
]);
const w1 = record(station, [], actionsW1);
const w2 = record(station, [w1.tape], actionsW2);
const w3 = record(station, [w1.tape, w2.tape], actionsW3);
check('S6 三轮录制全程无回放偏差', w3.final.divergences.length === 0, w3.final.divergences);
check('S6 信标完成 1→2→3 两次交接', w3.final.world.handoffs.length === 2
  && w3.final.world.handoffs[0].from === 1 && w3.final.world.handoffs[0].to === 2
  && w3.final.world.handoffs[1].from === 2 && w3.final.world.handoffs[1].to === 3, w3.final.world.handoffs);
check('S6 分身3 乘厢换层（第23拍登厢、第26拍到站）',
  at(w3.tape, 23).outcome.kind === 'board' && at(w3.tape, 26).outcome.kind === 'alight',
  [at(w3.tape, 23), at(w3.tape, 26)]);
check('S6 分身3 携信标抵达撤离层出口并通关', w3.final.world.won
  && at(w3.tape, 28).position.x === 9 && at(w3.tape, 28).position.y === 11, at(w3.tape, 28));

if (failures > 0) {
  throw new Error(`升降厢验证失败：${failures} 项未通过`);
}
console.log('全部验证通过');
