export function normalizeSearch(text) {
  return text.toLocaleLowerCase('ro').normalize('NFD').replace(/\p{M}/gu, '').trim();
}

let activeSpeech;
export function stopSpeech() {
  activeSpeech?.stop();
}

export function readerTools({lesson, state, el, btn, card, commit, notify}) {
  const toolbar = el('div', 'actions');
  const synthesis = window.speechSynthesis;
  const listen = btn('Ascultă', start);
  const pause = btn('Pauză', () => {
    if (paused) synthesis.resume();
    else synthesis.pause();
    paused = !paused;
    pause.textContent = paused ? 'Reia' : 'Pauză';
  }, 'secondary');
  const stop = btn('Oprește', stopSpeech, 'secondary');
  const support = Boolean(synthesis && window.SpeechSynthesisUtterance);
  listen.disabled = !support;
  pause.hidden = stop.hidden = true;
  let paused = false;

  function start() {
    stopSpeech();
    const parts = [lesson.title, ...lesson.sections.flatMap(section => [section.heading, section.text])]
      .flatMap(text => text.match(/.{1,180}(?:\s|$)|.{1,180}/gs) ?? []);
    const playback = {
      stop() {
        if (activeSpeech !== playback) return;
        cleanup();
        synthesis.cancel();
      },
    };
    activeSpeech = playback;
    listen.disabled = true;
    pause.hidden = stop.hidden = false;
    function cleanup() {
      if (activeSpeech !== playback) return;
      activeSpeech = null;
      paused = false;
      pause.textContent = 'Pauză';
      pause.hidden = stop.hidden = true;
      listen.disabled = false;
    }
    function speak(index) {
      if (activeSpeech !== playback) return;
      if (index >= parts.length) { cleanup(); return; }
      const utterance = new SpeechSynthesisUtterance(parts[index]);
      utterance.lang = lesson.language || 'ro-RO';
      const baseLanguage = utterance.lang.split('-')[0].toLowerCase();
      const voice = synthesis.getVoices().find(item => item.lang.split('-')[0].toLowerCase() === baseLanguage);
      if (voice) utterance.voice = voice;
      utterance.onend = () => speak(index + 1);
      utterance.onerror = () => {
        if (activeSpeech !== playback) return;
        cleanup();
        notify('Citirea audio nu este disponibilă în acest browser.');
      };
      playback.utterance = utterance;
      synthesis.speak(utterance);
    }
    try { speak(0); } catch {
      cleanup();
      notify('Citirea audio nu este disponibilă în acest browser.');
    }
  }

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
  listen.id = 'ttsBtn';

  const contrast = btn('Fundal de lectură', () => {
    const isActive = document.querySelector('#main').classList.toggle('reader-background');
    contrast.setAttribute('aria-pressed', String(isActive));
  }, 'secondary');
  contrast.setAttribute('aria-pressed', String(document.querySelector('#main').classList.contains('reader-background')));
  toolbar.append(listen, pause, stop, bookmark, contrast);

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
  return [toolbar, card(label, message), support ? null : el('p', 'muted', 'Citirea audio nu este disponibilă în acest browser.')];
}
