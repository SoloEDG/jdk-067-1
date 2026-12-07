import type { CSSProperties } from 'react';
import type { Gate, Level, Point, World } from '../../../shared/document';
import { seconds } from '../../../shared/clock';
import { samePoint } from '../../../shared/grid';
import { carTile, liftEnds } from '../../lift/lib/lift';
import { endName, previewBoarder } from '../../lift/model/telemetry';
import { Cells } from './Cells';

const styles = (point: Point) => ({
  '--x': point.x + 1,
  '--y': point.y + 1,
} as CSSProperties);

export function Board({ level, world, active, interactive, route, onTile }: {
  level: Level;
  world: World;
  active: number;
  interactive: boolean;
  route: readonly Point[];
  onTile: (point: Point) => void;
}) {
  const boarder = previewBoarder(world, level);
  return <div className="board" style={{ '--cols': level.map[0].length, '--rows': level.map.length } as CSSProperties}
    aria-label="双门中继站地图">
    <Cells level={level} interactive={interactive} onTile={onTile} />
    {(['A', 'B'] as const).map(id => <PlateAndGate key={id} world={world} level={level} id={id} />)}
    {level.lift && world.lift && <LiftLayer level={level} world={world} />}
    <span className="marker spawn" style={styles(level.spawn)} aria-hidden="true"><i /></span>
    <span className="marker exit" style={styles(level.exit)} aria-hidden="true"><i>↗</i></span>
    {route.map(point => <i className="marker route" key={point.x + ':' + point.y} style={styles(point)} />)}
    {'position' in world.beacon && <i className="marker beacon" style={styles(world.beacon.position)} aria-label="地面信标"><i /></i>}
    {world.actors.map(actor => {
      const overlap = world.actors.filter(other => samePoint(other.position, actor.position));
      const offset = (overlap.indexOf(actor) - (overlap.length - 1) / 2) * 23;
      const carrying = 'holder' in world.beacon && world.beacon.holder === actor.id;
      const boardable = boarder?.actor === actor.id;
      return <span key={actor.id} className={'marker actor ' + (actor.id === active ? 'present' : 'ghost') + ' actor-' + actor.id + (boardable ? ' boardable' : '')}
        style={{ ...styles(actor.position), '--offset': offset + '%' } as CSSProperties}
        aria-label={`第 ${actor.id} 轮位于 ${actor.position.x},${actor.position.y}${carrying ? '，手持信标' : ''}${boardable ? '，可登乘升降厢' : ''}`}
        data-testid={'actor-' + actor.id} data-x={actor.position.x} data-y={actor.position.y} data-carrying={carrying}>
        <i>{actor.id}{carrying && <b />}</i>
      </span>;
    })}
  </div>;
}

function PlateAndGate({ world, level, id }: { world: World; level: Level; id: Gate }) {
  return <>
    <span className={`marker plate circuit-${id} ${world.gates[id] ? 'powered' : ''}`} style={styles(level.plates[id])} aria-hidden="true"><i>{id}</i></span>
    <span className={`marker gate circuit-${id} ${world.gates[id] ? 'powered' : ''}`} style={styles(level.gates[id])} aria-hidden="true"><i /></span>
  </>;
}

function LiftLayer({ level, world }: { level: Level; world: World }) {
  const config = level.lift!;
  const lift = world.lift!;
  const car = carTile(config, lift.car);
  const riding = lift.car.kind === 'transit' && lift.car.passenger !== null;
  return <>
    {liftEnds.map(end => {
      const { pedal, alight } = config.ends[end];
      const calling = lift.calls[end] !== undefined;
      const expired = calling ? undefined
        : [...lift.log].reverse().find(event => event.kind === 'expired' && event.end === end);
      return <span key={end} style={{ display: 'contents' }}>
        <span className={`marker lift-pedal ${calling ? 'calling' : ''}`} style={styles(pedal)}
          data-testid={`lift-pedal-${end}`} aria-hidden="true"><i>{end === 'upper' ? '上' : '下'}</i></span>
        <span className="marker lift-door" style={styles(alight)} aria-hidden="true"><i>门</i></span>
        {calling && <span className={`lift-tag calling ${end}`} style={styles(pedal)} aria-hidden="true">召唤中</span>}
        {expired && <span className={`lift-tag expired ${end}`} style={styles(pedal)}
          data-testid={`lift-expired-${end}`} aria-label={`${endName(end)}预约于 ${seconds(expired.tick)} 秒失效`}>
          预约失效 {seconds(expired.tick)}s
        </span>}
      </span>;
    })}
    <span className={`marker lift-car ${lift.car.kind}`} style={styles(car)}
      data-testid="lift-car-marker" data-x={car.x} data-y={car.y} aria-label="升降厢位置">
      <i>{riding ? '▣' : '⇅'}</i>
    </span>
  </>;
}
