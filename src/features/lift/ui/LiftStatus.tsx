import { seconds } from '../../../shared/clock';
import type { Level, LiftEvent, World } from '../../../shared/document';
import { liftEnds } from '../lib/lift';
import { carStatus, endName, endStatus, previewBoarder, recentLiftEvents } from '../model/telemetry';

function describeEvent(event: LiftEvent): string {
  const at = `${seconds(event.tick)} 秒`;
  switch (event.kind) {
    case 'called': return `${at} · ${endName(event.end)}发起召唤`;
    case 'expired': return `${at} · ${endName(event.end)}预约失效`;
    case 'board': return `${at} · 分身 ${event.actor} 登厢（${endName(event.end)}）`;
    case 'depart': return `${at} · 空厢驶往${endName(event.to)}`;
    case 'arrive': return event.actor !== null
      ? `${at} · 分身 ${event.actor} 抵达${endName(event.end)}`
      : `${at} · 空厢抵达${endName(event.end)}`;
  }
}

export function LiftStatus({ world, level }: { world: World; level: Level }) {
  if (!world.lift || !level.lift) return null;
  const boarder = previewBoarder(world, level);
  const events = recentLiftEvents(world);
  return <section className="lift-status" aria-labelledby="lift-title">
    <h2 id="lift-title">升降厢</h2>
    <div className="mechanism-row">
      <span className="circuit-badge lift-badge">⇅</span><span>厢体</span>
      <strong data-testid="lift-car">{carStatus(world)}</strong>
    </div>
    {liftEnds.map(end => {
      const info = endStatus(world, level, end);
      const waiting = info.since !== undefined;
      return <div key={end} className="mechanism-row">
        <span>{endName(end)}踏板</span>
        <strong data-testid={`lift-call-${end}`} className={waiting ? 'powered' : ''}>
          {waiting
            ? `召唤中 · 已等 ${world.tick - info.since!} 拍（分身 ${info.holders.join('、')}）`
            : info.lastExpiredTick !== undefined
              ? `预约失效于 ${seconds(info.lastExpiredTick)} 秒`
              : '无召唤'}
        </strong>
      </div>;
    })}
    <div className="mechanism-row">
      <span>可登乘</span>
      <strong data-testid="lift-boarder" className={boarder ? 'powered' : ''}>
        {boarder ? `分身 ${boarder.actor}（${endName(boarder.end)}）` : '—'}
      </strong>
    </div>
    {events.length > 0 && <ul className="lift-events" data-testid="lift-events">
      {events.map((event, index) => <li key={event.tick + ':' + index}
        className={event.kind === 'expired' ? 'expired' : ''}>{describeEvent(event)}</li>)}
    </ul>}
  </section>;
}
