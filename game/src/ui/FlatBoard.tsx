import { useEffect, type CSSProperties } from 'react';
import { GROUPS, SPACES } from '../engine/board';
import { useGame } from '../store/gameStore';
import { Portrait } from './Portrait';
import './flat.css';

// The same director, rules and decisions on systems without a working 3D context.
export function FlatBoard() {
  const game = useGame(s => s.game);
  const v = useGame(s => s.visual);
  const select = useGame(s => s.select);
  useEffect(() => {
    let frame = 0;
    const tick = (now: number) => {
      useGame.getState().tick(now);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  if (!game) return null;
  const current = game.players[game.current];
  return <section className="flat-board" aria-label="Board map">
    <div className="map-centre">
      <Portrait kind={current.token}/>
      <strong>{current.name}</strong>
      <span>{SPACES[v.pos[current.id]].name}</span>
      {v.dice && <b aria-label="Roll">{v.dice.join(' + ')}</b>}
    </div>
    {SPACES.map(({index:i,name,group}) => {
      const owner = v.owner[i];
      const occupants = game.players.filter(p=>!p.bankrupt && v.pos[p.id] === i);
      const x = i <= 9 ? 10-i : i <= 18 ? 1 : i <= 27 ? i-17 : 10;
      const y = i <= 9 ? 10 : i <= 18 ? 19-i : i <= 27 ? 1 : i-26;
      const label = [name,owner == null ? '' : 'Owned by '+game.players[owner].name,...occupants.map(p=>p.name)].filter(Boolean).join(', ');
      return <button key={i} onClick={()=>select(i)} title={label} aria-label={label}
        className={occupants.includes(current) ? 'here' : ''}
        style={{gridArea:y+' / '+x,'--group':group ? GROUPS[group].color : '#efce91', '--owner':owner == null ? 'transparent' : game.players[owner].color} as CSSProperties}>
        <span>{name}</span><b>{i}</b>
        {occupants.length>0 && <i>{occupants.map(p=><em key={p.id} style={{background:p.color}} />)}</i>}
      </button>;
    })}
  </section>;
}
