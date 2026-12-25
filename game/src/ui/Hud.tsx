import { useGame } from '../store/gameStore';
import { ActionBar } from './hud/ActionBar';
import { Players } from './hud/PlayerCards';
import { TilePanel } from './hud/TilePanel';
import { TopBar } from './hud/TopBar';
import { SocialOverlay, SocialWheel } from './SocialWheel';
import { StandoffShow } from './Standoff';
import { TableEventBanner } from './TableEvents';

/** Everything on the glass between you and the table. */
export function Hud() {
  const game = useGame((s) => s.game);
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
