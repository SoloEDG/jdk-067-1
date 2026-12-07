import type { Action, Actor, Frame, Level, Tape, World } from '../shared/document';
import { addDirection } from '../shared/grid';
import { firstDivergence, type Divergence } from '../features/echoes/lib/divergence';
import { recordedAction } from '../features/echoes/model/playback';
import { reachedExit } from '../features/goals/lib/judge';
import { interactWithBeacon } from '../features/mechanisms/lib/beacon';
import { gatePower } from '../features/mechanisms/lib/plates';
import { isPassenger, liftTick, initialLift } from '../features/lift/lib/lift';
import { obstruction } from '../features/scene/lib/movement';

export type Turn = Readonly<{
  world: World;
  recorded: readonly Frame[];
  divergences: readonly Divergence[];
}>;

export function initialTurn(level: Level, active: number): Turn {
  const actors = Array.from({ length: active }, (_, index) => ({ id: index + 1, position: level.spawn }));
  return {
    world: {
      tick: 0, actors, beacon: { position: level.beacon },
      gates: { A: false, B: false }, handoffs: [], lift: level.lift ? initialLift() : undefined, won: false,
    },
    recorded: [],
    divergences: [],
  };
}

export function advanceTurn(level: Level, previous: Turn, past: readonly Tape[], action: Action, reference?: Tape): Turn {
  let world = { ...previous.world, tick: previous.world.tick + 1 };
  const frames = new Map<number, Frame>();
  const actionFor = (actorId: number): Action => {
    const tape = past[actorId - 1];
    return tape ? recordedAction(tape, world.tick - 1) : action;
  };
  for (const actor of world.actors) {
    if (world.lift && isPassenger(world.lift.car, actor.id)) continue;
    const { after, frame } = act(level, world, actor, actionFor(actor.id));
    world = after;
    frames.set(actor.id, frame);
  }
  if (world.lift && level.lift) {
    world = liftTick(level, level.lift, world, frames, actionFor);
  }
  let recorded = previous.recorded;
  const divergences = [...previous.divergences];
  for (const actor of world.actors) {
    const frame = frames.get(actor.id);
    if (!frame) continue;
    const tape = past[actor.id - 1];
    if (!tape) recorded = [...recorded, frame];
    const baseline = tape ?? reference;
    if (baseline && !divergences.some(entry => entry.actor === actor.id)) {
      const difference = firstDivergence(baseline, world.tick, frame);
      if (difference) divergences.push(difference);
    }
  }
  const live = world.actors.length;
  world = { ...world, won: world.won || reachedExit(level, world, live) };
  return { world, recorded, divergences };
}

export function runActions(level: Level, past: readonly Tape[], actions: readonly Action[], reference?: Tape): Turn[] {
  const turns = [initialTurn(level, past.length + 1)];
  for (const action of actions) {
    turns.push(advanceTurn(level, turns[turns.length - 1], past, action, reference));
  }
  return turns;
}

function act(level: Level, world: World, actor: Actor, action: Action): { after: World; frame: Frame } {
  if (action === 'wait') return { after: world, frame: { action, position: actor.position, outcome: { kind: 'wait' } } };
  if (action === 'interact') {
    const result = interactWithBeacon(world, actor);
    return { after: result.world, frame: { action, position: actor.position, outcome: result.outcome } };
  }
  const target = addDirection(actor.position, action);
  const blocked = obstruction(level, world.gates, target);
  if (blocked) return { after: world, frame: { action, position: actor.position, outcome: blocked } };
  const actors = world.actors.map(other => other.id === actor.id ? { ...other, position: target } : other);
  return {
    after: { ...world, actors, gates: gatePower(level, actors) },
    frame: { action, position: target, outcome: { kind: 'move' } },
  };
}
