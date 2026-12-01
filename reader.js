export function normalizeSearch(text) {
  return text.toLocaleLowerCase('ro').normalize('NFD').replace(/\p{M}/gu, '').trim();
}

export function readerTools({lesson, state, el, btn, card, commit, createCard}) {
  const toolbar = el('div', 'actions');
  let marked = state.bookmarks.includes(lesson.id);
  const bookmark = btn(marked ? 'Marcată' : 'Marchează', async () => {
    const next = !marked;
    if (!await commit(current => ({
      ...current, bookmarks: next ? [...new Set([...current.bookmarks, lesson.id])] : current.bookmarks.filter(id => id !== lesson.id),
    }))) return;
    marked = next;
    bookmark.setAttribute('aria-pressed', String(marked));
    bookmark.textContent = marked ? 'Marcată' : 'Marchează';
  }, 'secondary');
  bookmark.setAttribute('aria-pressed', String(marked));
  bookmark.id = 'bookmarkBtn';

  const contrast = btn('Fundal de lectură', () => {
    const isActive = document.querySelector('#main').classList.toggle('reader-background');
    contrast.setAttribute('aria-pressed', String(isActive));
  }, 'secondary');
  contrast.setAttribute('aria-pressed', String(document.querySelector('#main').classList.contains('reader-background')));
  toolbar.append(bookmark, contrast);

  const label = el('label', 'field', 'Notițele tale');
  const text = el('textarea');
  text.id = 'noteArea';
  text.maxLength = 10000;
  text.value = Object.hasOwn(state.notes, lesson.id) ? state.notes[lesson.id] : '';
  const message = el('small', '', 'Notițele se salvează automat.');
  message.setAttribute('role', 'status');
  text.addEventListener('input', async () => {
    const value = text.value;
    const saved = await commit(current => ({...current, notes: {...current.notes, [lesson.id]: value}}));
    message.textContent = saved ? 'Notiță salvată.' : 'Notița nu a putut fi salvată.';
  });
  label.append(text);
  return [toolbar, card(label, message, btn('Creează fișă din notiță', () => createCard(text.value), 'secondary'))];
}
