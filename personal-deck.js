import {isText} from './core.js';

export function renderPersonalDeck({root, el, btn, card, heading, link, notify, learning, saveLearning, render, draft}) {
  root.append(heading('Training', 'Fișele mele', 'Adaugă o întrebare și un răspuns ca să le poți recapitula offline.'));
  const form = el('form', 'card');
  const title = el('h2', '', 'Fișă nouă');
  const front = el('input');
  front.required = true;
  front.maxLength = 500;
  const frontLabel = el('label', 'field', 'Întrebare');
  frontLabel.append(front);
  const back = el('textarea');
  back.required = true;
  back.maxLength = 5000;
  back.value = draft ?? '';
  const backLabel = el('label', 'field', 'Răspuns');
  backLabel.append(back);
  const submit = el('button', 'btn', 'Salvează fișa');
  const cancel = btn('Anulează editarea', reset, 'secondary');
  cancel.hidden = true;
  let editing = null;

  function reset() {
    editing = null;
    front.value = back.value = '';
    title.textContent = 'Fișă nouă';
    cancel.hidden = true;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const question = front.value.trim();
    const answer = back.value.trim();
    if (!isText(question, 500) || !isText(answer, 5000)) { notify('Completează întrebarea și răspunsul.'); return; }
    const id = editing ?? crypto.randomUUID();
    submit.disabled = true;
    const saved = await saveLearning(current => {
      const old = current.personalCards[id];
      if (editing && !old) throw Error('Fișa a fost ștearsă în altă filă.');
      const unchanged = old?.front === question && old?.back === answer;
      const row = {id, front:question, back:answer, review:unchanged ? old.review : null};
      return {...current, personalCards:{...current.personalCards, [id]:row}};
    });
    if (saved) {
      notify('Fișa a fost salvată.');
      render();
      root.focus();
    } else submit.disabled = false;
  });
  form.append(title, frontLabel, backLabel, submit, cancel);
  root.append(form);
  const rows = Object.values(learning.personalCards);
  if (rows.length) root.append(el('h2', '', 'Colecția ta'));
  for (const row of rows) {
    root.append(card(el('h3', '', row.front), el('p', 'lesson-text', row.back),
      el('small', '', row.review ? 'Următoarea repetare: ' + new Date(row.review.due).toLocaleString('ro-RO') : 'Disponibilă la recapitulare'),
      btn('Editează', () => {
        editing = row.id;
        title.textContent = 'Editează fișa';
        front.value = row.front;
        back.value = row.back;
        cancel.hidden = false;
        front.focus();
      }, 'secondary'),
      btn('Șterge fișa', async () => {
        if (!confirm('Ștergi această fișă și programarea ei?')) return;
        if (await saveLearning(current => {
          const cards = {...current.personalCards};
          delete cards[row.id];
          return {...current, personalCards:cards};
        })) {
          notify('Fișa a fost ștearsă.');
          render();
          root.focus();
        }
      }, 'danger')));
  }
  root.append(link('Mergi la recapitulare', 'train'));
}
