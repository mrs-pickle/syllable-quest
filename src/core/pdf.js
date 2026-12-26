export const PAGE_WIDTH = 612;
export const PAGE_HEIGHT = 792;

const HELVETICA = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
  278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500,
  334, 260, 334, 584];
const HELVETICA_BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975,
  722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
  333, 278, 333, 584, 556, 333,
  556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500,
  389, 280, 389, 584];
const HIGH = new Map([[0x85, [1000, 1000]], [0x91, [222, 278]], [0x92, [222, 278]], [0x93, [333, 500]], [0x94, [333, 500]],
  [0x95, [350, 350]], [0x96, [556, 556]], [0x97, [1000, 1000]], [0xa0, [278, 278]], [0xb7, [278, 278]], [0xd7, [584, 584]]]);

const WIN_EXTRA = new Map(Object.entries({ '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89,
  'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98,
  '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f }));
const STAND_IN = new Map(Object.entries({ '→': '->', '←': '<-', '≥': '>=', '≤': '<=', '−': '-', '‑': '-', '‐': '-', ' ': ' ',
  ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', '​': '', '️': '', '✓': 'v', '↶': '', '⌫': '' }));

export function winAnsi(text) {
  const out = [];
  for (const ch of String(text).normalize('NFC')) {
    const stand = STAND_IN.get(ch);
    if (stand !== undefined) { for (const c of stand) out.push(c.charCodeAt(0)); continue; }
    const code = (ch.codePointAt(0));
    if (code === 9 || code === 10 || code === 13) out.push(32);
    else if (code >= 32 && code <= 126) out.push(code);
    else if (code >= 0xa0 && code <= 0xff) out.push(code);
    else out.push(WIN_EXTRA.get(ch) ?? 63);
  }
  return out;
}

export const fitsWinAnsi = (text) => [...String(text).normalize('NFC')].every((ch) => ch === '?' || !winAnsi(ch).includes(63));

function codeWidth(code, bold) {
  if (code >= 32 && code <= 126) return (bold ? HELVETICA_BOLD : HELVETICA)[code - 32];
  const high = HIGH.get(code);
  if (high) return high[bold ? 1 : 0];
  return 556;
}

export function textWidth(text, bold, size) {
  const units = winAnsi(text).reduce((n, c) => n + codeWidth(c, bold), 0);
  return Math.round(units * size) / 1000;
}

export function wrapText(text, width, bold, size) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ').filter((w, i, all) => w !== '' || all.length === 1)) {
      const tried = line === '' ? word : `${line} ${word}`;
      if (textWidth(tried, bold, size) <= width) { line = tried; continue; }
      if (line !== '') lines.push(line);
      line = word;
      while (textWidth(line, bold, size) > width && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && textWidth(line.slice(0, cut), bold, size) > width) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    lines.push(line);
  }
  return lines;
}

const num = (n) => String(Math.round(n * 100) / 100);

function literal(text) {
  let out = '(';
  for (const c of winAnsi(text)) {
    if (c === 40 || c === 41 || c === 92) out += `\\${String.fromCharCode(c)}`;
    else if (c >= 32 && c <= 126) out += String.fromCharCode(c);
    else out += `\\${c.toString(8).padStart(3, '0')}`;
  }
  return `${out})`;
}

const pdfDate = (ms) => `D:${new Date(ms).toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z`;


export function bytesFromBase64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}


export function createPdf({ title = '', created = 0, producer = 'Syllable Quest' }) {
  const pages = [];
  const pageImages = [];
  const images = [];
  let current = -1;
  const page = () => {
    if (current < 0) throw new Error('addPage first');
    return pages[current];
  };
  const flip = ( y) => PAGE_HEIGHT - y;
  return {
    addPage() { pages.push([]); pageImages.push(new Set()); current = pages.length - 1; },
    onPage(index) {
      if (!Number.isInteger(index) || index < 0 || index >= pages.length) throw new Error(`no page ${index}`);
      current = index;
    },
    text(x, y, text, { size = 10, bold = false, gray = 0 } = {}) {
      page().push(`BT /${bold ? 'F2' : 'F1'} ${num(size)} Tf ${num(gray)} g ${num(x)} ${num(flip(y))} Td ${literal(text)} Tj ET`);
    },
    line(x1, y1, x2, y2, { width = 0.5, gray = 0 } = {}) {
      page().push(`${num(width)} w ${num(gray)} G ${num(x1)} ${num(flip(y1))} m ${num(x2)} ${num(flip(y2))} l S`);
    },
    rect(x, y, w, h, { fill, stroke, width = 0.5 } = {}) {
      const box = `${num(x)} ${num(flip(y + h))} ${num(w)} ${num(h)} re`;
      if (fill !== undefined && stroke !== undefined) page().push(`${num(fill)} g ${num(stroke)} G ${num(width)} w ${box} B`);
      else if (fill !== undefined) page().push(`${num(fill)} g ${box} f`);
      else page().push(`${num(stroke ?? 0)} G ${num(width)} w ${box} S`);
    },
    image(x, y, w, h, img) {
      if (!img || !(img.data instanceof Uint8Array) || !(img.width > 0) || !(img.height > 0)) throw new Error('an image needs width, height and data');
      const commands = page();
      let n = images.indexOf(img);
      if (n < 0) { images.push(img); n = images.length - 1; }
      pageImages[current].add(n);
      commands.push(`q ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(flip(y + h))} cm /Im${n + 1} Do Q`);
    },
    get pageCount() { return pages.length; },
    bytes() {
      if (pages.length === 0) throw new Error('a PDF needs a page');
      const objects = [];
      const fontObj = 3;
      const firstPage = 6;
      const kids = pages.map((_, i) => `${firstPage + i * 2} 0 R`).join(' ');
      const imageObj = ( n) => firstPage + pages.length * 2 + n;
      objects.push('<< /Type /Catalog /Pages 2 0 R >>');
      objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
      objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
      objects.push(`<< /Title ${literal(title)} /Producer ${literal(producer)} /CreationDate (${pdfDate(created)}) >>`);
      for (const [i, commands] of pages.entries()) {
        const stream = commands.join('\n');
        const used = [...pageImages[i]].sort((a, b) => a - b);
        const xobjects = used.length ? ` /XObject << ${used.map((n) => `/Im${n + 1} ${imageObj(n)} 0 R`).join(' ')} >>` : '';
        objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontObj} 0 R /F2 ${fontObj + 1} 0 R >>${xobjects} >> /Contents ${firstPage + i * 2 + 1} 0 R >>`);
        objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      }
      for (const img of images) {
        let data = '';
        for (let i = 0; i < img.data.length; i += 0x8000) data += String.fromCharCode(...img.data.subarray(i, i + 0x8000));
        objects.push(`<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${img.data.length} >>\nstream\n${data}\nendstream`);
      }
      let out = '%PDF-1.4\n%âãÏÓ\n';
      const offsets = [];
      objects.forEach((body, i) => {
        offsets.push(out.length);
        out += `${i + 1} 0 obj\n${body}\nendobj\n`;
      });
      const xref = out.length;
      out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
      for (const at of offsets) out += `${String(at).padStart(10, '0')} 00000 n \n`;
      out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      const bytes = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
      return bytes;
    },
  };
}

export function pdfBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
