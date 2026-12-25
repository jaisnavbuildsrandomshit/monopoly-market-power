import { controlsSeat } from '../net/online';
import { actorOf, isBusy, useGame } from '../store/gameStore';
import { ActionBar } from './hud/ActionBar';
import { useVoice } from './hud/floor';
import { Players } from './hud/PlayerCards';
import { TilePanel } from './hud/TilePanel';
import { TopBar } from './hud/TopBar';
import { SocialOverlay, SocialWheel } from './SocialWheel';
import { StandoffShow } from './Standoff';
import { TableEventBanner } from './TableEvents';
import '../styles/hud.css';

/** Everything on the glass between you and the table. */
export function Hud() {
  const game = useGame((s) => s.game);
  // Open windows and open questions have the floor: news waits until they are done.
  useVoice('panel', useGame((s) => s.panel !== null || s.selected !== null));
  useVoice('ask', useGame((s) => !!s.game?.pending && !isBusy(s) && (s.game.pending.kind === 'card' || controlsSeat(s.game, actorOf(s.game)))));
  if (!game) return null;
  return (
    <div className="hud">
      <TopBar game={game} />
      <Players game={game} />
      <ActionBar game={game} />
      <TilePanel game={game} />
      <SocialWheel />
      <SocialOverlay />
      <TableEventBanner />
      <StandoffShow />
    </div>
  );
}
