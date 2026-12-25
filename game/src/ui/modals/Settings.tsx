import { useState } from 'react';
import { useGame, type Quality } from '../../store/gameStore';
import { IconClose } from '../icons';
import { InstallLine } from './InstallLine';

const QUALITIES: { id: Quality; label: string; note: string }[] = [
  { id: 'insane', label: 'Insane', note: 'Full-resolution light shafts, 8x MSAA, every effect' },
  { id: 'ultra', label: 'Ultra', note: 'Full-resolution AO, 4K shadows' },
  { id: 'high', label: 'High', note: 'Bloom, AO, reflections' },
  { id: 'medium', label: 'Medium', note: 'Bloom, no AO' },
  { id: 'low', label: 'Low', note: 'No post effects' },
];

export function SettingsPanel() {
  const settings = useGame((s) => s.settings);
  const update = useGame((s) => s.updateSettings);
  const openPanel = useGame((s) => s.openPanel);
  const quit = useGame((s) => s.quit);
  const inGame = useGame((s) => !!s.game);
  const [confirm, setConfirm] = useState(false);
  return (
    <aside className="side-panel settings" aria-label="Settings">
      <header>
        <h3>Settings</h3>
        <button className="icon-btn" onClick={() => openPanel(null)} aria-label="Close">
          <IconClose />
        </button>
      </header>
      <label className="toggle">
        <input type="checkbox" checked={settings.flatBoard} onChange={e => update({ flatBoard: e.target.checked })}/>
        <span>Use a 2D board map to save graphics power</span>
      </label>
      <fieldset className="segmented stack" aria-label="Graphics quality">
        <legend>Graphics</legend>
        {QUALITIES.map((q) => (
          <label key={q.id} className={settings.quality === q.id ? 'on' : ''}>
            <input type="radio" name="quality" id={`quality-${q.id}`} checked={settings.quality === q.id} onChange={() => update({ quality: q.id, autoQuality: false })} />
            <strong>{q.label}</strong>
            <span>{q.note}</span>
          </label>
        ))}
      </fieldset>
      <label className="toggle">
        <input id="set-auto" type="checkbox" checked={settings.autoQuality} onChange={(e) => update({ autoQuality: e.target.checked })} />
        <span>Lower the quality automatically if frames drop</span>
      </label>
      <fieldset className="segmented" aria-label="Speed">
        <legend>Animation speed</legend>
        {[1, 2, 4].map((v) => (
          <label key={v} className={settings.speed === v ? 'on' : ''}>
            <input type="radio" name="speed" id={`speed-${v}`} checked={settings.speed === v} onChange={() => update({ speed: v })} />
            <strong>{v}×</strong>
          </label>
        ))}
      </fieldset>
      <label className="toggle">
        <input id="set-sound" type="checkbox" checked={settings.sound} onChange={(e) => update({ sound: e.target.checked })} />
        <span>Sound effects</span>
      </label>
      <label className="toggle">
        <input id="set-music" type="checkbox" checked={settings.music} onChange={(e) => update({ music: e.target.checked })} />
        <span>Lounge music</span>
      </label>
      <label className="toggle">
        <input id="set-ambience" type="checkbox" checked={settings.ambience} onChange={(e) => update({ ambience: e.target.checked })} />
        <span>Bar ambience</span>
      </label>
      <div className="volumes">
        {(
          [
            ['master', 'Master volume'],
            ['effects', 'Effects'],
            ['music', 'Music'],
            ['ambience', 'Ambience'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="field slider-field">
            <span>
              {label} {Math.round(settings.volumes[key] * 100)}%
            </span>
            <input
              id={`vol-${key}`}
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volumes[key]}
              onChange={(e) => update({ volumes: { ...settings.volumes, [key]: Number(e.target.value) } })}
            />
          </label>
        ))}
      </div>
      <label className="toggle">
        <input id="set-tips" type="checkbox" checked={settings.tips} onChange={(e) => update({ tips: e.target.checked })} />
        <span>Teaching tips</span>
      </label>
      <label className="toggle">
        <input id="set-coach" type="checkbox" checked={settings.coach} onChange={(e) => update({ coach: e.target.checked })} />
        <span>First-game tips from the dealer</span>
      </label>
      <label className="toggle">
        <input id="set-mouselook" type="checkbox" checked={settings.mouseLook} onChange={(e) => update({ mouseLook: e.target.checked })} />
        <span>Mouse look (your head follows the mouse)</span>
      </label>
      <label className="toggle">
        <input id="set-pranks" type="checkbox" checked={settings.pranks !== false} onChange={(e) => update({ pranks: e.target.checked })} />
        <span>Table pranks (throwing things at each other)</span>
      </label>
      <label className="toggle">
        <input id="set-motion" type="checkbox" checked={settings.reduceMotion} onChange={(e) => update({ reduceMotion: e.target.checked })} />
        <span>Reduce motion</span>
      </label>
      <InstallLine />
      {inGame ? (
        confirm ? (
          <button className="btn danger" onClick={quit}>
            Leave the game (it stays saved)
          </button>
        ) : (
          <button className="btn ghost" onClick={() => setConfirm(true)}>
            Quit to title
          </button>
        )
      ) : null}
    </aside>
  );
}
