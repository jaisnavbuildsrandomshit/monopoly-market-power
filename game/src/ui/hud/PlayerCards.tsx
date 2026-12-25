import { PERSONALITIES } from '../../engine/ai';
import { GROUPS, GROUP_IDS } from '../../engine/board';
import { netWorth } from '../../engine/engine';
import { PERKS } from '../../engine/perks';
import { hasSkills, skillOf } from '../../engine/skills';
import { handOf } from '../../engine/tricks';
import type { GameState, Player } from '../../engine/types';
import { useOnline } from '../../net/online';
import { REACTIONS } from '../../net/protocol';
import { useGame } from '../../store/gameStore';
import { money } from '../format';
import { Portrait } from '../Portrait';
import { SkillMark, SkillTags } from '../Skills';
import { BountyBadge } from '../TableEvents';
import { useAnimatedNumber } from './useAnimatedNumber';

export function Players({ game }: { game: GameState }) {
  const cash = useGame((s) => s.visual.cash);
  return (
    <aside className="players" aria-label="Players">
      {game.players.map((p) => (
        <PlayerCard key={p.id} game={game} p={p} cash={cash[p.id] ?? p.cash} />
      ))}
    </aside>
  );
}

function PlayerCard({ game, p, cash }: { game: GameState; p: Player; cash: number }) {
  const shown = useAnimatedNumber(cash);
  const active = game.current === p.id && game.phase !== 'gameOver';
  // Counted as the table shows them, so a firm joins the card when its deed lands.
  const owner = useGame((s) => s.visual.owner);
  const firms = owner.filter((o) => o === p.id).length;
  const monos = GROUP_IDS.filter((g) => GROUPS[g].members.every((i) => owner[i] === p.id)).length;
  const worth = netWorth(game, p.id);
  const heat = Math.round(p.heat);
  const reaction = useOnline((s) => s.reactions.filter((r) => r.seat === p.id).at(-1));
  const perk = game.perks ? PERKS[p.token] : null;
  return (
    <article className={`player ${active ? 'active' : ''} ${p.bankrupt ? 'out' : ''}`} style={{ ['--pc' as string]: p.color }} aria-current={active} title={perk ? `${perk.name}: ${perk.text}${hasSkills(game) ? ` ${skillOf(game, p.id).name}: ${skillOf(game, p.id).text}` : ''}` : undefined}>
      {reaction ? (
        <span key={reaction.key} className="bubble" role="status">
          {REACTIONS[reaction.id]}
        </span>
      ) : null}
      <div className="player-top">
        <span className="player-token">
          <Portrait kind={p.token} badge />
          {game.bounty?.player === p.id ? <BountyBadge amount={game.bounty.amount} /> : null}
          <SkillMark game={game} player={p.id} />
        </span>
        <div className="player-id">
          <strong>{p.name}</strong>
          <span>
            {p.bankrupt ? 'Bankrupt' : p.bot ? PERSONALITIES[p.bot].title.replace(/^The /, '') : (perk?.name ?? 'Person')}
          </span>
        </div>
        <div className="player-cash">
          <strong>{money(shown)}</strong>
          <span>worth {money(worth)}</span>
        </div>
      </div>
      {!p.bankrupt ? (
        <>
          {game.simple ? null : <div className="heat" title={`Regulatory heat ${heat}/100. At 100 regulators fine you.`}>
            <span className="heat-label">Heat</span>
            <span className="heat-track">
              <i style={{ width: `${Math.min(100, heat)}%` }} className={heat >= 70 ? 'hot' : heat >= 40 ? 'warm' : ''} />
            </span>
            <span className="heat-num">{heat}</span>
          </div>}
          <div className="player-tags">
            {firms ? <span>{firms} firm{firms > 1 ? 's' : ''}</span> : null}
            {monos ? <span className="tag-mono">{monos} monopol{monos > 1 ? 'ies' : 'y'}</span> : null}
            {p.inCourt ? <span className="tag-court">In court</span> : null}
            {p.decree ? <span className="tag-court">Consent decree {p.decree}</span> : null}
            {handOf(game, p.id).length ? <span title="Tricks up their sleeve">{handOf(game, p.id).length} trick{handOf(game, p.id).length > 1 ? 's' : ''}</span> : null}
            {game.tricks?.covered[p.id] ? <span className="tag-mono">Free lunch</span> : null}
            <SkillTags game={game} player={p.id} />
            {p.legal ? <span>Legal team ×{p.legal}</span> : null}
          </div>
        </>
      ) : null}
    </article>
  );
}
