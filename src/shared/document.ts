export type Point = Readonly<{ x: number; y: number }>;
export type Direction = 'up' | 'down' | 'left' | 'right';
export type Gate = 'A' | 'B';
export type Action = 'wait' | 'interact' | Direction;
export type Actor = Readonly<{ id: number; position: Point }>;
export type Beacon = { holder: number } | { position: Point };
export type Handoff = Readonly<{ from: number; to: number; tick: number }>;

export type LiftEnd = 'upper' | 'lower';
export type LiftEndConfig = Readonly<{ pedal: Point; alight: Point }>;
export type LiftConfig = Readonly<{
  shaft: readonly Point[];
  ends: Record<LiftEnd, LiftEndConfig>;
}>;
export type LiftCar =
  | Readonly<{ kind: 'docked'; at: LiftEnd; readyAt: number }>
  | Readonly<{ kind: 'transit'; to: LiftEnd; remaining: number; passenger: number | null }>;
export type LiftEvent = Readonly<{ tick: number } & (
  | { kind: 'called' | 'expired'; end: LiftEnd }
  | { kind: 'board'; end: LiftEnd; actor: number }
  | { kind: 'depart'; from: LiftEnd; to: LiftEnd }
  | { kind: 'arrive'; end: LiftEnd; actor: number | null }
)>;
export type LiftState = Readonly<{
  car: LiftCar;
  calls: Record<LiftEnd, number | undefined>;
  log: readonly LiftEvent[];
}>;

export type Level = Readonly<{
  name: string;
  map: readonly string[];
  spawn: Point;
  beacon: Point;
  exit: Point;
  gates: Record<Gate, Point>;
  plates: Record<Gate, Point>;
  lift?: LiftConfig | undefined;
}>;

export type Outcome =
  | { kind: 'wait' | 'move' | 'wall' | 'pick' | 'drop' | 'miss' | 'ride' }
  | { kind: 'gate'; gate: Gate }
  | { kind: 'take'; from: number }
  | { kind: 'board' | 'alight'; end: LiftEnd };

export type Frame = Readonly<{
  action: Action;
  position: Point;
  outcome: Outcome;
}>;

export type Tape = Readonly<{ id: number; frames: readonly Frame[] }>;
export type World = Readonly<{
  tick: number;
  actors: readonly Actor[];
  beacon: Beacon;
  gates: Record<Gate, boolean>;
  handoffs: readonly Handoff[];
  lift: LiftState | undefined;
  won: boolean;
}>;
