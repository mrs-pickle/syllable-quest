import { h } from '../../core/dom.js';
import { fileMessage } from '../../core/file-out.js';
import { flavourOf } from '../../core/flavour.js';
import { createLock } from '../../core/lock.js';
import { isNative, nativePlugins } from '../../core/platform.js';
import { pdfBase64 } from '../../core/pdf.js';
import { pdfCanShowName, reportPdf, reportPdfName } from '../../engine/report-pdf.js';
import { REPORT_FOOTER, REPORT_TITLE, firstName, reportCsv, reportDates, reportSections, shortSummary, tutorReport } from '../../engine/tutor-report.js';
import { weeklyCsv, weeklySummary } from '../../engine/weekly.js';
import { closeAdultGate, usesSumGate } from '../../ui/adult-gate.js';
import { askGrownUp, cornerFrame } from './gate.js';
import { scriptPart } from './plan.js';
import { canPrint, printOnly } from './print.js';
import { wordBookPages } from './printables.js';
import { csvFileName, downloadCsv, trickySections } from './tricky.js';


export { REPORT_TITLE };

const isoDate = (day) => new Date(day * 86400000).toISOString().slice(0, 10);

export const reportFileName = (day) => `syllable-quest-report-${isoDate(day)}.csv`;

function sectionView(s) {
  return h('section', { class: 'gu-report-section' },
    h('h3', { class: 'gu-subtitle' }, s.title),
    s.table ? h('table', { class: 'gu-table gu-report-table' },
      h('thead', {}, h('tr', {}, s.table.head.map((c) => h('th', {}, c)))),
      h('tbody', {}, s.table.rows.map((row) => h('tr', {}, row.map((c, i) => (i === 0 ? h('th', {}, c) : h('td', {}, c))))))) : null,
    (s.lines ?? []).map((line) => h('p', {}, line)),
    (s.blank ?? []).map((line) => h('p', { class: 'gu-report-blank' }, line)));
}

export function reportPage(report, name = '') {
  const who = firstName(name);
  return h('section', { class: 'gu-printable gu-report', 'data-printable': 'report' },
    h('header', { class: 'gu-report-head' },
      h('h2', { class: 'gu-report-title' }, REPORT_TITLE),
      h('p', { class: 'gu-report-dates' }, reportDates(report))),
    h('p', { class: 'gu-report-student' }, `Student: ${who || '______________________'}`),
    h('div', { class: 'gu-report-columns' }, reportSections(report).map(sectionView)),
    h('footer', { class: 'gu-report-foot' }, REPORT_FOOTER.map((line) => h('p', {}, line))));
}


export async function savePdf(el, urls, name, bytes, global = globalThis) {
  if (isNative(global)) {
    const plugins = nativePlugins(global);
    try {
      if (!plugins?.Filesystem?.writeFile || !plugins?.Share?.share) throw new Error('Filesystem or Share is missing');
      const { uri } = await plugins.Filesystem.writeFile({ path: name, data: pdfBase64(bytes), directory: 'CACHE' });
      await plugins.Share.share({ title: name, files: [uri] });
      return 'shared';
    } catch (err) {
      if (/cancel/i.test(String( (err)?.message ?? err))) return 'cancelled';
      console.error('The PDF could not be shared', err);
      return 'unshared';
    }
  }
  const url = URL.createObjectURL(new Blob([ (bytes)], { type: 'application/pdf' }));
  urls.push(url);
  const link = h('a', { href: url, download: name, hidden: true });
  el.append(link);
  link.click();
  link.remove();
  return 'saved';
}

export function mount(el, ctx, params = {}, deps = {}) {
  const body = cornerFrame(el, ctx, params, 'report');
  if (!body) return () => {};
  const global = deps.global ?? globalThis;
  const browserPrint = deps.print ?? (() => global.print?.());
  const flavour = ctx.flavour ?? flavourOf();
  const printing = canPrint(ctx);
  const report = tutorReport({ profile: ctx.profile, settings: ctx.settings, day: ctx.day });
  const lock = createLock();
  const urls = [];
  const message = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });

  const nameInput = (h('input', { class: 'gu-input', id: 'gu-report-name', maxlength: '24', autocomplete: 'off', spellcheck: 'false',
    onInput: () => {
      note.value = shortSummary(report, typed());
      const line = page.querySelector('.gu-report-student');
      if (line) line.textContent = `Student: ${firstName(typed()) || '______________________'}`;
    } }));
  const typed = () => String(nameInput.value ?? '');
  const page = reportPage(report);
  const preview = h('details', { class: 'gu-fold', 'data-report': 'preview' }, h('summary', {}, 'Preview the report'), page);

  const makePdf = () => lock.run(async () => {
    message.textContent = '';
    if (usesSumGate(flavour) && !(await askGrownUp(ctx))) { message.textContent = 'Nothing was shared.'; return; }
    let bytes;
    try {
      bytes = reportPdf(report, { name: typed() });
    } catch (err) {
      console.error('The PDF could not be made', err);
      message.textContent = "The PDF couldn't be made here.";
      return;
    }
    const file = reportPdfName(ctx.day);
    const how = await savePdf(el, urls, file, bytes, global);
    message.textContent = how === 'saved' ? `PDF made: ${file}. Your browser puts it in your Downloads.`
      : how === 'shared' ? `The PDF (${file}) went to the place you picked.`
        : how === 'cancelled' ? 'Nothing was shared.'
          : "The PDF couldn't be shared here. Try again, or share the quick note below instead.";
    if ((how === 'saved' || how === 'shared') && typed().trim() && !pdfCanShowName(typed())) {
      message.textContent += " The PDF's letters can't show that name, so its Name line is left blank to write in.";
    }
  });
  const printReport = () => {
    message.textContent = '';
    try {
      printOnly(page, 'report', browserPrint);
    } catch (err) {
      console.error('The tutor report could not be printed', err);
      message.textContent = "The print window couldn't open. Use the browser's own print command.";
    }
  };
  const csv = () => {
    const name = reportFileName(ctx.day);
    downloadCsv(el, urls, reportCsv(report), name).then((how) => { message.textContent = fileMessage('CSV file', name, how); })
      .catch((err) => console.error('The CSV file could not be made', err));
  };

  const note = (h('textarea', { class: 'gu-input gu-report-note', readonly: true, rows: '7', 'aria-label': 'Quick note for the tutor' }));
  note.value = shortSummary(report);
  const noteMessage = h('p', { class: 'gu-message gu-note-message', role: 'status', 'aria-live': 'polite' });
  const nav = (global.navigator);
  const appShare = isNative(global) ? nativePlugins(global)?.Share : null;
  const canShare = typeof appShare?.share === 'function' || typeof nav?.share === 'function';
  let shareWorks = true;
  const copyNote = async () => {
    try {
      if (typeof nav?.clipboard?.writeText !== 'function') throw new Error('no clipboard');
      await nav.clipboard.writeText(shortSummary(report, typed()));
      noteMessage.textContent = 'Copied. Paste it into a message.';
      return true;
    } catch {
      note.focus?.();
      note.select?.();
      noteMessage.textContent = "The note is selected: copy it with your device's Copy.";
      return false;
    }
  };
  const share = async () => {
    if (usesSumGate(flavour) && !(await askGrownUp(ctx))) { noteMessage.textContent = 'Nothing was shared.'; return; }
    const text = shortSummary(report, typed());
    try {
      if (typeof appShare?.share === 'function') await appShare.share({ title: 'Reading practice note', text });
      else await nav.share({ title: 'Reading practice note', text });
      noteMessage.textContent = '';
    } catch (err) {
      const e = (err);
      if (e?.name === 'AbortError' || /cancel/i.test(String(e?.message ?? ''))) { noteMessage.textContent = 'Nothing was shared.'; return; }
      console.warn('The note could not be shared', err);
      shareWorks = false;
      shareButton.textContent = 'Copy';
      await copyNote();
    }
  };
  const shareButton = h('button', { type: 'button', class: 'gu-button gu-share-note', 'data-action': 'share', onClick: () => {
    lock.run(() => (canShare && shareWorks ? share() : copyNote())).catch((err) => console.error(err));
  } }, canShare ? 'Share' : 'Copy');

  const card = (id, title, printOnlyCard, ...children) => h('section', { class: 'gu-card-section', 'data-report': id, ...(printOnlyCard ? { 'data-print': id } : {}) },
    h('h2', { class: 'gu-subtitle' }, title), ...children);

  const cards = [
    card('tutor', 'Tutor report', false,
      h('div', { class: 'gu-field' },
        h('label', { class: 'gu-label', for: 'gu-report-name' }, 'First name on the report (optional)'),
        nameInput,
        h('p', { class: 'gu-hint' }, 'Not saved anywhere.')),
      h('div', { class: 'gu-row gu-wrap' },
        h('button', { type: 'button', class: 'gu-button gu-primary', 'data-action': 'pdf', onClick: () => { makePdf().catch((err) => console.error(err)); } },
          flavour === 'app' ? 'Share the report (PDF)' : 'Save the report (PDF)'),
        printing ? h('button', { type: 'button', class: 'gu-link', 'data-action': 'print', onClick: printReport }, 'Print') : null,
        h('button', { type: 'button', class: 'gu-link', 'data-action': 'csv', onClick: csv }, 'Spreadsheet (CSV)')),
      message,
      preview),
    card('note', 'Quick note for the tutor', false,
      note,
      h('div', { class: 'gu-row gu-wrap' }, shareButton),
      noteMessage),
  ];

  if (printing) {
    const pagesMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
    const script = scriptPart(ctx);
    const scriptFold = script ? h('details', { class: 'gu-fold' }, h('summary', {}, "See today's script"), script) : null;
    cards.push(card('pages', 'Word Book pages', true,
      ...wordBookPages(ctx, { print: browserPrint }, pagesMessage),
      script ? h('p', {}, h('button', { type: 'button', class: 'gu-link', 'data-action': 'print', 'data-print-sheet': 'script', onClick: () => {
        pagesMessage.textContent = '';
        try { printOnly(script, 'script', browserPrint); } catch (err) {
          console.error('The Word Book script could not be printed', err);
          pagesMessage.textContent = "The print window couldn't open. Use the browser's own print command.";
        }
      } }, "Print: Today's Word Book script")) : h('p', { class: 'gu-hint' }, "Today's Word Book script shows here once the day's lesson is ready."),
      scriptFold,
      pagesMessage));

    const [sheet] = trickySections(ctx, {});
    const trickyMessage = h('p', { class: 'gu-message', role: 'status', 'aria-live': 'polite' });
    cards.push(card('tricky', 'Tricky pairs sheet', true,
      h('p', { class: 'gu-hint' }, 'The mix-ups of the last 7 days, with ideas to try.'),
      h('div', { class: 'gu-row gu-wrap' },
        h('button', { type: 'button', class: 'gu-link', 'data-action': 'print', onClick: () => {
          trickyMessage.textContent = '';
          try { printOnly(sheet, 'tricky', browserPrint); } catch (err) {
            console.error('The Tricky pairs sheet could not be printed', err);
            trickyMessage.textContent = "The print window couldn't open. Use the browser's own print command.";
          }
        } }, 'Print'),
        h('button', { type: 'button', class: 'gu-link', 'data-action': 'tricky-csv', onClick: () => {
          const summary = weeklySummary({ profile: ctx.profile, states: ctx.states, content: ctx.content, settings: ctx.settings, day: ctx.day });
          downloadCsv(el, urls, weeklyCsv(summary), csvFileName(ctx.day))
            .then((how) => { trickyMessage.textContent = fileMessage('CSV file', csvFileName(ctx.day), how); })
            .catch((err) => console.error('The CSV file could not be made', err));
        } }, 'Spreadsheet (CSV)')),
      h('details', { class: 'gu-fold' }, h('summary', {}, 'See the sheet'), sheet),
      trickyMessage));
  }

  body.append(...cards);
  return () => { for (const url of urls) URL.revokeObjectURL(url); closeAdultGate(); };
}
