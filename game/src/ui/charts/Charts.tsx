import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { CAP_MULT } from '../../engine/board';
import { demandQ } from '../../engine/econ';
import type { CardGraph } from '../../engine/cards';
import type { ConceptGraph } from '../../engine/concepts';

// Charts are SVG drawn at their real pixel width, so labels stay a readable size on phones.

function useWidth<T extends HTMLElement>(fallback = 360): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(220, Math.round(el.clientWidth))));
    ro.observe(el);
    setW(Math.max(220, Math.round(el.clientWidth)));
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const C = {
  demand: '#f4ecd8',
  mr: '#9fb2ff',
  mc: '#7ee0b0',
  price: '#ffcf6a',
  cs: 'rgba(76,195,255,0.32)',
  ps: 'rgba(75,227,165,0.32)',
  dwl: 'rgba(255,107,87,0.55)',
  axis: 'rgba(244,236,216,0.45)',
  text: '#e9e0c9',
  supply: '#ffb37a',
  shifted: '#ffcf6a',
};

function Frame({ w, h, children, label }: { w: number; h: number; children: ReactNode; label: string }) {
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="chart">
      {children}
    </svg>
  );
}

const Txt = ({ x, y, children, anchor = 'start', color = C.text, size = 13, weight = 600 }: { x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; color?: string; size?: number; weight?: number }) => (
  <text x={x} y={y} fill={color} fontSize={size} fontWeight={weight} textAnchor={anchor} fontFamily="'Inter Variable', system-ui, sans-serif">
    {children}
  </text>
);

/** The pricing panel: demand, marginal revenue, marginal cost, and the surplus split at price π. */
export function MarketChart({ piMax, pi, piM, height = 260 }: { piMax: number; pi: number; piM: number; height?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const h = height;
  const pad = { l: 44, r: 14, t: 14, b: 34 };
  const qMax = 1.25;
  const pTop = piMax * 1.06;
  const X = (q: number) => pad.l + (q / qMax) * (w - pad.l - pad.r);
  const Y = (p: number) => pad.t + (1 - p / pTop) * (h - pad.t - pad.b);
  const demandP = (q: number) => piMax - (piMax - 1) * q;
  const mrP = (q: number) => piMax - 2 * (piMax - 1) * q;
  const qPi = demandQ(piMax, pi);
  const qEnd = Math.min(qMax, piMax / (piMax - 1));
  const mrEnd = Math.min(qMax, piMax / (2 * (piMax - 1)));
  const qM = 0.5;
  const pts = (arr: [number, number][]) => arr.map(([q, p]) => `${X(q)},${Y(p)}`).join(' ');
  const cs = pts([[0, piMax], [0, pi], [qPi, pi]]);
  const ps = pts([[0, 1], [0, pi], [qPi, pi], [qPi, 1]]);
  const dwl = pts([[qPi, pi], [qPi, 1], [1, 1]]);
  return (
    <div ref={ref} className="chart-wrap">
      <Frame w={w} h={h} label="Demand, marginal revenue and marginal cost with consumer surplus, producer surplus and deadweight loss">
        <line x1={pad.l} y1={Y(0)} x2={w - pad.r} y2={Y(0)} stroke={C.axis} />
        <line x1={pad.l} y1={Y(0)} x2={pad.l} y2={pad.t} stroke={C.axis} />
        <Txt x={pad.l} y={h - 10} size={12} color={C.axis}>
          Quantity sold →
        </Txt>
        <Txt x={12} y={pad.t + 10} size={12} color={C.axis}>
          P
        </Txt>
        <polygon points={cs} fill={C.cs} />
        {pi > 1.001 ? <polygon points={ps} fill={C.ps} /> : null}
        {pi > 1.001 ? <polygon points={dwl} fill={C.dwl} /> : null}
        <line x1={X(0)} y1={Y(piMax)} x2={X(qEnd)} y2={Y(demandP(qEnd))} stroke={C.demand} strokeWidth={2.4} />
        <line x1={X(0)} y1={Y(piMax)} x2={X(mrEnd)} y2={Y(Math.max(0, mrP(mrEnd)))} stroke={C.mr} strokeWidth={2} strokeDasharray="6 5" />
        <line x1={pad.l} y1={Y(1)} x2={w - pad.r} y2={Y(1)} stroke={C.mc} strokeWidth={2} />
        <line x1={pad.l} y1={Y(pi)} x2={X(qPi)} y2={Y(pi)} stroke={C.price} strokeWidth={2} />
        <line x1={X(qPi)} y1={Y(pi)} x2={X(qPi)} y2={Y(0)} stroke={C.price} strokeWidth={1.2} strokeDasharray="3 4" />
        <circle cx={X(qM)} cy={Y(piM)} r={4.5} fill="none" stroke={C.mr} strokeWidth={2} />
        <circle cx={X(1)} cy={Y(1)} r={4} fill={C.mc} />
        <circle cx={X(qPi)} cy={Y(pi)} r={5.5} fill={C.price} />
        <Txt x={X(0.06)} y={Y(piMax) + 2} color={C.demand}>
          Demand
        </Txt>
        <Txt x={X(Math.min(mrEnd, 0.62)) + 6} y={Y(Math.max(0.15, mrP(Math.min(mrEnd, 0.62)))) + 4} color={C.mr}>
          MR
        </Txt>
        <Txt x={w - pad.r - 4} y={Y(1) - 7} anchor="end" color={C.mc}>
          MC = competitive price
        </Txt>
        <Txt x={X(qM) + 8} y={Y(piM) - 8} color={C.mr} size={12}>
          MR = MC
        </Txt>
        <Txt x={pad.l - 6} y={Y(pi) + 4} anchor="end" color={C.price} size={12}>
          {pi.toFixed(2)}
        </Txt>
        <Txt x={pad.l - 6} y={Y(1) + 4} anchor="end" color={C.mc} size={12}>
          1.00
        </Txt>
      </Frame>
    </div>
  );
}

/** Supply-and-demand diagrams for cards and concepts. */
export function ShiftChart({ kind, height = 200 }: { kind: CardGraph | ConceptGraph; height?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const h = height;
  const pad = 28;
  const X = (q: number) => pad + q * (w - pad * 2);
  const Y = (p: number) => h - pad - p * (h - pad * 2);
  const line = (x1: number, y1: number, x2: number, y2: number, color: string, dash?: string, width = 2.2) => (
    <line x1={X(x1)} y1={Y(y1)} x2={X(x2)} y2={Y(y2)} stroke={color} strokeWidth={width} strokeDasharray={dash} />
  );
  const D = line(0.05, 0.95, 0.95, 0.05, C.demand);
  const S = line(0.05, 0.05, 0.95, 0.95, C.supply);
  const dot = (q: number, p: number, color = C.price) => <circle cx={X(q)} cy={Y(p)} r={4.5} fill={color} />;
  const lab = (q: number, p: number, t: string, color = C.text, anchor: 'start' | 'end' | 'middle' = 'start') => (
    <Txt x={X(q)} y={Y(p)} color={color} anchor={anchor} size={12}>
      {t}
    </Txt>
  );
  const arrow = (q1: number, p1: number, q2: number, p2: number) => (
    <line x1={X(q1)} y1={Y(p1)} x2={X(q2)} y2={Y(p2)} stroke={C.shifted} strokeWidth={2} markerEnd="url(#arrow)" />
  );
  let body: ReactNode = null;
  switch (kind) {
    case 'demandRight':
    case 'shiftDemand':
      body = (
        <>
          {S}
          {D}
          {line(0.25, 0.95, 0.95, 0.25, C.shifted, '6 5')}
          {dot(0.5, 0.5)}
          {dot(0.6, 0.6)}
          {arrow(0.42, 0.72, 0.55, 0.72)}
          {lab(0.06, 0.88, 'D', C.demand)}
          {lab(0.95, 0.3, 'D′', C.shifted, 'end')}
          {lab(0.92, 0.85, 'S', C.supply, 'end')}
          {lab(0.62, 0.52, 'Higher price, more sold')}
        </>
      );
      break;
    case 'demandLeft':
      body = (
        <>
          {S}
          {D}
          {line(0.05, 0.75, 0.75, 0.05, C.shifted, '6 5')}
          {dot(0.5, 0.5)}
          {dot(0.4, 0.4)}
          {arrow(0.55, 0.32, 0.42, 0.32)}
          {lab(0.06, 0.88, 'D', C.demand)}
          {lab(0.06, 0.66, 'D′', C.shifted)}
          {lab(0.92, 0.85, 'S', C.supply, 'end')}
          {lab(0.45, 0.3, 'Lower price, less sold')}
        </>
      );
      break;
    case 'supplyLeft':
      body = (
        <>
          {S}
          {D}
          {line(0.05, 0.25, 0.75, 0.95, C.shifted, '6 5')}
          {dot(0.5, 0.5)}
          {dot(0.4, 0.6)}
          {arrow(0.6, 0.6, 0.5, 0.7)}
          {lab(0.92, 0.85, 'S', C.supply, 'end')}
          {lab(0.72, 0.97, 'S′', C.shifted, 'end')}
          {lab(0.06, 0.88, 'D', C.demand)}
          {lab(0.42, 0.68, 'Price up, quantity down', C.text, 'end')}
        </>
      );
      break;
    case 'supplyRight':
    case 'shiftSupply':
    case 'subsidy':
      body = (
        <>
          {S}
          {D}
          {line(0.25, 0.05, 0.95, 0.75, C.shifted, '6 5')}
          {dot(0.5, 0.5)}
          {dot(0.6, 0.4)}
          {arrow(0.5, 0.3, 0.62, 0.2)}
          {lab(0.92, 0.85, 'S', C.supply, 'end')}
          {lab(0.95, 0.66, 'S′', C.shifted, 'end')}
          {lab(0.06, 0.88, 'D', C.demand)}
          {lab(0.64, 0.42, kind === 'subsidy' ? 'Subsidy: cheaper, more sold' : 'Price down, quantity up')}
        </>
      );
      break;
    case 'ceiling':
      body = (
        <>
          {S}
          {D}
          {line(0, 0.32, 1, 0.32, '#ff8a7a', '7 5', 2)}
          {dot(0.32, 0.32, C.supply)}
          {dot(0.68, 0.32, C.demand)}
          <rect x={X(0.32)} y={Y(0.32) - 3} width={X(0.68) - X(0.32)} height={6} fill="rgba(255,107,87,0.6)" />
          {lab(0.5, 0.26, 'Shortage', '#ffb0a6', 'middle')}
          {lab(0.98, 0.36, 'Price ceiling', '#ff8a7a', 'end')}
          {lab(0.92, 0.85, 'S', C.supply, 'end')}
          {lab(0.06, 0.88, 'D', C.demand)}
        </>
      );
      break;
    case 'floor':
      body = (
        <>
          {S}
          {D}
          {line(0, 0.7, 1, 0.7, '#ff8a7a', '7 5', 2)}
          {dot(0.3, 0.7, C.demand)}
          {dot(0.7, 0.7, C.supply)}
          <rect x={X(0.3)} y={Y(0.7) - 3} width={X(0.7) - X(0.3)} height={6} fill="rgba(255,107,87,0.6)" />
          {lab(0.5, 0.76, 'Surplus', '#ffb0a6', 'middle')}
          {lab(0.98, 0.64, 'Price floor', '#ff8a7a', 'end')}
          {lab(0.92, 0.85, 'S', C.supply, 'end')}
          {lab(0.06, 0.88, 'D', C.demand)}
        </>
      );
      break;
    case 'tax':
      body = (
        <>
          {S}
          {D}
          {line(0.05, 0.3, 0.75, 1.0, C.shifted, '6 5')}
          <polygon points={`${X(0.375)},${Y(0.625)} ${X(0.375)},${Y(0.375)} ${X(0.5)},${Y(0.5)}`} fill={C.dwl} />
          {dot(0.375, 0.625)}
          {dot(0.375, 0.375, C.supply)}
          {lab(0.36, 0.66, 'Buyers pay', C.text, 'end')}
          {lab(0.36, 0.3, 'Sellers keep', C.text, 'end')}
          {lab(0.53, 0.52, 'Deadweight loss', '#ffb0a6')}
          {lab(0.72, 0.97, 'S + tax', C.shifted, 'end')}
          {lab(0.92, 0.85, 'S', C.supply, 'end')}
        </>
      );
      break;
    case 'externality':
      body = (
        <>
          {S}
          {D}
          {line(0.05, 0.35, 0.65, 0.95, '#ff8a7a', '6 5')}
          {dot(0.5, 0.5, C.supply)}
          {dot(0.35, 0.65, '#ff8a7a')}
          {arrow(0.5, 0.5, 0.39, 0.61)}
          {lab(0.92, 0.85, 'Private cost', C.supply, 'end')}
          {lab(0.62, 0.97, 'Social cost', '#ff8a7a', 'end')}
          {lab(0.06, 0.88, 'D', C.demand)}
          {lab(0.53, 0.44, 'Market overproduces')}
        </>
      );
      break;
    case 'supplyDemand':
    case 'demand':
      body = (
        <>
          {S}
          {D}
          {dot(0.5, 0.5)}
          {line(0, 0.5, 0.5, 0.5, C.price, '3 4', 1.2)}
          {line(0.5, 0, 0.5, 0.5, C.price, '3 4', 1.2)}
          {lab(0.06, 0.88, 'Demand', C.demand)}
          {lab(0.92, 0.85, 'Supply', C.supply, 'end')}
          {lab(0.53, 0.55, 'Equilibrium')}
        </>
      );
      break;
    case 'ppf':
      body = (
        <>
          <path d={`M ${X(0)} ${Y(0.95)} Q ${X(0.78)} ${Y(0.85)} ${X(0.95)} ${Y(0)}`} stroke={C.demand} strokeWidth={2.4} fill="none" />
          {dot(0.42, 0.75)}
          {dot(0.7, 0.48)}
          {arrow(0.45, 0.72, 0.66, 0.52)}
          {lab(0.05, 0.98, 'More firms', C.axis)}
          {lab(0.95, 0.06, 'More plants', C.axis, 'end')}
          {lab(0.6, 0.66, 'Gain plants, give up firms')}
        </>
      );
      break;
    case 'marginal':
      return <MarginalBars />;
    case 'payoff':
      return <PayoffMatrix />;
    default:
      return null;
  }
  return (
    <div ref={ref} className="chart-wrap">
      <Frame w={w} h={h} label="Supply and demand diagram">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill={C.shifted} />
          </marker>
        </defs>
        <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke={C.axis} />
        <line x1={pad} y1={h - pad} x2={pad} y2={pad / 2} stroke={C.axis} />
        <Txt x={w - pad} y={h - 8} anchor="end" size={12} color={C.axis}>
          Quantity
        </Txt>
        <Txt x={6} y={pad / 2 + 10} size={12} color={C.axis}>
          P
        </Txt>
        {body}
      </Frame>
    </div>
  );
}

/** Marginal rent added by each plant: rises to plant 3, then diminishing returns. */
export function MarginalBars({ base = 1 }: { base?: number }) {
  const deltas = CAP_MULT.slice(1).map((m, k) => (m - CAP_MULT[k]) * base);
  const max = Math.max(...deltas);
  return (
    <div className="bars" role="img" aria-label="Extra rent from each plant">
      {deltas.map((d, k) => (
        <div key={k} className={`bar ${k >= 3 ? 'diminishing' : ''}`}>
          <span className="bar-label">{k === 4 ? 'Flagship' : `Plant ${k + 1}`}</span>
          <span className="bar-track">
            <i style={{ width: `${(d / max) * 100}%` }} />
          </span>
          <span className="bar-value">+{base === 1 ? `${d}×` : `$${Math.round(d)}`}</span>
        </div>
      ))}
      <p className="note">Extra rent per plant peaks at plant 3; after that each plant adds less: diminishing marginal returns.</p>
    </div>
  );
}

/** The cartel game for two firms, payoffs as shares of monopoly profit. */
export function PayoffMatrix({ mine, theirs, profit }: { mine?: 'collude' | 'compete'; theirs?: 'collude' | 'compete'; profit?: number }) {
  const v = (share: number) => (profit ? `$${Math.round(share * profit)}` : `${Math.round(share * 100)}%`);
  const cell = (me: 'collude' | 'compete', them: 'collude' | 'compete', a: number, b: number, note?: string) => (
    <div className={`cell ${mine === me && theirs === them ? 'now' : ''} ${me === 'compete' && them === 'compete' ? 'nash' : ''}`}>
      <strong>{v(a)}</strong>
      <span>rival {v(b)}</span>
      {note ? <em>{note}</em> : null}
    </div>
  );
  return (
    <div className="payoff" role="table" aria-label="Payoff matrix">
      <div />
      <div className="head">Rival colludes</div>
      <div className="head">Rival competes</div>
      <div className="head side">You collude</div>
      {cell('collude', 'collude', 0.5, 0.5, 'Cartel')}
      {cell('collude', 'compete', 0, 0.75, 'Betrayed')}
      <div className="head side">You compete</div>
      {cell('compete', 'collude', 0.75, 0, 'Cheat')}
      {cell('compete', 'compete', 0.15, 0.15, 'Nash equilibrium')}
    </div>
  );
}

/** Net worth of each player after every round. */
export function WorthChart({ series, height = 220 }: { series: { name: string; color: string; values: number[] }[]; height?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const h = height;
  const pad = { l: 52, r: 12, t: 12, b: 28 };
  const n = Math.max(2, ...series.map((s) => s.values.length));
  const max = Math.max(100, ...series.flatMap((s) => s.values));
  const X = (k: number) => pad.l + (k / (n - 1)) * (w - pad.l - pad.r);
  const Y = (v: number) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  return (
    <div ref={ref} className="chart-wrap">
      <Frame w={w} h={h} label="Net worth by round">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={w - pad.r} y1={Y(max * f)} y2={Y(max * f)} stroke="rgba(244,236,216,0.12)" />
            <Txt x={pad.l - 6} y={Y(max * f) + 4} anchor="end" size={12} color={C.axis}>
              {`$${Math.round((max * f) / 100) / 10}k`}
            </Txt>
          </g>
        ))}
        {series.map((s) => (
          <polyline key={s.name} fill="none" stroke={s.color} strokeWidth={2.4} points={s.values.map((v, k) => `${X(k)},${Y(v)}`).join(' ')} />
        ))}
        <Txt x={w - pad.r} y={h - 8} anchor="end" size={12} color={C.axis}>
          Round →
        </Txt>
      </Frame>
    </div>
  );
}
