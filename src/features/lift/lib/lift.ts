import type {
  Action, Frame, Level, LiftCar, LiftConfig, LiftEnd, LiftState, Point, World,
} from '../../../shared/document';
import { samePoint } from '../../../shared/grid';
import { gatePower } from '../../mechanisms/lib/plates';

export const rideTicks = 3;

export const liftEnds: readonly LiftEnd[] = ['upper', 'lower'];

export function otherEnd(end: LiftEnd): LiftEnd {
  return end === 'upper' ? 'lower' : 'upper';
}

export function initialLift(): LiftState {
  return { car: { kind: 'docked', at: 'upper', readyAt: 0 }, calls: { upper: undefined, lower: undefined }, log: [] };
}

export function isPassenger(car: LiftCar, actorId: number): boolean {
  return car.kind === 'transit' && car.passenger === actorId;
}

/** 厢体所在格：停靠时在踏板位，运行中按剩余拍数落在井道序列上。 */
export function carTile(config: LiftConfig, car: LiftCar): Point {
  if (car.kind === 'docked') return config.ends[car.at].pedal;
  const shaft = car.to === 'lower' ? config.shaft : [...config.shaft].reverse();
  const path = [config.ends[otherEnd(car.to)].pedal, ...shaft, config.ends[car.to].pedal];
  return path[rideTicks - car.remaining];
}

/** 某端踏板上实际可登乘的人（同板取编号最小者，保证确定性）。 */
export function eligibleBoarder(world: World, config: LiftConfig, end: LiftEnd): number | undefined {
  const pedal = config.ends[end].pedal;
  let chosen: number | undefined;
  for (const actor of world.actors) {
    if (samePoint(actor.position, pedal) && (chosen === undefined || actor.id < chosen)) chosen = actor.id;
  }
  return chosen;
}

/** 调度优先级：等待较久的一端优先；同拍请求先处理对侧。 */
export function chooseEnd(
  calls: Record<LiftEnd, number | undefined>,
  ripe: readonly LiftEnd[],
  carAt: LiftEnd,
): LiftEnd | undefined {
  if (ripe.length === 0) return undefined;
  if (ripe.length === 1) return ripe[0];
  const [a, b] = ripe;
  if (calls[a] === calls[b]) return otherEnd(carAt);
  return (calls[a]! < calls[b]!) ? a : b;
}

/**
 * 每拍的升降厢阶段，在全员行动之后执行：
 * a. 推进运行中的厢（到站先放乘客离厢，下一拍才允许接替登厢）；
 * b. 登记/注销两端召唤（踏板持续被站住才保留，离板即失效并记录时刻）；
 * c. 调度空厢（载客出发或空厢响应召唤）。
 * 乘客帧与登厢帧会直接写入 frames。
 */
export function liftTick(
  level: Level,
  config: LiftConfig,
  world: World,
  frames: Map<number, Frame>,
  actionFor: (actorId: number) => Action,
): World {
  const lift = world.lift!;
  const tick = world.tick;
  let car = lift.car;
  const calls: Record<LiftEnd, number | undefined> = { ...lift.calls };
  let log = lift.log;
  let actors = world.actors;
  const moveActor = (id: number, position: Point) => {
    actors = actors.map(actor => actor.id === id ? { ...actor, position } : actor);
  };

  if (car.kind === 'transit') {
    const remaining = car.remaining - 1;
    if (remaining <= 0) {
      const arrived = car.to;
      const passenger = car.passenger;
      car = { kind: 'docked', at: arrived, readyAt: tick + 1 };
      if (passenger !== null) {
        const alight = config.ends[arrived].alight;
        moveActor(passenger, alight);
        frames.set(passenger, { action: actionFor(passenger), position: alight, outcome: { kind: 'alight', end: arrived } });
      }
      log = [...log, { kind: 'arrive', end: arrived, actor: passenger, tick }];
    } else {
      car = { ...car, remaining };
      if (car.passenger !== null) {
        const tile = carTile(config, car);
        moveActor(car.passenger, tile);
        frames.set(car.passenger, { action: actionFor(car.passenger), position: tile, outcome: { kind: 'ride' } });
      }
    }
  }

  for (const end of liftEnds) {
    const occupied = actors.some(actor => samePoint(actor.position, config.ends[end].pedal));
    if (occupied && calls[end] === undefined) {
      calls[end] = tick;
      log = [...log, { kind: 'called', end, tick }];
    } else if (!occupied && calls[end] !== undefined) {
      calls[end] = undefined;
      log = [...log, { kind: 'expired', end, tick }];
    }
  }

  if (car.kind === 'docked' && tick >= car.readyAt) {
    const ripe = liftEnds.filter(end => calls[end] !== undefined && calls[end]! < tick);
    const serve = chooseEnd(calls, ripe, car.at);
    if (serve !== undefined) {
      if (serve === car.at) {
        const boarder = eligibleBoarder({ ...world, actors }, config, serve);
        if (boarder !== undefined) {
          const frame = frames.get(boarder);
          if (frame) frames.set(boarder, { ...frame, outcome: { kind: 'board', end: serve } });
          car = { kind: 'transit', to: otherEnd(serve), remaining: rideTicks, passenger: boarder };
          const pedal = config.ends[serve].pedal;
          const stillHeld = actors.some(actor => actor.id !== boarder && samePoint(actor.position, pedal));
          if (!stillHeld) calls[serve] = undefined;
          log = [...log, { kind: 'board', end: serve, actor: boarder, tick }];
        }
      } else {
        const from = car.at;
        car = { kind: 'transit', to: serve, remaining: rideTicks, passenger: null };
        log = [...log, { kind: 'depart', from, to: serve, tick }];
      }
    }
  }

  return { ...world, actors, gates: gatePower(level, actors), lift: { car, calls, log } };
}
