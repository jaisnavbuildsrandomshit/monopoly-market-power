import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { sfx } from '../audio/sfx';
import { AURA_ITEMS, EYEWEAR_ITEMS, FINISH_ITEMS, HAIR_NAMES, HAT_ITEMS, HEAD_ITEMS, DICE_ITEMS, NECK_ITEMS, OUTFIT_WAYS, PIECE_ITEMS, SKIN_NAMES, type Item, type Kind, type Rarity } from '../cosmetics/catalog';
import { BIOS } from '../cosmetics/bios';
import { ItemIcon, type IconKind } from '../cosmetics/ItemIcon';
import { useWardrobeNav } from '../cosmetics/nav';
import { TOKENS, useProfile } from '../cosmetics/profile';
import { AURAS, DICE, EYEWEAR, FINISHES, HAIR_COLORS, HATS, HEADS, NECKWEAR, OUTFITS, PIECES, SKIN_TONES, type Look } from '../cosmetics/types';
import { PERKS } from '../engine/perks';
import { SKILLS } from '../engine/skills';
import type { TokenKind } from '../engine/types';
import { useOnline } from '../net/online';
import { useGame } from '../store/gameStore';
import { CAST } from '../three/characters/cast';
import { WardrobeStage } from '../three/wardrobe/WardrobeStage';
import { Portrait } from './Portrait';
import { PLAYER_COLORS } from '../cosmetics/seats';
import '../styles/wardrobe.css';

// The dressing room. Click anything to try it on at once; things you do not own can be unlocked with chips.

interface Option {
  field: keyof Look;
  value: Look[keyof Look];
  /** What you buy (null = always free). Outfits use "token:index" as the id. */
  buy: { kind: Kind; id: string } | null;
  name: string;
  blurb: string;
  price: number;
  rarity: Rarity;
  icon: { kind: IconKind; id: string; swatch?: readonly string[] };
}

interface Group {
  label: string;
  field: keyof Look;
  options: Option[];
}

interface Tab {
  id: string;
  label: string;
  focus: 'body' | 'face' | 'piece' | 'dice';
  groups: (token: TokenKind) => Group[];
}

const free = (field: keyof Look, value: Look[keyof Look], name: string, blurb: string, icon: Option['icon']): Option => ({ field, value, buy: null, name, blurb, price: 0, rarity: 'common', icon });

function fromTable<T extends string>(field: keyof Look, kind: Exclude<Kind, 'outfit'>, ids: readonly T[], table: Record<T, Item>): Option[] {
  return ids.map((id) => ({ field, value: id as Look[keyof Look], buy: { kind, id }, name: table[id].name, blurb: table[id].blurb, price: table[id].price, rarity: table[id].rarity, icon: { kind: kind as IconKind, id } }));
}

const TABS: Tab[] = [
  {
    id: 'outfit',
    label: 'Outfit',
    focus: 'body',
    groups: (token) => [
      {
        label: 'Outfit colours',
        field: 'outfit',
        options: Array.from({ length: OUTFITS }, (_, n) => {
          const w = OUTFIT_WAYS[token][n];
          return { field: 'outfit', value: n, buy: n === 0 ? null : { kind: 'outfit', id: `${token}:${n}` }, name: w.name, blurb: n === 0 ? 'The one they arrived in.' : `A new look for ${BIOS[token].short}.`, price: w.price, rarity: w.rarity, icon: { kind: 'outfit', id: String(n), swatch: w.swatch } } as Option;
        }),
      },
    ],
  },
  {
    id: 'hair',
    label: 'Hair and skin',
    focus: 'face',
    groups: () => [
      { label: 'Hair colour', field: 'hair', options: [free('hair', -1, 'Their own', 'Just as they came.', { kind: 'hair', id: '-1' }), ...HAIR_COLORS.map((_, i) => free('hair', i, HAIR_NAMES[i], 'Always free.', { kind: 'hair', id: String(i) }))] },
      { label: 'Skin tone', field: 'skin', options: [free('skin', -1, 'Their own', 'Just as they came.', { kind: 'skin', id: '-1' }), ...SKIN_TONES.map((_, i) => free('skin', i, SKIN_NAMES[i], 'Always free.', { kind: 'skin', id: String(i) }))] },
    ],
  },
  { id: 'hats', label: 'Hats', focus: 'face', groups: () => [{ label: 'Hats', field: 'hat', options: [free('hat', null, 'No hat', 'Bareheaded and brave.', { kind: 'hat', id: 'none' }), ...fromTable('hat', 'hat', HATS, HAT_ITEMS)] }] },
  {
    id: 'eyewear',
    label: 'Eyewear',
    focus: 'face',
    groups: () => [{ label: 'Eyewear', field: 'eyewear', options: [free('eyewear', 'own', 'Their own', 'Whatever they normally wear.', { kind: 'eyewear', id: 'own' }), free('eyewear', 'none', 'Nothing', 'Naked eyes at the table.', { kind: 'eyewear', id: 'none' }), ...fromTable('eyewear', 'eyewear', EYEWEAR, EYEWEAR_ITEMS)] }],
  },
  { id: 'neck', label: 'Neck', focus: 'body', groups: () => [{ label: 'Neckwear', field: 'neck', options: [free('neck', null, 'Nothing', 'A bare neck.', { kind: 'neck', id: 'none' }), ...fromTable('neck', 'neck', NECKWEAR, NECK_ITEMS)] }] },
  { id: 'heads', label: 'Animal heads', focus: 'face', groups: () => [{ label: 'Animal heads', field: 'head', options: [free('head', null, 'Their own head', 'Keep the face they have.', { kind: 'head', id: 'none' }), ...fromTable('head', 'head', HEADS, HEAD_ITEMS)] }] },
  { id: 'auras', label: 'Auras', focus: 'body', groups: () => [{ label: 'Auras', field: 'aura', options: [free('aura', null, 'No aura', 'Plain air.', { kind: 'aura', id: 'none' }), ...fromTable('aura', 'aura', AURAS, AURA_ITEMS)] }] },
  {
    id: 'piece',
    label: 'Board piece',
    focus: 'piece',
    groups: () => [
      { label: 'Piece', field: 'piece', options: fromTable('piece', 'piece', PIECES, PIECE_ITEMS) },
      { label: 'Finish', field: 'finish', options: fromTable('finish', 'finish', FINISHES, FINISH_ITEMS) },
    ],
  },
  { id: 'dice', label: 'Dice', focus: 'dice', groups: () => [{ label: 'Dice', field: 'dice', options: fromTable('dice', 'dice', DICE, DICE_ITEMS) }] },
];

/** Moves focus (and the choice) around a radio group or tab list with the arrow keys. */
function arrowNav(e: KeyboardEvent<HTMLElement>, selector: string) {
  const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  if (!(e.key in keys) && e.key !== 'Home' && e.key !== 'End') return;
  const els = [...e.currentTarget.querySelectorAll<HTMLElement>(`${selector}:not([disabled])`)];
  const at = els.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  const to = e.key === 'Home' ? 0 : e.key === 'End' ? els.length - 1 : (at + keys[e.key] + els.length) % els.length;
  els[to].focus();
  els[to].click();
}

/** The chip balance counts up or down when it changes. */
function useCountUp(target: number, still: boolean) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (still) {
      setShown(target);
      from.current = target;
      return;
    }
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 700);
      const v = Math.round(start + (target - start) * (1 - Math.pow(1 - k, 3)));
      setShown(v);
      from.current = v;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, still]);
  return shown;
}

export function Wardrobe() {
  const goto = useGame((s) => s.goto);
  const reduce = useGame((s) => s.settings.reduceMotion);
  const nav = useWardrobeNav();
  const profile = useProfile();
  const [token, setToken] = useState<TokenKind>(nav.token ?? profile.favourite);
  const [tabId, setTabId] = useState('outfit');
  /** Things tried on but not owned: shown on the stage, never saved. */
  const [trial, setTrial] = useState<Partial<Look>>({});
  const [note, setNote] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  const tab = TABS.find((t) => t.id === tabId)!;
  const saved = profile.looks[token];
  const look: Look = { ...saved, ...trial };
  const groups = useMemo(() => tab.groups(token), [tab, token]);
  const balance = useCountUp(profile.chips, reduce);
  const member = CAST[token];
  const ownsOption = (o: Option) => !o.buy || profile.isOwned(o.buy.kind, o.buy.id);

  const pickCharacter = (t: TokenKind) => {
    setToken(t);
    setTrial({});
    setNote('');
    if (nav.from !== 'setup') profile.setFavourite(t);
  };

  const choose = (o: Option) => {
    sfx.play('click');
    if (ownsOption(o)) {
      profile.wear(token, { [o.field]: o.value });
      setTrial((t) => {
        const { [o.field]: _drop, ...rest } = t;
        return rest;
      });
      setNote(`${o.name}: wearing it.`);
    } else {
      setTrial((t) => ({ ...t, [o.field]: o.value }));
      setNote(`${o.name}: ${o.price > profile.chips ? `you need ${o.price - profile.chips} more chips` : `unlock for ${o.price} chips`}.`);
    }
  };

  const unlock = (o: Option) => {
    if (!o.buy || !profile.buy(o.buy.kind, o.buy.id)) return;
    sfx.play('chaching');
    profile.wear(token, { [o.field]: o.value });
    setTrial((t) => {
      const { [o.field]: _drop, ...rest } = t;
      return rest;
    });
    setNote(`Unlocked ${o.name}. Now wearing it.`);
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>('[role=radio][aria-checked=true]')?.focus());
  };

  const done = () => {
    sfx.play('click');
    if (nav.from === 'online') {
      const p = useProfile.getState();
      useOnline.getState().dress(p.favourite, p.looks[p.favourite]);
    }
    goto(nav.from === 'wardrobe' ? 'title' : nav.from);
  };

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && done();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // The thing being tried on (if it is not owned), for the details bar.
  const current = TABS.flatMap((t) => t.groups(token)).flatMap((g) => g.options).find((o) => trial[o.field] !== undefined && trial[o.field] === o.value) ?? null;

  return (
    <main className="wd" aria-labelledby="wd-title">
      <header className="wd-bar">
        <div className="wd-heading">
          <span className="kicker">Dressing room</span>
          <h2 id="wd-title">Wardrobe</h2>
        </div>
        <div className="wd-chips" role="status" aria-label={`${profile.chips} chips`}>
          <span className="wd-chip-icon" aria-hidden />
          <strong>{balance}</strong>
          <span>chips</span>
        </div>
        <div className="wd-actions">
          <button className="btn" onClick={() => (profile.wear(token, profile.randomLook(token)), setTrial({}), setNote('A surprise look, from what you own.'), sfx.play('click'))}>
            Surprise me
          </button>
          <button className="btn" onClick={() => (profile.resetLook(token), setTrial({}), setNote('Back to how they arrived.'))}>
            Reset
          </button>
          <button className="btn primary" onClick={done}>
            Done
          </button>
        </div>
      </header>

      <section className="wd-stage" aria-label={`${member.name}, preview`}>
        <WardrobeStage token={token} color={PLAYER_COLORS[TOKENS.indexOf(token)]} look={look} focus={tab.focus} />
        <div className="wd-caption">
          <strong>{member.name}</strong>
          <span>{member.title}</span>
        </div>
        <p className="wd-hint">Drag to turn</p>
      </section>

      <section className="wd-side">
        <div className="wd-cast" role="radiogroup" aria-label="Character" onKeyDown={(e) => arrowNav(e, '[role=radio]')}>
          {TOKENS.map((t) => (
            <button key={t} role="radio" aria-checked={token === t} tabIndex={token === t ? 0 : -1} className={`wd-char ${token === t ? 'on' : ''}`} onClick={() => pickCharacter(t)}>
              <Portrait kind={t} />
              <span className="wd-char-name">{CAST[t].name}</span>
              <span className="wd-char-title">{CAST[t].title}</span>
            </button>
          ))}
        </div>

        {/* Only the chosen person's: six sets of these left no height for the things to try on. */}
        <div className="wd-about">
          <p>{PERKS[token].name}: {PERKS[token].text}</p>
          <p>{SKILLS[token].name}: {SKILLS[token].text}</p>
        </div>

        <div className="wd-tabs" role="tablist" aria-label="What to change" onKeyDown={(e) => arrowNav(e, '[role=tab]')}>
          {TABS.map((t) => (
            <button key={t.id} role="tab" id={`wd-tab-${t.id}`} aria-selected={tabId === t.id} aria-controls="wd-panel" tabIndex={tabId === t.id ? 0 : -1} className={tabId === t.id ? 'on' : ''} onClick={() => setTabId(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="wd-list" id="wd-panel" role="tabpanel" aria-labelledby={`wd-tab-${tabId}`} ref={listRef}>
          {groups.map((g) => (
            <div key={g.label} className="wd-group">
              {groups.length > 1 ? <h3>{g.label}</h3> : null}
              <div className="wd-grid" role="radiogroup" aria-label={g.label} onKeyDown={(e) => arrowNav(e, '[role=radio]')}>
                {g.options.map((o, k) => {
                  const on = look[o.field] === o.value;
                  const have = ownsOption(o);
                  const anyOn = g.options.some((x) => look[x.field] === x.value);
                  return (
                    <button key={String(o.value)} role="radio" aria-checked={on} tabIndex={on || (!anyOn && k === 0) ? 0 : -1} className={`wd-item ${on ? 'on' : ''} ${have ? '' : 'locked'}`} data-rarity={o.rarity} onClick={() => choose(o)}>
                      <ItemIcon kind={o.icon.kind} id={o.icon.id} swatch={o.icon.swatch} />
                      <span className="wd-item-name">{o.name}</span>
                      <span className="wd-item-price">{have ? (saved[o.field] === o.value ? 'Wearing' : o.buy ? 'Owned' : 'Free') : `${o.price} chips`}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="wd-detail" aria-live="polite">
          {current && current.buy && !ownsOption(current) ? (
            <>
              <div className="wd-detail-text">
                <strong>{current.name}</strong>
                <span className={`wd-rarity ${current.rarity}`}>{current.rarity}</span>
                <p>{current.blurb}</p>
              </div>
              <button className="btn primary" disabled={profile.chips < current.price} onClick={() => unlock(current)} aria-describedby="wd-why">
                Unlock for {current.price} chips
              </button>
              {profile.chips < current.price ? (
                <span id="wd-why" className="wd-why">
                  You need {current.price - profile.chips} more chips. Play a game to earn some.
                </span>
              ) : null}
            </>
          ) : (
            <p className="wd-note">{note || 'Click anything to try it on. Things with a price can be tried first, then unlocked.'}</p>
          )}
        </div>
      </section>
    </main>
  );
}
