import re, pathlib
root = pathlib.Path('src/ui')
def cut(text, start, end=None):
    """The part of a file from the line that starts with `start` (with the comment above it) up to the one that starts with `end`."""
    lines = text.split('\n')
    a = next(i for i, l in enumerate(lines) if l.startswith(start))
    while a > 0 and (lines[a-1].startswith('/**') or lines[a-1].startswith(' *') or lines[a-1].startswith('//')): a -= 1
    if end is None: b = len(lines)
    else:
        b = next(i for i, l in enumerate(lines) if i > a and l.startswith(end))
        while b > 0 and (lines[b-1].startswith('/**') or lines[b-1].startswith(' *') or lines[b-1].startswith('//')): b -= 1
    return '\n'.join(lines[a:b]).strip('\n') + '\n'

# --- Panels.tsx -> Codex, Settings, Help, Results
p = (root / 'modals/Panels.tsx').read_text()
codex = cut(p, 'export function CodexPanel', 'const QUALITIES')
settings = cut(p, 'const QUALITIES', 'export function HelpPanel')
help_ = cut(p, 'export function HelpPanel', 'function awards')
results = cut(p, 'function awards')
(root / 'modals/Codex.tsx').write_text("""import { useState } from 'react';
import { CONCEPT_IDS, CONCEPTS } from '../../engine/concepts';
import { useGame } from '../../store/gameStore';
import { ShiftChart } from '../charts/Charts';
import { IconClose } from '../icons';

""" + codex)
(root / 'modals/Settings.tsx').write_text("""import { useState } from 'react';
import { useGame, type Quality } from '../../store/gameStore';
import { IconClose } from '../icons';

""" + settings)
(root / 'modals/Help.tsx').write_text("""import { useGame } from '../../store/gameStore';
import { IconClose } from '../icons';

""" + help_)
(root / 'modals/Results.tsx').write_text("""import { useEffect, useState } from 'react';
import { PERSONALITIES } from '../../engine/ai';
import { awardBreakdown, awardInputFor, awardKey, localSeatOf, useProfile } from '../../cosmetics/profile';
import { useOnline } from '../../net/online';
import { GROUP_IDS } from '../../engine/board';
import { CONCEPT_IDS } from '../../engine/concepts';
import { netWorth, ownsGroup } from '../../engine/engine';
import type { GameState } from '../../engine/types';
import { useGame } from '../../store/gameStore';
import { WorthChart } from '../charts/Charts';
import { money } from '../format';
import { agree } from '../grammar';
import { Portrait } from '../Portrait';

""" + results)
(root / 'modals/Panels.tsx').unlink()

# --- Hud.tsx -> hud/*
h = (root / 'Hud.tsx').read_text()
(root / 'hud').mkdir(exist_ok=True)
num = cut(h, 'export function useAnimatedNumber', 'export function Hud()')
top = cut(h, 'function TopBar', 'function Players(')
players = cut(h, 'function Players(', 'function statusOf')
bar = cut(h, 'function statusOf', 'export function describeSpace')
tile = cut(h, 'export function describeSpace', 'export function Toasts')
toasts = cut(h, 'export function Toasts', 'export function LogPanel')
logp = cut(h, 'export function LogPanel', 'function OnlineControls')
online = cut(h, 'function OnlineControls')
(root / 'hud/useAnimatedNumber.ts').write_text("import { useEffect, useRef, useState } from 'react';\n\n/** A number that counts up or down to its new value. */\n" + num)
(root / 'hud/TopBar.tsx').write_text("""import { useEffect } from 'react';
import { moodOf } from '../../engine/mood';
import type { GameState } from '../../engine/types';
import { FINALE_MULT, isFinale } from '../../engine/wheel';
import { useOnline } from '../../net/online';
import { useGame } from '../../store/gameStore';
import { money } from '../format';
import { IconBook, IconEye, IconGear, IconLog, IconOverhead, IconTarget, IconTrendDown, IconTrendUp, IconVault } from '../icons';
import { SocialButton } from '../SocialWheel';
import { WheelChip } from '../TableEvents';
import { useAnimatedNumber } from './useAnimatedNumber';

""" + top.replace('function TopBar', 'export function TopBar') + '\n' + online)
(root / 'hud/PlayerCards.tsx').write_text("""import { PERSONALITIES } from '../../engine/ai';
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

""" + players.replace('function Players(', 'export function Players(', 1))
(root / 'hud/ActionBar.tsx').write_text("""import { BAIL, GROUPS, SPACES } from '../../engine/board';
import { contractProgress, expansionFor } from '../../engine/engine';
import type { GameState } from '../../engine/types';
import { controlsSeat, useOnline } from '../../net/online';
import { actorOf, everybodyOut, isBusy, useGame } from '../../store/gameStore';
import { money } from '../format';
import { agree } from '../grammar';
import { IconBuild, IconDice, IconFast, IconNext, IconScales, IconTrade } from '../icons';
import { Portrait } from '../Portrait';
import { skillLine, Sleeve } from '../Skills';
import { trickLine } from '../Tricks';

""" + bar.replace('function ActionBar(', 'export function ActionBar(', 1))
(root / 'hud/TilePanel.tsx').write_text("""import { GROUPS, NETWORK_RENT, SPACES, UTILITY_MULT, WAGE } from '../../engine/board';
import { elasticityAt } from '../../engine/econ';
import { effectivePi, hhi, plantCostFor, rentFor, structureOf } from '../../engine/engine';
import type { GameState } from '../../engine/types';
import { priceOf, wheelWageMult } from '../../engine/wheel';
import { useGame } from '../../store/gameStore';
import { MarketChart } from '../charts/Charts';
import { hhiLabel, money, STRUCTURE_LABEL, times } from '../format';
import { IconClose } from '../icons';
import { Changed } from '../TableEvents';

""" + tile.replace('function TilePanel(', 'export function TilePanel(', 1))
(root / 'hud/Toasts.tsx').write_text("""import { CONCEPTS } from '../../engine/concepts';
import { useGame } from '../../store/gameStore';
import { agree } from '../grammar';
import { IconClose } from '../icons';

""" + toasts)
(root / 'hud/LogPanel.tsx').write_text("""import { useGame } from '../../store/gameStore';
import { agree } from '../grammar';
import { IconClose } from '../icons';

""" + logp)
(root / 'Hud.tsx').write_text("""import { useGame } from '../store/gameStore';
import { ActionBar } from './hud/ActionBar';
import { Players } from './hud/PlayerCards';
import { TilePanel } from './hud/TilePanel';
import { TopBar } from './hud/TopBar';
import { SocialOverlay, SocialWheel } from './SocialWheel';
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
    </div>
  );
}
""")
