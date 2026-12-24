import type { TokenKind } from '../engine/types';
import brick from '../assets/portraits/brick.webp';
import lucien from '../assets/portraits/lucien.webp';
import odile from '../assets/portraits/odile.webp';
import ruby from '../assets/portraits/ruby.webp';
import vik from '../assets/portraits/vik.webp';
import zara from '../assets/portraits/zara.webp';
import { TokenIcon } from './icons';

// Head-and-shoulders pictures of the six high rollers, photographed from the game's own models
// (people.html with aim=head and bg=none). A small badge keeps the board piece next to the face.

const FACES: Record<TokenKind, string> = { rocket: zara, diamond: ruby, bars: brick, gear: vik, piggy: odile, crown: lucien };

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
