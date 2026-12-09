const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {
  Document, Packer, Paragraph, TextRun, AlignmentType, BorderStyle, LevelFormat,
  Header, Footer, PageNumber, PageBreak, Table, TableRow, TableCell, WidthType, ShadingType,
} = require('docx');

const ROOT = 'C:\\Users\\icg50\\monopoly-market-power';
const src = fs.readFileSync(path.join(ROOT, 'SPEAKER-SCRIPT.txt'), 'utf8').replace(/\r\n/g, '\n');
const lines = src.split('\n');

const RED = 'B3232B';
const INK = '241C15';
const MUTED = '6B6257';
const PAPER = 'F7F0E1';
const SAND = 'D8CBB4';

// --- read the beats straight from the deck so titles never drift -------------
const storyCode = fs.readFileSync(path.join(ROOT, 'js', 'story.js'), 'utf8');
const fakeWindow = {};
vm.runInNewContext(storyCode, { window: fakeWindow });
const BEATS = fakeWindow.STORY.BEATS;

// --- the short "what to explain" and "real-life examples" lists --------------
// Plain words, no numbers. They match SOURCE-NOTES.md and the slide cards.
const KEY = {
  1: {
    explain: [
      'A monopoly is one seller, with no close substitute, protected by barriers that keep rivals out.',
      'To judge a market, ask how far buyers must travel, in money, effort or hassle, to find a fair substitute.',
      'A competitive firm is a price taker with flat demand. A monopolist is a price maker, but demand still slopes downward.',
      'Fewer sellers is not enough: a firm with close substitutes has no monopoly power.',
    ],
    examples: [
      'Tap water from one utility; a new medicine that stays dear until generic copies appear.',
      'Google is far ahead of Microsoft Bing in global internet search.',
      'The UAE mobile market is a duopoly: e& (formerly Etisalat) and du.',
      'An artisan sourdough bakery: no monopoly, because shoppers can use the supermarket.',
    ],
  },
  2: {
    explain: [
      'Barriers stop new firms entering. Without them, high profit would pull in rivals and prices would fall.',
      'Three barriers: a key resource owned by one firm, government rules such as patents, and natural monopoly.',
      'A patent is a deal with society: higher prices for a limited time, in return for new inventions.',
      'Natural monopoly: big fixed costs and small extra costs mean one firm serves everyone most cheaply.',
    ],
    examples: [
      'A patented medicine against cheap generic copies.',
      'A scarce mineral deposit owned by one firm (rare, because raw materials are traded worldwide).',
      'A municipal water utility: two firms would lay duplicate pipes and society would pay twice.',
    ],
  },
  3: {
    explain: [
      'Marginal revenue (MR) is the extra revenue from selling one more unit.',
      'A monopolist must cut the price on every unit to sell one more, so its MR is always below the price.',
      'The output effect lifts revenue. The price effect lowers it. The price effect drags MR below price.',
      'Total revenue rises, peaks, then falls. Past the peak, MR is negative.',
    ],
    examples: [
      'A drug company with a patented medicine: each extra dose adds revenue but lowers the price on every dose already sold.',
      'One rent for every tenant on the street: a lower rent for one more tenant means a lower rent for all.',
    ],
  },
  4: {
    explain: [
      'Every firm maximises profit where marginal revenue equals marginal cost (MC).',
      'A monopolist needs two steps: find the quantity where MR equals MC, then go up to the demand curve to read the price.',
      'Common mistake: reading the price off the MR curve.',
      'Result: price above marginal cost (a markup) and supernormal profit that barriers let last.',
    ],
    examples: [
      'The patented medicine: the firm picks the quantity where MR equals MC, charges the higher demand-curve price, and earns a clear markup on each dose.',
    ],
  },
  5: {
    explain: [
      'Consumer surplus is what buyers gain above what they pay. Producer surplus is what sellers gain above their variable costs.',
      'A social planner would produce where price equals marginal cost. That is allocative efficiency.',
      'Deadweight loss: trades that would help both sides but never happen. Profit moved to the firm is a transfer. Deadweight loss goes to nobody.',
      'Platforms and algorithms can build pricing power. High profit alone does not prove an illegal monopoly.',
    ],
    examples: [
      'Buyers who value the patented medicine above its cost, but are priced out.',
      'Netflix and Spotify raised prices and subscribers still grew: demand was fairly inelastic, and both price above marginal cost.',
    ],
  },
  6: {
    explain: [
      'Price discrimination: the same product at different prices, for reasons that are not cost. It needs market power, a way to sort buyers, and no resale.',
      'It can lift output and cut deadweight loss, but the seller keeps more of the surplus.',
      'Four policy tools: competition law, price regulation, public ownership, or doing nothing.',
      'Closing: pure monopolies are rare. Most markets are oligopolies, the next topic.',
    ],
    examples: [
      'Spotify charges verified students less for the identical service.',
      'A US court ordered Google to share parts of its search index and stop exclusive deals.',
      'EU fines on Google, Apple and Meta; India\'s settlement with Google over Android TV.',
      'Australia\'s Default Market Offer: a safety-net price cap on retail electricity.',
      'Postal and rail networks under public ownership.',
    ],
  },
};

// --- parse the text script ---------------------------------------------------
const sections = [];
const preamble = [];
let i = 0;
while (i < lines.length && !lines[i].startsWith('=====')) {
  if (lines[i].trim()) preamble.push(lines[i].trim());
  i++;
}
while (i < lines.length) {
  if (!lines[i].startsWith('=====')) { i++; continue; }
  i++;
  const heading = (lines[i++] || '').trim();
  const topic = (lines[i++] || '').trim();
  if (lines[i] && lines[i].startsWith('=====')) i++;
  const body = [];
  while (i < lines.length && !lines[i].startsWith('=====')) { body.push(lines[i]); i++; }
  while (body.length && !body[0].trim()) body.shift();
  while (body.length && !body[body.length - 1].trim()) body.pop();
  const m = /SPEAKER\s+(\d)/.exec(heading);
  sections.push({ heading, topic, body, n: m ? Number(m[1]) : sections.length + 1 });
}

const title = preamble[0] || 'MONOPOLY — SPEAKER SCRIPT';
const subtitle = preamble[1] || '';
const intro = preamble[2] || '';
const note = preamble[3] || '';

// --- builders ----------------------------------------------------------------
const run = (text, o = {}) => new TextRun({ text, font: 'Calibri', size: 22, color: INK, ...o });

const scriptPara = (lines) => new Paragraph({
  alignment: AlignmentType.LEFT,
  spacing: { after: 80, line: 266, lineRule: 'auto' },
  children: lines.map((text, index) => {
    const cue = /^\[NEXT SLIDE: s\d{2}\]$/.test(text);
    return run(text, {
      size: 22,
      ...(index ? { break: 1 } : {}),
      ...(cue ? { bold: true, color: RED } : {}),
    });
  }),
});

const rule = (color = RED, size = 10, after = 140) => new Paragraph({
  spacing: { before: 40, after },
  border: { bottom: { style: BorderStyle.SINGLE, size, color, space: 1 } },
  children: [new TextRun({ text: '', size: 2 })],
});

const label = (text, extra = {}) => new Paragraph({
  keepNext: true,
  spacing: { before: 120, after: 60 },
  children: [run(text.toUpperCase(), { bold: true, size: 19, color: RED, characterSpacing: 24 })],
  ...extra,
});

const bullet = (text, ref = 'bullets') => new Paragraph({
  numbering: { reference: ref, level: 0 },
  spacing: { after: 36, line: 256, lineRule: 'auto' },
  children: [run(text, { size: 21 })],
});

const slideBullet = (id, t) => new Paragraph({
  numbering: { reference: 'bullets', level: 0 },
  spacing: { after: 40, line: 264, lineRule: 'auto' },
  children: [run(id + '  ', { bold: true, color: RED, size: 21 }), run(t, { size: 21 })],
});

const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const CONTENT_W = 11906 - 1247 * 2; // 9412

function explainBox(items) {
  return new Table({
    width: { size: CONTENT_W, type: WidthType.DXA },
    columnWidths: [CONTENT_W],
    rows: [new TableRow({
      cantSplit: true,
      children: [new TableCell({
        width: { size: CONTENT_W, type: WidthType.DXA },
        shading: { fill: PAPER, type: ShadingType.CLEAR, color: 'auto' },
        margins: { top: 100, bottom: 100, left: 200, right: 200 },
        borders: {
          top: noBorder, bottom: noBorder, right: noBorder,
          left: { style: BorderStyle.SINGLE, size: 24, color: RED },
        },
        children: [
          new Paragraph({
            keepNext: true,
            spacing: { after: 60 },
            children: [run('WHAT TO EXPLAIN', { bold: true, size: 19, color: RED, characterSpacing: 24 })],
          }),
          ...items.map((t) => bullet(t)),
        ],
      })],
    })],
  });
}

// --- assemble ----------------------------------------------------------------
const children = [];

children.push(new Paragraph({
  spacing: { before: 120, after: 20 },
  children: [new TextRun({ text: 'MONOPOLY', font: 'Georgia', bold: true, size: 72, color: RED, characterSpacing: 30 })],
}));
children.push(new Paragraph({
  spacing: { after: 80 },
  children: [new TextRun({ text: subtitle, font: 'Georgia', italics: true, size: 28, color: MUTED })],
}));
children.push(rule(RED, 10, 100));
children.push(new Paragraph({ spacing: { after: 60 }, children: [run(intro, { size: 22 })] }));
children.push(new Paragraph({ spacing: { after: 120 }, children: [run(note, { italics: true, size: 20, color: MUTED })] }));

// running-order table on the cover page
{
  const COLS = [2700, 4312, 2400];
  const cell = (w, kids, head) => new TableCell({
    width: { size: w, type: WidthType.DXA },
    shading: head ? { fill: PAPER, type: ShadingType.CLEAR, color: 'auto' } : undefined,
    margins: { top: 90, bottom: 90, left: 120, right: 120 },
    borders: { top: noBorder, left: noBorder, right: noBorder, bottom: { style: BorderStyle.SINGLE, size: 4, color: SAND } },
    children: kids,
  });
  const t = (text, o) => new Paragraph({ children: [run(text, o)] });
  const rows = [new TableRow({ tableHeader: true, children: [
    cell(COLS[0], [t('SPEAKER', { bold: true, size: 18, color: RED, characterSpacing: 20 })], true),
    cell(COLS[1], [t('TOPIC', { bold: true, size: 18, color: RED, characterSpacing: 20 })], true),
    cell(COLS[2], [t('SLIDES', { bold: true, size: 18, color: RED, characterSpacing: 20 })], true),
  ] })];
  sections.forEach((s) => {
    const mine = BEATS.filter((b) => b.speaker === 'Speaker ' + s.n);
    const name = /\\[name\\]/.test(s.heading) ? '____________' : s.heading.split('—')[1].trim();
    rows.push(new TableRow({ cantSplit: true, children: [
      cell(COLS[0], [t('Speaker ' + s.n, { bold: true }), t(name, { size: 19, color: MUTED })]),
      cell(COLS[1], [t(s.topic.replace(/^Topic:\s*/, '').replace(/\s*\(about two minutes\)/, ''))]),
      cell(COLS[2], [t(mine[0].id + ' – ' + mine[mine.length - 1].id, { color: RED, bold: true })]),
    ] }));
  });
  children.push(label('Running order'));
  children.push(new Table({ width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: COLS, rows }));
}

sections.forEach((s, idx) => {
  children.push(new Paragraph({ children: [new PageBreak()] }));
  const k = KEY[s.n] || { explain: [], examples: [] };
  const mine = BEATS.filter((b) => b.speaker === 'Speaker ' + s.n);

  children.push(new Paragraph({
    spacing: { before: 0, after: 20 },
    keepNext: true,
    children: [new TextRun({ text: s.heading.replace(/ — \[name\]/, ' — ____________________'), font: 'Georgia', bold: true, size: 32, color: RED })],
  }));
  children.push(new Paragraph({
    spacing: { after: 20 },
    keepNext: true,
    children: [run(s.topic, { italics: true, size: 21, color: MUTED })],
  }));
  children.push(rule(SAND, 6, 100));

  children.push(explainBox(k.explain));

  children.push(label('Real-life examples'));
  k.examples.forEach((t) => children.push(bullet(t)));

  children.push(label('Script'));
  let para = [];
  const flush = () => { if (para.length) { children.push(scriptPara(para)); para = []; } };
  s.body.forEach((ln) => { if (!ln.trim()) flush(); else para.push(ln.trim()); });
  flush();

  if (mine.length) {
    const first = mine[0].id, last = mine[mine.length - 1].id;
    children.push(rule(SAND, 6, 60));
    children.push(new Paragraph({
      keepNext: true,
      spacing: { before: 60, after: 60 },
      children: [
        run('Slides you cover: ', { bold: true, size: 22 }),
        run(first + ' – ' + last, { bold: true, size: 22, color: RED }),
      ],
    }));
    mine.forEach((b) => children.push(slideBullet(b.id, b.title)));
  }
});

const doc = new Document({
  creator: 'Monopoly presentation',
  title: 'Monopoly — Speaker Script',
  description: 'Six-speaker script for the Monopoly market power presentation',
  styles: {
    default: { document: { run: { font: 'Calibri', size: 22, color: INK } } },
  },
  numbering: {
    config: [{
      reference: 'bullets',
      levels: [{
        level: 0,
        format: LevelFormat.BULLET,
        text: '\u2022',
        alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 360, hanging: 240 } }, run: { color: RED } },
      }],
    }],
  },
  sections: [{
    properties: {
      page: {
        size: { width: 11906, height: 16838 }, // A4
        margin: { top: 900, right: 1247, bottom: 800, left: 1247 },
      },
    },
    headers: {
      default: new Header({
        children: [new Paragraph({
          alignment: AlignmentType.RIGHT,
          border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: SAND, space: 4 } },
          children: [new TextRun({ text: 'Monopoly — Speaker Script', font: 'Calibri', size: 18, color: MUTED })],
        })],
      }),
    },
    footers: {
      default: new Footer({
        children: [new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({ text: 'Page ', font: 'Calibri', size: 18, color: MUTED }),
            new TextRun({ children: [PageNumber.CURRENT], font: 'Calibri', size: 18, color: MUTED }),
          ],
        })],
      }),
    },
    children,
  }],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(path.join(ROOT, 'SPEAKER-SCRIPT.docx'), buf);
  console.log('wrote SPEAKER-SCRIPT.docx', buf.length, 'bytes;', sections.length, 'sections');
});
