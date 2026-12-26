import { bytesFromBase64, createPdf, fitsWinAnsi, PAGE_HEIGHT, PAGE_WIDTH, textWidth, wrapText } from '../core/pdf.js';
import { REPORT_LOGO } from './report-logo.js';
import { firstName, REPORT_FOOTER, REPORT_TITLE, reportDates, reportSections } from './tutor-report.js';


const LEFT = 54;
const WIDTH = PAGE_WIDTH - 2 * LEFT;
const TOP = 50;
const BOTTOM = PAGE_HEIGHT - 62;
const BODY = 9;
const SMALL = 8.5;
const NOTE = 7.5;
const lead = ( size) => size * 1.28;
const VALUE_X = LEFT + 84;
export const GAME_NAME = "Meadowlark's World: Syllable Quest";
export const REPORT_SITE_ADDRESS = 'mrs-pickle.github.io/syllable-quest';
const LOGO = 43;
let logoImage = (null);
const logo = () => (logoImage ??= { width: REPORT_LOGO.width, height: REPORT_LOGO.height, data: bytesFromBase64(REPORT_LOGO.base64) });

const GUTTER = 18;

export const reportPdfName = (day) => `syllable-quest-report-${new Date(day * 86400000).toISOString().slice(0, 10)}.pdf`;

export const pdfCanShowName = (name) => fitsWinAnsi(firstName(name));

const plain = (text) => String(text).replace(/^✓ /, '');

const TABLE_ROWS = 12;
const LIST_LINES = 5;

function packed(list, half) {
  const items = list.filter((l) => !/\.$/.test(l));
  if (!half || items.length <= LIST_LINES) return list;
  return [items.join('; '), ...list.filter((l) => /\.$/.test(l))];
}

export const LAND_NOTE = 'In the stage tables, a date means that check was passed on two days, the second on that date. "1 of 2 days" means passed on one day so far. "placed" means the Reading check started the student past it.';

export function reportPdf(r, options = {}) {
  const typed = options.name ?? '';
  return layoutPdf(reportSections(r), {
    name: pdfCanShowName(typed) ? firstName(typed) : '',
    dates: reportDates(r),
    created: r.to * 86400000,
    ...(options.site === undefined ? {} : { site: options.site }),
  });
}


export function layoutPdf(sections, { name = '', dates = '', created = 0, site = REPORT_SITE_ADDRESS } = {}) {
  const pdf = createPdf({ title: REPORT_TITLE, created });
  const text = (x, y, t, o = {}) => pdf.text(x, y, t, { size: BODY, ...o });

  const lines = (t, { size = BODY, bold = false, gray = 0, after = 3, keep = false, x = LEFT, width = WIDTH } = {}) => {
    const ls = wrapText(t, width, bold, size);
    return { h: ls.length * lead(size) + after, keep, draw: (y) => ls.forEach((l, i) => text(x, y + size + i * lead(size), l, { size, bold, gray })) };
  };

  const tableChunks = ({ head, rows }, x = LEFT, width = WIDTH) => {
    const first = head.length > 2 ? 34 : 50;
    const widths = head.map((_, i) => ((i === 0 ? first : (100 - first) / (head.length - 1)) / 100) * width);
    const xs = widths.map((_, i) => x + widths.slice(0, i).reduce((a, w) => a + w, 0));
    const PAD = 2.6;
    const size = width < WIDTH ? NOTE : SMALL;
    const rowChunk = (cells, bold) => {
      const wrapped = cells.map((c, i) => wrapText(plain(c), widths[i] - 2 * PAD, bold, size));
      const h = Math.max(...wrapped.map((w) => w.length)) * lead(size) + 2 * PAD - 1;
      return { h, draw: ( y) => {
        if (bold) pdf.rect(x, y, width, h, { fill: 0.88 });
        wrapped.forEach((ls, i) => ls.forEach((l, j) => text(xs[i] + PAD, y + PAD + size - 1 + j * lead(size), l, { size, bold })));
        pdf.line(x, y + h, x + width, y + h, { width: 0.4, gray: 0.55 });
      } };
    };
    const header = rowChunk(head, true);
    return [{ ...header, keep: true },
      ...rows.map((row, i) => ({ ...rowChunk(row, false), repeat: header, ...(rows.length >= 3 && i === rows.length - 2 ? { keep: true } : {}) })),
      { h: 4, draw: () => {} }];
  };

  const ruled = (blank) => ({ h: blank.length * 22 + 4, draw: (y) => blank.forEach((line, i) => {
    const base = y + 16 + i * 22;
    const label = line.replace(/_+/g, '').trim();
    if (label) text(LEFT, base, label, { bold: true });
    const from = label ? LEFT + textWidth(label, true, BODY) + 6 : LEFT;
    pdf.line(from, base + 1.5, LEFT + WIDTH, base + 1.5, { width: 0.6 });
  }) });

  pdf.addPage();
  const headTop = TOP - 22;
  pdf.image(LEFT, headTop, LOGO, LOGO, logo());
  text(LEFT + LOGO + 10, headTop + (site ? 19 : 26), GAME_NAME, { size: 13, bold: true });
  if (site) text(LEFT + LOGO + 10, headTop + 33, site, { gray: 0.3 });
  pdf.line(LEFT, headTop + LOGO + 7, LEFT + WIDTH, headTop + LOGO + 7, { width: 0.5, gray: 0.6 });
  let y = headTop + LOGO + 12;
  text(LEFT, y + 17, REPORT_TITLE, { size: 17, bold: true });
  y += 24;
  if (dates) text(LEFT, y + BODY, dates, { gray: 0.3 });
  y += 15;
  pdf.line(LEFT, y, LEFT + WIDTH, y, { width: 1.2, gray: 0.2 });
  y += 8;
  for (const [label, value] of ([['Name', name], ['Report period', dates]])) {
    text(LEFT, y + BODY, `${label}:`, { bold: true });
    if (value) text(VALUE_X, y + BODY, value);
    else pdf.line(VALUE_X, y + BODY + 1.5, VALUE_X + 170, y + BODY + 1.5, { width: 0.6 });
    y += lead(BODY) + 2;
  }
  y += 4;

  const newPage = () => {
    pdf.addPage();
    text(LEFT, TOP - 14, site ? `${GAME_NAME} · ${site}` : GAME_NAME, { size: NOTE, gray: 0.35 });
    const cont = `${REPORT_TITLE} (continued)`;
    text(LEFT + WIDTH - textWidth(cont, false, NOTE), TOP - 14, cont, { size: NOTE, gray: 0.35 });
    y = TOP;
  };

  const sectionChunks = (section, x = LEFT, width = WIDTH) => {
    const half = width < WIDTH;
    const out = [{ h: 20, keep: true, draw: (top) => {
      text(x, top + 12.5, section.title, { size: half ? 10 : 11, bold: true });
      pdf.line(x, top + 16, x + width, top + 16, { width: 0.5, gray: 0.45 });
    } }];
    if (section.table) {
      const { head, rows } = section.table;
      const cut = half && rows.length > TABLE_ROWS;
      out.push(...tableChunks({ head, rows: cut ? rows.slice(-TABLE_ROWS) : rows }, x, width));
      if (cut) out.push(lines(`The latest ${TABLE_ROWS} are shown.`, { x, width, size: NOTE, gray: 0.25 }));
    }
    for (const line of packed(section.lines ?? [], half)) out.push(lines(plain(line), { x, width, size: half ? SMALL : BODY }));
    if (section.blank) out.push(ruled(section.blank));
    out.push({ h: 4, draw: () => {} });
    return out;
  };

  const pairChunk = (pair) => {
    const half = (WIDTH - GUTTER) / 2;
    const cols = pair.map((s, i) => sectionChunks(s, LEFT + i * (half + GUTTER), half));
    const heights = cols.map((c) => c.reduce((n, k) => n + k.h, 0));
    return { h: Math.max(...heights), draw: (top) => cols.forEach((c) => {
      let at = top;
      for (const k of c) { k.draw(at); at += k.h; }
    }) };
  };

  const flow = [];
  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];
    if (section.half) {
      const pair = sections[i + 1]?.half ? [section, sections[i + 1]] : [section];
      flow.push(pairChunk(pair));
      i += pair.length - 1;
      const isLand = ( s) => s?.table?.head[0] === 'Stage';
      if (pair.some(isLand) && !isLand(sections[i + 1])) flow.push(lines(LAND_NOTE, { size: NOTE, gray: 0.25, after: 8 }));
      continue;
    }
    flow.push(...sectionChunks(section));
  }
  flow.forEach((chunk, i) => {
    let need = chunk.h;
    for (let j = i; flow[j]?.keep && flow[j + 1]; j++) need += flow[j + 1].h;
    if (y + need > BOTTOM && y > TOP) {
      newPage();
      if (chunk.repeat) { chunk.repeat.draw(y); y += chunk.repeat.h; }
    }
    chunk.draw(y);
    y += chunk.h;
  });

  const pages = pdf.pageCount;
  const footer = REPORT_FOOTER.join(' ');
  for (let i = 0; i < pages; i++) {
    pdf.onPage(i);
    pdf.line(LEFT, BOTTOM + 14, LEFT + WIDTH, BOTTOM + 14, { width: 0.5, gray: 0.5 });
    text(LEFT, BOTTOM + 26, footer, { size: NOTE, gray: 0.2 });
    const page = `Page ${i + 1} of ${pages}`;
    text(LEFT + WIDTH - textWidth(page, false, NOTE), BOTTOM + 26, page, { size: NOTE, gray: 0.2 });
  }
  return pdf.bytes();
}
