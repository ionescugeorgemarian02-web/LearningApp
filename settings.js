import {importKnowledgeFolder} from './catalog-import.js';
import {goals, validateCatalog} from './core.js';
import {addCatalog, clearCatalog, deleteData, downloadJSON, exportProgress, importProgress, MAX_BACKUP_SIZE, parseFile, saveCatalog} from './storage.js';
import {validateBackup} from './backup.js';

export function renderSettings({root, el, btn, card, box, heading, state, themeNames, commit, notify, useCatalog, restore, bundled, offlineStatus}) {
  const themes = box('grid');
  for (const [id, name] of Object.entries(themeNames)) {
    const choice = btn(name, () => commit(current => ({...current, theme: id})), 'secondary theme-choice');
    choice.dataset.themeChoice = id;
    choice.setAttribute('aria-pressed', String(state.theme === id));
    themes.append(choice);
  }
  const goal = el('select');
  for (const minutes of goals) {
    const option = el('option', '', minutes + ' minute');
    option.value = minutes;
    goal.append(option);
  }
  goal.value = String(state.goal);
  goal.addEventListener('change', async () => {
    const value = Number(goal.value);
    if (await commit(current => ({...current, goal: value}))) notify('Obiectiv actualizat.');
    else goal.value = String(state.goal);
  });
  const label = el('label', 'field', 'Obiectiv zilnic');
  label.append(goal);

  function report(error) {
    notify(error.name === 'QuotaExceededError' ? 'Spațiul de stocare este plin.' : error.message);
  }

  function fileField(text, handler, max) {
    const field = el('label', 'field', text);
    const input = el('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', async () => {
      input.disabled = true;
      try { await handler(await parseFile(input.files[0], max)); }
      catch (error) { report(error); }
      finally { input.value = ''; input.disabled = false; }
    });
    field.append(input);
    return field;
  }

  const folderLabel = el('label', 'field', 'Importă dosarul KnowledgeBase-v2');
  const folder = el('input');
  folder.type = 'file';
  folder.setAttribute('webkitdirectory', '');
  folder.multiple = true;
  if (!('webkitdirectory' in folder)) folder.disabled = true;
  folderLabel.append(folder);
  folder.addEventListener('change', async () => {
    folder.disabled = true;
    try {
      const incoming = await importKnowledgeFolder(folder.files);
      if (!confirm('Adaugi conținutul la catalog? Elementele cu același ID vor fi actualizate.')) return;
      useCatalog(await addCatalog(incoming, bundled));
      notify('Au fost citite ' + incoming.lessons.length + ' lecții și ' + incoming.sources.length + ' surse din pachet.');
    } catch (error) { report(error); }
    finally { folder.value = ''; folder.disabled = false; }
  });

  const availability = el('p', '', offlineStatus());
  availability.id = 'offline-status';
  availability.setAttribute('role', 'status');
  root.append(heading('Preferințe', 'Configurează academia', 'Aspect, conținut și copii de siguranță.'),
    card(el('h2', '', 'Utilizare offline'), availability),
    card(el('h2', '', 'Aspect'), themes, label),
    card(el('h2', '', 'Bibliotecă locală'),
      el('p', '', 'Importă un pachet de conținut verificat. Acesta este stocat pe dispozitiv.'),
      fileField('Import catalog JSON', async value => {
        validateCatalog(value);
        if (!confirm('Înlocuiești catalogul local?')) return;
        await saveCatalog(value);
        useCatalog(value);
        notify('Catalog importat.');
      }),
      folderLabel,
      ...(folder.disabled ? [el('p', 'muted', 'Pentru acest browser, convertește dosarul într-un fișier catalog JSON.')] : []),
      box('actions', btn('Export catalog', () => useCatalog('download'), 'secondary'),
        btn('Elimină catalogul local', async () => {
          if (!confirm('Elimini catalogul importat?')) return;
          try {
            await clearCatalog();
            useCatalog(null);
            notify('Catalog local eliminat.');
          } catch (error) { report(error); }
        }, 'secondary'))),
    card(el('h2', '', 'Backup și confidențialitate'),
      el('p', '', 'Copia include progresul, jurnalul, notițele, recapitulările și catalogul importat.'),
      btn('Exportă progresul', async () => {
        try {
          const value = await exportProgress();
          if (new Blob([JSON.stringify(value)]).size > MAX_BACKUP_SIZE) throw Error('Copia depășește 50 MB. Exportă și gestionează catalogul separat.');
          downloadJSON(value, 'learningapp_backup.json');
        } catch (error) { report(error); }
      }),
      fileField('Importă progres JSON', async value => {
        validateBackup(value);
        if (!confirm('Înlocuiești datele locale cu această copie?')) return;
        await importProgress(value);
        restore(await exportProgress());
        notify('Backup restaurat.');
      }, MAX_BACKUP_SIZE),
      btn('Șterge datele', async () => {
        if (!confirm('Ștergi definitiv toate datele locale, inclusiv catalogul, progresul și notițele?')) return;
        try {
          restore(await deleteData(), true);
          notify('Datele locale au fost șterse.');
        } catch (error) { report(error); }
      }, 'danger')));
}
