import type { TokenKind } from '../engine/types';
import agatha from '../assets/portraits/agatha.webp';
import ida from '../assets/portraits/ida.webp';
import jet from '../assets/portraits/jet.webp';
import lou from '../assets/portraits/lou.webp';
import percival from '../assets/portraits/percival.webp';
import vivienne from '../assets/portraits/vivienne.webp';
import { TokenIcon } from './icons';

// Head-and-shoulders pictures of the six high rollers, photographed from the game's own models
// (people.html with aim=head and bg=none). A small badge keeps the board piece next to the face.

const FACES: Record<TokenKind, string> = { rocket: jet, diamond: vivienne, bars: lou, gear: ida, piggy: agatha, crown: percival };

export function Portrait({ kind, badge = false }: { kind: TokenKind; badge?: boolean }) {
  return (
    <span className="portrait" aria-hidden>
      <img src={FACES[kind]} alt="" width={256} height={256} draggable={false} decoding="async" />
      {badge ? (
        <i className="portrait-badge">
          <TokenIcon kind={kind} />
        </i>
      ) : null}
    </span>
  );
}
