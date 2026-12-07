import type { Level, LiftEnd, LiftEvent, World } from '../../../shared/document';
import { samePoint } from '../../../shared/grid';
import { chooseEnd, eligibleBoarder, liftEnds } from '../lib/lift';

export function endName(end: LiftEnd): string {
  return end === 'upper' ? '上端' : '下端';
}

export function carStatus(world: World): string {
  const car = world.lift?.car;
  if (!car) return '—';
  if (car.kind === 'docked') {
    return world.tick >= car.readyAt ? `${endName(car.at)}待命` : `${endName(car.at)}整备中`;
  }
  return car.passenger !== null
    ? `载客运行中 · 剩余 ${car.remaining} 拍`
    : `空厢调度中 · 剩余 ${car.remaining} 拍`;
}

export type EndStatus = Readonly<{
  end: LiftEnd;
  since: number | undefined;
  holders: readonly number[];
  lastExpiredTick: number | undefined;
}>;

export function endStatus(world: World, level: Level, end: LiftEnd): EndStatus {
  const lift = world.lift!;
  const config = level.lift!;
  const pedal = config.ends[end].pedal;
  return {
    end,
    since: lift.calls[end],
    holders: world.actors.filter(actor => samePoint(actor.position, pedal)).map(actor => actor.id),
    lastExpiredTick: [...lift.log].reverse().find(event => event.kind === 'expired' && event.end === end)?.tick,
  };
}

/** 当前实际可登乘的人：厢已（或即将）就绪、召唤次拍成熟且本轮调度落在本端时，下一个登厢者。 */
export function previewBoarder(world: World, level: Level): { actor: number; end: LiftEnd } | undefined {
  const lift = world.lift;
  const config = level.lift;
  if (!lift || !config || lift.car.kind !== 'docked') return undefined;
  if (world.tick + 1 < lift.car.readyAt) return undefined;
  const ripe = liftEnds.filter(end => {
    const since = lift.calls[end];
    return since !== undefined && since <= world.tick;
  });
  const serve = chooseEnd(lift.calls, ripe, lift.car.at);
  if (serve === undefined || serve !== lift.car.at) return undefined;
  const actor = eligibleBoarder(world, config, serve);
  return actor === undefined ? undefined : { actor, end: serve };
}

export function recentLiftEvents(world: World, count = 5): readonly LiftEvent[] {
  return world.lift ? [...world.lift.log].slice(-count).reverse() : [];
}
