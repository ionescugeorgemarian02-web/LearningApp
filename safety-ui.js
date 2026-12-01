// Recovery screen and "Siguranța datelor" settings card. DOM builders only: the host (app.js) passes its helpers in `h`
// ({el, box, btn, card, heading, notify, rerender}) and its capabilities in `ctx`
// ({progress, download(text,name,type), confirmTyped(message, word), afterRecovery(), continueReadOnly()}).
import { buildBackup, parseBackupBytes } from './backup.js';
import { userMessage } from './store.js';

const pad2 = n => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const fmtDate = iso => { const d = new Date(iso); return iso && !Number.isNaN(d.getTime()) ? d.toLocaleString('ro-RO') : 'dată necunoscută'; };
export const describe = s => `${s.journal} reflecții · ${s.sessions} sesiuni · ${s.completed} lecții parcurse · ${s.reviews} fișe`;
const mb = n => (n / 1048576).toFixed(n < 10 * 1048576 ? 1 : 0) + ' MB';
const REASONS = { auto: 'copie automată', 'pre-restore': 'înainte de o restaurare', 'pre-reset': 'înainte de o resetare', 'pre-migration': 'înainte de o migrare' };
const ORIGINS = { 'indexeddb:current': 'stocarea principală', 'localstorage:legacy': 'stocarea veche', import: 'import' };
const QREASONS = { corrupt: 'date deteriorate', 'newer-version': 'versiune mai nouă', 'migration-failed': 'migrare eșuată' };

export function backupFileField(h, label, onFile) {
  const input = h.el('input'); input.type = 'file'; input.accept = '.json,application/json,text/plain'; input.setAttribute('aria-label', label);
  input.addEventListener('change', async () => {
    input.disabled = true;
    try { await onFile(input.files[0]); } catch (e) { h.notify(userMessage(e)); }
    finally { input.value = ''; input.disabled = false; }
  });
  return h.box('field', h.el('span', '', label), input);
}

// Validates the file completely BEFORE asking for confirmation or writing anything.
export async function restoreFromFile(h, ctx, file) {
  if (!file) throw new Error('Nu a fost ales niciun fișier.');
  const parsed = await parseBackupBytes(await file.arrayBuffer());
  const p = ctx.progress;
  const lines = [`Backup valid${parsed.createdAt ? ' din ' + fmtDate(parsed.createdAt) : ''}.`, `Conține: ${describe(parsed.summary)}.`, ...parsed.warnings];
  lines.push(p.status === 'ok' ? `Datele actuale (${describe({ journal: p.state.journal.length, sessions: p.state.sessions.length, completed: p.state.completed.length, reviews: p.state.reviews.length })}) vor fi înlocuite. O copie automată a lor se păstrează și poți anula restaurarea.` : 'Datele nerecuperate rămân păstrate separat.');
  const full = parsed.kind === 'full-backup';
  if (full) lines.splice(2, 0, 'Biblioteca din backup: ' + (await ctx.checkFull(parsed)).join('; ') + '. Biblioteca actuală se înlocuiește (copia ei anterioară se păstrează).');
  lines.push('Continui?');
  if (!confirm(lines.join('\n'))) return false;
  if (full) await ctx.restoreFull(parsed); else await p.restoreData(parsed.data);
  ctx.afterRecovery(); h.notify('Backup restaurat.');
  return true;
}

export async function exportBackup(h, ctx) {
  const backup = ctx.buildBackupDoc ? await ctx.buildBackupDoc() : await buildBackup(ctx.progress.state);
  ctx.download(JSON.stringify(backup, null, 2), `learningapp-backup-${stamp()}.json`, 'application/json');
  try { await ctx.progress.setMeta({ lastBackupAt: backup.createdAt }); } catch { /* the file was already produced */ }
  h.notify('Backup exportat. Păstrează fișierul în afara telefonului (de exemplu în Google Drive).');
}

// ---------------------------------------------------------------- recovery screen
export function recoveryNodes(h, ctx) {
  const p = ctx.progress, r = p.recovery, nodes = [];
  const unavailable = r.reason === 'storage-unavailable';
  const act = async (fn, okMsg) => { try { await fn(); ctx.afterRecovery(); if (okMsg) h.notify(okMsg); } catch (e) { h.notify(userMessage(e)); h.rerender(); } };

  nodes.push(h.heading('Recuperare date', unavailable ? 'Stocarea nu este disponibilă' : 'Datele tale sunt protejate', 'Salvarea este oprită ca să nu se piardă nimic. Alege cum continui.'));
  nodes.push(h.card(h.el('h2', '', 'Ce s-a întâmplat'), h.el('p', '', r.message), ...(r.why ? [h.el('small', '', 'Detaliu tehnic: ' + r.why)] : [])));

  if (r.rawText !== null) {
    nodes.push(h.card(h.el('span', 'eyebrow', 'PASUL 1'), h.el('h2', '', 'Salvează o copie exactă a datelor'),
      h.el('p', '', 'Fișierul conține datele așa cum au fost găsite, chiar dacă nu pot fi interpretate. Păstrează-l: poate fi folosit pentru recuperare manuală.'),
      h.btn('Exportă datele brute', () => ctx.download(r.rawText, `learningapp-date-brute-${stamp()}.txt`, 'text/plain'))));
  }
  if (r.overwritesOriginal && !r.quarantineSaved) {
    nodes.push(h.card(h.el('h2', '', 'Copia de siguranță nu a putut fi salvată'),
      h.el('p', 'notice', 'Din prudență nu permit nicio restaurare sau resetare până când copia nu este salvată. Eliberează spațiu pe telefon și reîncearcă.'),
      h.btn('Încearcă din nou', async () => { try { await p.retryQuarantine(); h.notify('Copia de siguranță a fost salvată.'); } catch (e) { h.notify(userMessage(e)); } h.rerender(); })));
  }

  if (unavailable) {
    nodes.push(h.card(h.el('h2', '', 'Poți continua doar pentru citire'), h.el('p', '', 'Biblioteca poate fi consultată, dar progresul și jurnalul nu se vor salva în această sesiune.'),
      h.btn('Continuă fără salvare', () => ctx.continueReadOnly(), 'secondary')));
    return nodes;
  }

  if (r.reason === 'newer-version') {
    nodes.push(h.card(h.el('h2', '', 'Actualizează aplicația'), h.el('p', '', 'Închide complet aplicația și deschide-o din nou ca să primești versiunea nouă, sau reîncarcă pagina.'),
      h.btn('Reîncarcă pagina', () => location.reload())));
  }

  const restoreBox = h.card(h.el('span', 'eyebrow', 'PASUL 2'), h.el('h2', '', 'Restaurează o copie valabilă'));
  if (!r.sources.length) restoreBox.append(h.el('p', '', 'Nu am găsit nicio copie automată valabilă. Poți importa un fișier de backup.'));
  for (const src of r.sources) {
    restoreBox.append(h.card(h.el('h3', '', src.label), h.el('small', '', (src.at ? fmtDate(src.at) + ' · ' : '') + describe(src.summary)),
      h.btn('Restaurează această copie', () => {
        if (confirm(`Restaurezi această copie?\n${describe(src.summary)}\nDatele nerecuperate rămân păstrate separat.`)) act(() => p.restoreSource(src.id), 'Date restaurate.');
      }, 'secondary')));
  }
  restoreBox.append(backupFileField(h, 'Importă un fișier de backup', f => restoreFromFile(h, ctx, f)));
  nodes.push(restoreBox);

  nodes.push(h.card(h.el('span', 'eyebrow', 'PASUL 3 (ultima opțiune)'), h.el('h2', '', 'Începe de la zero'),
    h.el('p', '', 'Se creează un progres gol. Datele nerecuperate nu se șterg: rămân izolate și le poți exporta oricând din Setări → Siguranța datelor.'),
    h.btn('Începe de la zero', () => {
      if (!ctx.confirmTyped('Vei începe cu un progres gol. Datele existente rămân păstrate separat, dar nu vor mai fi folosite de aplicație.\n\nScrie RESETARE pentru a confirma.', 'RESETARE')) return;
      act(() => p.reset(), 'Progres nou creat. Datele anterioare au rămas izolate.');
    }, 'danger')));
  return nodes;
}

// ---------------------------------------------------------------- settings: "Siguranța datelor"
export function safetyCard(h, ctx) {
  const p = ctx.progress;
  const root = h.card(h.el('h2', '', 'Siguranța datelor'));
  const persistLine = h.el('p', '', 'Se verifică stocarea…'), backupLine = h.el('small', '', ''), actions = h.box('actions');
  const snapBox = h.box('', h.el('h3', '', 'Copii automate')), quarBox = h.box('', h.el('h3', '', 'Date izolate'));
  root.append(persistLine, backupLine, actions,
    h.el('small', '', 'Nici stocarea persistentă, nici un backup păstrat pe același telefon nu protejează împotriva pierderii sau resetării dispozitivului: păstrează fișierul de backup în afara telefonului.'),
    snapBox, quarBox);

  (async () => {
    const [info, meta] = await Promise.all([p.persistence(), p.getMeta()]);
    persistLine.textContent = !info.supported ? 'Browserul nu oferă informații despre persistența stocării.'
      : info.persisted ? 'Stocare persistentă: activă. Browserul nu ar trebui să șteargă datele în mod normal, dar nu este o garanție.'
        : 'Stocare persistentă: neactivată. Browserul poate șterge datele dacă dispozitivul rămâne fără spațiu.';
    if (info.usage != null && info.quota != null) persistLine.textContent += ` Spațiu folosit: ${mb(info.usage)} din aproximativ ${mb(info.quota)}.`;
    backupLine.textContent = 'Ultimul backup exportat: ' + (meta.lastBackupAt ? fmtDate(meta.lastBackupAt) : 'niciodată') + '.';
    if (info.supported && info.persisted === false) {
      actions.append(h.btn('Solicită stocare persistentă', async () => {
        const res = await p.requestPersistence();
        try { await p.setMeta({ persistRequestedAt: new Date().toISOString(), persistGranted: res.granted }); } catch { /* informational */ }
        h.notify(res.granted ? 'Stocare persistentă activată.' : 'Browserul nu a acordat stocare persistentă. Datele rămân salvate normal.');
        h.rerender();
      }, 'secondary'));
    }
    const snaps = await p.listSnapshots().catch(() => []);
    if (!snaps.length) snapBox.append(h.el('small', '', 'Nu există încă copii automate.'));
    for (const s of snaps) {
      const row = h.box('', h.el('small', '', `${fmtDate(s.at)} · ${REASONS[s.reason] || s.reason}${s.summary ? ' · ' + describe(s.summary) : ' · deteriorată'}`));
      if (s.valid) row.append(h.btn('Restaurează', async () => {
        if (!confirm(`Înlocuiești datele actuale cu această copie?\n${describe(s.summary)}\nDatele actuale se păstrează într-o copie automată.`)) return;
        try { await p.restoreSource(s.id); ctx.afterRecovery(); h.notify('Copie restaurată.'); } catch (e) { h.notify(userMessage(e)); }
      }, 'secondary'));
      snapBox.append(row);
    }
    const quar = await p.listQuarantine().catch(() => []);
    if (!quar.length) quarBox.append(h.el('small', '', 'Nu există date izolate.'));
    for (const q of quar) {
      quarBox.append(h.box('', h.el('small', '', `${fmtDate(q.at)} · ${QREASONS[q.reason] || q.reason} · ${ORIGINS[q.origin] || q.origin || 'necunoscută'} · ${q.bytes} caractere`),
        h.box('actions',
          h.btn('Exportă', async () => { try { ctx.download(await p.getQuarantineRaw(q.key), `learningapp-date-brute-${stamp()}.txt`, 'text/plain'); } catch (e) { h.notify(userMessage(e)); } }, 'secondary'),
          h.btn('Șterge definitiv', async () => {
            if (!ctx.confirmTyped('Ștergi definitiv aceste date izolate? Nu mai pot fi recuperate.\n\nScrie STERGE pentru a confirma.', 'STERGE')) return;
            try { await p.deleteQuarantine(q.key); h.notify('Datele izolate au fost șterse.'); h.rerender(); } catch (e) { h.notify(userMessage(e)); }
          }, 'danger'))));
    }
  })().catch(e => { persistLine.textContent = userMessage(e); });
  return root;
}
