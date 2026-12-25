/* Book module engine — reads window.BOOK (books/<id>/content.js) and renders dashboard, Learn, Check, Practice and Review.
   Routes (hash): #/  ·  #/l/<lesson>/learn/<step>  ·  #/l/<lesson>/check  ·  #/l/<lesson>/practice[/<section>]  ·  #/l/<lesson>/review[/fehler|/mix]  ·  #/l/<lesson>/write (lessons with write:{})
   Progress is kept in this browser (localStorage), per book: the main program has no student accounts beyond the Google sign-in gate. */
(() => {
const B = window.BOOK, app = document.getElementById('app'), KEY = 'iee-book:' + B.id;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plain = s => String(s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const norm = s => plain(s).toLowerCase().replace(/[.!?,]/g, '').replace(/\s+/g, ' ').trim();
const img = n => `img/${n}.jpg`;

/* ---------- progress ---------- */
let P; try { P = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { P = {}; }
P.l = P.l || {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} };
const LP = id => P.l[id] || (P.l[id] = { seen: 0, check: 0, best: {}, wrong: [] });
const lessonPct = L => { const p = LP(L.id), n = L.practice.length + 1; return Math.round(((p.check ? 1 : 0) + L.practice.filter(s => p.best[s.id] != null).length) / n * 100); };
const lessonDone = L => lessonPct(L) === 100;
const avgScore = L => { const v = L.practice.map(s => LP(L.id).best[s.id]).filter(x => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };

/* ---------- speech (German voice) ---------- */
const S = window.speechSynthesis; let deV = null;
function pickVoice() { if (!S) return; const v = S.getVoices(); deV = v.find(x => /^de[-_]DE/i.test(x.lang) && /google|natural|online|anna|katja|helena/i.test(x.name)) || v.find(x => /^de/i.test(x.lang)) || null;
  // voices load late in some browsers: only warn once the list is known
  if (v.length) document.getElementById('voiceWarn').hidden = !!deV; }
if (S) { pickVoice(); S.onvoiceschanged = pickVoice; } else document.getElementById('voiceWarn').hidden = false;
function say(t, rate = .85) { if (!S || !t) return; S.cancel(); const u = new SpeechSynthesisUtterance(plain(t).replace(/\(.*?\)/g, '').replace(/[–—]/g, ',')); u.lang = 'de-DE'; if (deV) u.voice = deV; u.rate = rate; S.speak(u); }
document.addEventListener('click', e => { const b = e.target.closest('[data-say]'); if (b) say(b.dataset.say); });
const spk = t => `<button class="spk" data-say="${esc(plain(t))}" aria-label="Anhören · listen">🔊</button>`;

/* ---------- vocabulary of a lesson (for flashcards and the generated training) ---------- */
const vocab = L => L._v || (L._v = L.learn.flatMap(s => s.words || []).concat(L.learn.flatMap(s => s.gloss || [])));

/* ---------- routing ---------- */
addEventListener('hashchange', route);
function route() {
  if (S) S.cancel();
  const p = location.hash.replace(/^#\/?/, '').split('/');
  const L = p[0] === 'l' && B.lessons.find(l => l.id === p[1]);
  if (!L) return home();
  const tab = p[2] || 'learn';
  P.last = { l: L.id, hash: location.hash }; save();
  if (tab === 'learn') return learn(L, Math.min(+(p[3] || 0), L.learn.length - 1));
  if (tab === 'check') return check(L);
  if (tab === 'practice') return p[3] ? runSection(L, p[3]) : practice(L);
  if (tab === 'write' && L.write) return write(L);
  if (tab === 'review') return p[3] ? runReview(L, p[3]) : review(L);
  home();
}

/* ---------- dashboard ---------- */
function home() {
  const all = B.lessons.length, pct = Math.round(B.lessons.reduce((a, L) => a + lessonPct(L), 0) / all);
  const last = P.last && B.lessons.find(l => l.id === P.last.l);
  app.innerHTML = `<section class="hero"><div class="cover" aria-hidden="true">${esc(B.title.replace('Arbeitsheft für ', ''))}</div>
   <div><small class="muted">Buch-Modul · Book module</small><h1>${esc(B.title)}</h1><p class="muted">${esc(B.sub)}</p>
   <div style="margin-top:12px"><div class="row between" style="font-size:14px;font-weight:600"><span>Dein Fortschritt · your progress</span><span>${pct}%</span></div><div class="bar ${pct === 100 ? 'done' : ''}"><i style="width:${pct}%"></i></div></div></div></section>
   ${last ? `<a class="resume" href="${esc(P.last.hash)}"><span><small>Weiter lernen · continue where you left off</small><b>${esc(last.short)}: ${esc(last.title)}</b></span><span class="b go">Weiter ›</span></a>` : ''}
   <div class="lgrid">${B.lessons.map(L => { const p = LP(L.id), pc = lessonPct(L), sc = avgScore(L);
     return `<a class="lcard" href="#/l/${L.id}/learn/${Math.min(p.seen, L.learn.length - 1)}"><div class="pic"><img src="${img(L.icon)}" alt="" loading="lazy"><span class="num">${esc(L.mod)}</span>${lessonDone(L) ? '<span class="stat">✓ fertig</span>' : ''}</div>
     <div class="body"><h2>${esc(L.title)}</h2><p class="muted" style="margin:0;font-size:14px">${esc(L.en)} · Buch S. ${esc(L.pages)}</p>
     <div class="chips"><span class="chip ${p.check ? 'ok' : 'l'}">${p.check ? '✓ Lernen' : `Lernen ${Math.min(p.seen, L.learn.length)}/${L.learn.length}`}</span><span class="chip ${L.practice.every(s => p.best[s.id] != null) ? 'ok' : 'p'}">Üben ${L.practice.filter(s => p.best[s.id] != null).length}/${L.practice.length}</span>${sc != null ? `<span class="chip">Punkte Ø ${sc}%</span>` : ''}</div>
     <div class="bar ${pc === 100 ? 'done' : ''}" aria-label="${pc}%"><i style="width:${pc}%"></i></div></div></a>`; }).join('')}</div>
   <p class="note">Dein Fortschritt wird auf diesem Gerät gespeichert. · Your progress is saved on this device and browser.</p>`;
  scrollTo(0, 0);
}

/* ---------- lesson frame ---------- */
function frame(L, tab, body) {
  const i = B.lessons.indexOf(L), pr = B.lessons[i - 1], nx = B.lessons[i + 1];
  app.innerHTML = `<nav class="crumb"><a href="#/">‹ Alle Lektionen · all lessons</a></nav>
   <section class="lhead"><div><small>${esc(L.mod)} · Buch S. ${esc(L.pages)}</small><h1>${esc(L.title)}</h1><p>${esc(L.en)}</p></div>
   <div class="row">${pr ? `<a class="b" href="#/l/${pr.id}/learn/0">‹ ${esc(pr.short)}</a>` : ''}${nx ? `<a class="b" href="#/l/${nx.id}/learn/0">${esc(nx.short)} ›</a>` : ''}</div></section>
   <nav class="tabs">${[['learn', 'Lernen', 'Learn & understand', '0'], ['practice', 'Üben', 'Practise & test yourself', ''], ['review', 'Wiederholen', 'Review', '']].map(([k, de, en, s]) =>
     `<a class="tab t-${k} ${tab === k ? 'on' : ''}" href="#/l/${L.id}/${k}${s ? '/' + s : ''}" ${tab === k ? 'aria-current="page"' : ''}><b>${de}</b><span>${en}</span></a>`).join('')}</nav>
   ${L.write && tab !== 'write' ? `<a class="resume wbtn" href="#/l/${L.id}/write"><span><small>Writing Space</small><b>✍️ ${esc(L.write.h)}</b></span><span class="b">Schreiben · write ›</span></a>` : ''}
   <div class="m-${tab}"><div class="panel">${body}</div></div>`;
  scrollTo(0, 0);
}

/* ---------- Section A: learn ---------- */
function figs(s) { const a = [].concat(s.img || []); return a.length ? `<div class="figs ${a.length === 1 ? 'one' : ''}">${a.map(n => `<img src="${img(n)}" alt="" loading="lazy">`).join('')}</div>` : ''; }
function exs(list) { return list && list.length ? `<div class="exs">${list.map(e => `<p class="ex">${spk(e)}<span>${e}</span></p>`).join('')}</div>` : ''; }
function stepBody(s) {
  if (s.type === 'vocab') return figs(s) + `<div class="vgrid">${s.words.map(w => `<button class="vcard" data-say="${esc(w[0])}">${w[2] ? `<img src="${img(w[2])}" alt="" loading="lazy">` : ''}<b>${esc(w[0])}</b><span>${esc(w[1])}</span></button>`).join('')}</div>`;
  if (s.type === 'table') return `<div class="tw"><table class="tbl"><thead><tr>${s.head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${s.rows.map(r => `<tr>${r.map((c, k) => k ? `<td>${c}</td>` : `<th>${c}</th>`).join('')}</tr>`).join('')}</tbody></table></div>` + exs(s.ex) + figs(s);
  if (s.type === 'rule') return figs(s) + `<div class="rules">${s.items.map(r => `<div class="rule"><h3>${r.h}</h3>${r.t ? `<p class="muted">${r.t}</p>` : ''}${exs(r.ex)}</div>`).join('')}</div>`;
  if (s.type === 'read') return figs(s) + `<article class="read">${s.text.map(p => `<p>${p}</p>`).join('')}<div><button class="b" data-say="${esc(s.text.join(' '))}">🔊 Text anhören · listen</button></div></article>` +
    (s.gloss ? `<div><h3 style="margin-bottom:8px">Wörter aus dem Text</h3><div class="vgrid">${s.gloss.map(w => `<button class="vcard" data-say="${esc(w[0])}">${w[2] ? `<img src="${img(w[2])}" alt="" loading="lazy">` : ''}<b>${esc(w[0])}</b><span>${esc(w[1])}</span></button>`).join('')}</div></div>` : '');
  return figs(s) + exs(s.ex);
}
function learn(L, k) {
  const s = L.learn[k], p = LP(L.id), n = L.learn.length;
  if (k + 1 > p.seen) { p.seen = k + 1; save(); }
  frame(L, 'learn', `<div class="row between"><div class="steps">${L.learn.map((x, j) => `<a class="dot ${j < p.seen ? 'seen' : ''} ${j === k ? 'on' : ''}" href="#/l/${L.id}/learn/${j}" aria-label="Schritt ${j + 1}: ${esc(x.h)}">${j + 1}</a>`).join('')}<a class="dot ${p.check ? 'seen' : ''}" href="#/l/${L.id}/check" aria-label="Verständnis-Check">✓</a></div><span class="from">Schritt ${k + 1} von ${n}</span></div>
   <div class="shead"><h2>${s.h}</h2>${s.sub ? `<p>${s.sub}</p>` : ''}</div>${stepBody(s)}${s.tip ? `<p class="tip">💡 ${s.tip}</p>` : ''}
   <div class="navrow">${k ? `<a class="b" href="#/l/${L.id}/learn/${k - 1}">‹ Zurück</a>` : '<span></span>'}${k < n - 1 ? `<a class="b go" href="#/l/${L.id}/learn/${k + 1}">Weiter · Next ›</a>` : `<a class="b go" href="#/l/${L.id}/check">Zum Verständnis-Check ›</a>`}</div>`);
}

/* ---------- comprehension check ---------- */
function check(L) {
  frame(L, 'learn', '');
  quiz(L, { title: 'Verständnis-Check · short check', from: 'Before you practise', qs: L.check, store: false,
    done: (sc, n) => { LP(L.id).check = 1; save();
      return `<p class="muted">You finished the check. Now practise the lesson with the exercises from the book.</p><div class="row" style="justify-content:center"><a class="b go" href="#/l/${L.id}/practice">Weiter zum Üben ›</a><a class="b" href="#/l/${L.id}/learn/0">Lektion noch einmal lernen</a></div>`; } });
}

/* ---------- Section B: practice ---------- */
const TYPE = { mc: 'Multiple Choice', tf: 'Richtig / Falsch', gap: 'Lückentext', order: 'Satzbau', match: 'Zuordnen', listen: 'Hören' };
const kinds = qs => [...new Set(qs.map(q => TYPE[q.t]))].join(' · ');
function genSections(L) {
  const v = vocab(L).filter(w => w[0].length < 40);
  if (v.length < 4) return [];
  const pick = n => shuf(v).slice(0, n), other = (w, n, k) => shuf(v.filter(x => x[k] !== w[k])).slice(0, n).map(x => x[k]);
  return [
    { id: 'gen-match', gen: 1, h: 'Wortschatz: Zuordnen', from: 'Wörter der Lektion', x: 'Look at the word list in the Learn section again.',
      make: () => { const w = pick(12); return [0, 4, 8].map(i => ({ t: 'match', pairs: w.slice(i, i + 4).map(x => [x[0], x[1]]) })).filter(q => q.pairs.length === 4); } },
    { id: 'gen-trans', gen: 1, h: 'Übersetzen: Englisch → Deutsch', from: 'Wörter der Lektion', x: 'Look at the word list in the Learn section again.',
      make: () => pick(8).map(w => ({ t: 'mc', q: `Was heißt „${esc(w[1])}“ auf Deutsch?`, o: [w[0], ...other(w, 2, 0)], say: w[0] })) },
    { id: 'gen-listen', gen: 1, h: 'Hören: Welches Wort hörst du?', from: 'Wörter der Lektion', x: 'Press play again and listen carefully.',
      make: () => pick(8).map(w => ({ t: 'listen', say: w[0], q: 'Hör zu! Welches Wort hörst du?', o: [w[0], ...other(w, 2, 0)] })) }
  ];
}
function practice(L) {
  const p = LP(L.id), gens = genSections(L);
  const card = (s, gen) => { const b = p.best[s.id]; return `<a class="sitem ${gen ? 'gen' : ''} ${b != null ? 'done' : ''}" href="#/l/${L.id}/practice/${s.id}"><span class="from">${esc(s.from)}</span><b>${s.h}</b>
    <span class="meta"><span>${gen ? 'Zufällige Fragen · new every time' : `${s.qs.length} Fragen · ${kinds(s.qs)}`}</span><span>${b != null ? `✓ beste: ${b}%` : 'neu'}</span></span></a>`; };
  frame(L, 'practice', `${p.check ? '' : `<div class="lock">💡 Tipp: Learn the lesson and do the short check first. · <a href="#/l/${L.id}/learn/0"><b>Zu „Lernen“</b></a></div>`}
   <div class="shead"><h2>Übungen aus dem Buch</h2><p>Exercises from the workbook. You get feedback right away and can try again.</p></div>
   <div class="slist">${L.practice.map(s => card(s)).join('')}</div>
   <div class="shead"><h2>Wortschatz-Training</h2><p>Extra practice with the words of this lesson: matching, translation and listening.</p></div>
   <div class="slist">${gens.map(s => card(s, 1)).join('')}</div>`);
}
function runSection(L, sid) {
  const sec = L.practice.find(s => s.id === sid) || genSections(L).find(s => s.id === sid);
  if (!sec) return practice(L);
  const i = L.practice.indexOf(sec), nx = L.practice[i + 1];
  frame(L, 'practice', '');
  quiz(L, { title: sec.h, from: sec.from, qs: sec.gen ? sec.make() : sec.qs, x: sec.x, store: true, label: sec.h,
    done: (sc, n) => { const pc = Math.round(sc / n * 100), p = LP(L.id); p.best[sec.id] = Math.max(p.best[sec.id] || 0, pc); save();
      return `<div class="row" style="justify-content:center"><a class="b go" href="${nx ? `#/l/${L.id}/practice/${nx.id}` : `#/l/${L.id}/review`}">${nx ? `Nächste Übung: ${nx.h} ›` : 'Zum Wiederholen ›'}</a><button class="b" data-again="1">Nochmal · try again</button><a class="b" href="#/l/${L.id}/practice">Alle Übungen</a></div>`; },
    again: () => runSection(L, sid) });
}

/* ---------- writing space (saved in this browser, not graded) ---------- */
function write(L) {
  const w = L.write, p = LP(L.id);
  const table = t => `<div><h3 style="margin-bottom:8px">${t.h}</h3>${stepBody({ type: 'table', head: t.head, rows: t.rows })}</div>`;
  frame(L, 'write', `<div class="shead"><span class="from">Writing Space</span><h2>${esc(w.h)}</h2><p>${w.intro}</p></div>
   <div class="read"><h3>Your Task</h3><ol class="wtask">${w.task.map(t => `<li>${t}</li>`).join('')}</ol></div>
   <div><h3>Satzanfänge – Sentence Starters</h3><p class="muted" style="margin:4px 0 8px">Tap one to add it to your text.</p><div class="row">${w.starters.map(s => `<button class="tok wst">${esc(s)}</button>`).join('')}</div></div>
   <div class="wbox"><label for="wt"><b>Dein Text · your text</b></label><textarea id="wt" lang="de" rows="11" spellcheck="false" autocomplete="off"></textarea>
   <div class="keys" aria-label="Sonderzeichen">${['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'].map(c => `<button type="button">${c}</button>`).join('')}</div>
   <div class="chips" id="wc"></div><p class="muted" style="margin:0;font-size:14px">Your text is saved on this device. The app counts words and checks the two phrases; it does not correct grammar or spelling.</p></div>
   <div class="whelp">${w.help.map(table).join('')}</div>`);
  const ta = app.querySelector('#wt'), wc = app.querySelector('#wc');
  const chip = (ok, t) => `<span class="chip ${ok ? 'ok' : ''}">${ok ? '✓ ' : ''}${t}</span>`;
  const upd = () => { p.write = ta.value; save();
    const n = (ta.value.match(/[\p{L}\d]+(?:[-'’][\p{L}\d]+)*/gu) || []).length;
    // both word orders count: "Ich will …" and "In meiner Freizeit will ich …"
    const has = u => { const [a, b] = u.split(' '); return new RegExp(`\\b(${a}\\s+${b}|${b}\\s+${a})\\b`, 'i').test(ta.value); };
    wc.innerHTML = chip(n >= w.min && n <= w.max, `${n} Wörter · Ziel ${w.min}–${w.max}`) + w.use.map(u => chip(has(u), `„${u} …“`)).join(''); };
  const put = t => { ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, 'end'); ta.focus(); upd(); };
  ta.value = p.write || ''; ta.setSelectionRange(ta.value.length, ta.value.length); ta.oninput = upd; upd();
  app.querySelectorAll('.keys button').forEach(b => b.onclick = () => put(b.textContent));
  app.querySelectorAll('.wst').forEach(b => b.onclick = () => { const before = ta.value.slice(0, ta.selectionStart);
    put((before && !/\s$/.test(before) ? ' ' : '') + b.textContent.split(/ einen\/| ?…/)[0] + ' '); });
}

/* ---------- review ---------- */
function review(L) {
  const p = LP(L.id), v = vocab(L);
  frame(L, 'review', `<div class="shead"><h2>Wiederholen · review</h2><p>Repeat your mistakes, take a mixed test, or flip the word cards.</p></div>
   <div class="slist"><a class="sitem" href="#/l/${L.id}/review/fehler"><span class="from">Deine Fehler</span><b>Fehler wiederholen</b><span class="meta"><span>${p.wrong.length ? `${p.wrong.length} Fragen` : 'Noch keine Fehler · no mistakes saved'}</span></span></a>
   <a class="sitem" href="#/l/${L.id}/review/mix"><span class="from">Alle Übungen</span><b>Gemischter Test</b><span class="meta"><span>10 zufällige Fragen aus der Lektion</span></span></a></div>
   <div class="shead"><h2>Wortkarten</h2><p>Tap a card to see the English meaning and hear the word.</p></div>
   <div class="fgrid">${v.map((w, k) => `<button class="flip" data-k="${k}" data-say="${esc(w[0])}">${w[2] ? `<img src="${img(w[2])}" alt="" loading="lazy">` : ''}<b>${esc(w[0])}</b></button>`).join('')}</div>`);
  app.querySelectorAll('.flip').forEach(b => b.addEventListener('click', () => { const w = v[+b.dataset.k], back = !b.classList.contains('back');
    b.classList.toggle('back', back); b.innerHTML = back ? `<b>${esc(w[0])}</b><span class="en">${esc(w[1])}</span>` : `${w[2] ? `<img src="${img(w[2])}" alt="">` : ''}<b>${esc(w[0])}</b>`; }));
}
function runReview(L, kind) {
  const p = LP(L.id);
  const qs = kind === 'fehler' ? p.wrong.map(w => w.q) : shuf(L.practice.flatMap(s => s.qs.map(q => ({ ...q, x: q.x || s.x })))).slice(0, 10);
  if (!qs.length) { frame(L, 'review', `<div class="result"><div class="big">✓</div><h2>Keine Fehler gespeichert</h2><p class="muted">No mistakes saved. Practise some exercises first.</p><a class="b go" href="#/l/${L.id}/practice">Zu den Übungen ›</a></div>`); return; }
  frame(L, 'review', '');
  quiz(L, { title: kind === 'fehler' ? 'Fehler wiederholen' : 'Gemischter Test', from: 'Wiederholen', qs, store: kind !== 'fehler', label: 'Gemischter Test',
    onRight: kind === 'fehler' ? q => { p.wrong = p.wrong.filter(w => JSON.stringify(w.q) !== JSON.stringify(q)); save(); } : null,
    done: () => `<div class="row" style="justify-content:center"><a class="b go" href="#/l/${L.id}/review">Zurück zu „Wiederholen“</a><button class="b" data-again="1">Nochmal</button></div>`,
    again: () => runReview(L, kind) });
}

/* ---------- quiz runner (immediate feedback, explanation, try again) ---------- */
function quiz(L, o) {
  const panel = app.querySelector('.panel'), qs = o.qs.map(q => ({ ...q })), n = qs.length;
  let k = 0, score = 0;
  const head = () => `<div class="qtop"><h2>${o.title}</h2><span>Frage ${k + 1} von ${n} · ${score} Punkte</span></div><div class="qbar"><i style="width:${k / n * 100}%"></i></div>${o.from ? `<span class="from">${esc(o.from)}</span>` : ''}`;
  const why = q => q.x || o.x || '';
  function remember(q) { if (!o.store) return; const p = LP(L.id), key = JSON.stringify(q); if (!p.wrong.some(w => JSON.stringify(w.q) === key)) { p.wrong.unshift({ q, from: o.label }); p.wrong = p.wrong.slice(0, 60); save(); } }
  function next() { k++; k < n ? show() : finish(); }
  function finish() {
    const pc = Math.round(score / n * 100), stars = pc >= 90 ? 3 : pc >= 70 ? 2 : pc >= 50 ? 1 : 0;
    const msg = pc >= 90 ? 'Ausgezeichnet!' : pc >= 70 ? 'Sehr gut!' : pc >= 50 ? 'Gut gemacht!' : 'Weiter üben!';
    panel.innerHTML = `<div class="result"><div class="stars" aria-label="${stars} von 3 Sternen">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div><div class="big">${score}/${n}</div><h2>${msg}</h2><p class="muted" style="margin:0">${pc}% beim ersten Versuch richtig · correct at the first try</p>${o.done(score, n)}</div>`;
    say(msg); const a = panel.querySelector('[data-again]'); if (a) a.onclick = o.again;
  }
  // first wrong try: explain + try again; second wrong try (or only one option left): show the answer
  function show() {
    const q = qs[k]; let tries = 0, solved = false;
    const right = q.t === 'tf' ? (q.a ? 'Richtig' : 'Falsch') : q.t === 'order' ? (q.parts || q.w) : q.o && q.o[0];
    const full = () => q.t === 'tf' || q.t === 'order' || q.t === 'match' ? '' : q.t === 'gap' ? q.q.replace('___', q.a[0]) : (q.q.includes('___') && !/<br>/.test(q.q) ? fill(q.q, right) : right);
    panel.innerHTML = head() + (q.img ? `<img class="qimg" src="${img(q.img)}" alt="">` : '') + body(q) +
      `<div class="fb" id="fb" role="status" aria-live="polite"></div><div class="row end"><button class="b go" id="nx" hidden>${k < n - 1 ? 'Weiter · Next ›' : 'Ergebnis · result ›'}</button></div>`;
    const fb = panel.querySelector('#fb'), nx = panel.querySelector('#nx');
    nx.onclick = next;
    const good = (extra) => { solved = true; if (!tries) { score++; if (o.onRight) o.onRight(q); } fb.className = 'fb show ok'; fb.innerHTML = `✓ Richtig!${extra ? `<small>${extra}</small>` : ''}`; nx.hidden = false; nx.focus(); const f = full(); if (f) say(f); };
    const bad = (reveal, ans) => { tries++; if (tries === 1) remember(q);
      fb.className = 'fb show no';
      fb.innerHTML = reveal ? `✗ Die richtige Antwort: <b>${ans}</b>${why(q) ? `<small>${why(q)}</small>` : ''}` : `✗ Noch nicht richtig. Versuch es noch einmal!${why(q) ? `<small>${why(q)}</small>` : ''}`;
      if (reveal) { solved = true; nx.hidden = false; nx.focus(); } };

    if (q.t === 'mc' || q.t === 'listen' || q.t === 'tf') {
      const opts = q.t === 'tf' ? ['Richtig', 'Falsch'] : shuf(q.o), btns = [...panel.querySelectorAll('.opt')];
      btns.forEach((b, j) => { b.textContent = opts[j]; b.onclick = () => {
        if (solved) return;
        if (opts[j] === right) { b.classList.add('ok'); btns.forEach(x => x.disabled = true); good(q.t === 'tf' ? why(q) : ''); }
        else { b.classList.add('no'); b.disabled = true; const left = btns.filter(x => !x.disabled);
          const reveal = tries >= 1 || left.length === 1 || q.t === 'tf';
          if (reveal) { left.forEach(x => { if (x.textContent === right) x.classList.add('ok'); x.disabled = true; }); }
          bad(reveal, esc(right)); } }; });
      if (q.t === 'listen') { const pl = panel.querySelector('.play'); pl.onclick = () => say(q.say, .8); setTimeout(() => say(q.say, .8), 300); }
    }
    if (q.t === 'gap') {
      const inp = panel.querySelector('input'), go = panel.querySelector('#chk');
      panel.querySelectorAll('.keys button').forEach(b => b.onclick = () => { inp.setRangeText(b.textContent, inp.selectionStart, inp.selectionEnd, 'end'); inp.focus(); });
      const test = () => { if (solved || !inp.value.trim()) return;
        if (q.a.some(a => norm(a) === norm(inp.value))) { inp.disabled = true; go.disabled = true; panel.querySelector('.qtext').innerHTML = q.q.replace('___', `<mark>${esc(inp.value.trim())}</mark>`); good(); }
        else { const reveal = tries >= 1; bad(reveal, esc(q.a[0])); if (reveal) { inp.disabled = true; go.disabled = true; } else inp.select(); } };
      go.onclick = test; inp.onkeydown = e => { if (e.key === 'Enter') test(); }; inp.focus();
    }
    if (q.t === 'order') {
      const parts = q.parts || q.w.split(' '), target = parts.join('|');
      let bank = shuf(parts); for (let t = 0; t < 20 && bank.join('|') === target; t++) bank = shuf(parts);
      let ans = []; const box = panel.querySelector('.ord'), bk = panel.querySelector('.bank'), go = panel.querySelector('#chk'), rs = panel.querySelector('#rst');
      const draw = () => { box.innerHTML = ans.map((w, j) => `<button class="tok" data-a="${j}">${esc(w)}</button>`).join('') || '<span class="muted">Tippe die Teile in der richtigen Reihenfolge an · tap the parts in order</span>';
        bk.innerHTML = bank.map((w, j) => `<button class="tok" data-b="${j}">${esc(w)}</button>`).join(''); go.disabled = bank.length > 0; };
      draw();
      panel.querySelector('.ordwrap').onclick = e => { const t = e.target.closest('.tok'); if (!t || solved) return; box.classList.remove('no');
        if (t.dataset.b != null) ans.push(bank.splice(+t.dataset.b, 1)[0]); else bank.push(ans.splice(+t.dataset.a, 1)[0]); draw(); };
      rs.onclick = () => { if (solved) return; bank = shuf(parts); ans = []; box.classList.remove('no'); draw(); };
      go.onclick = () => { if (solved || bank.length) return;
        if (ans.join('|') === target) { box.classList.add('ok'); go.disabled = rs.disabled = true; solved = true; good(); say(parts.join(' ')); }
        else { box.classList.remove('no'); void box.offsetWidth; box.classList.add('no'); const reveal = tries >= 1; bad(reveal, esc(parts.join(q.parts ? ' → ' : ' ')));
          if (reveal) { go.disabled = rs.disabled = true; } } };
    }
    if (q.t === 'match') {
      const L2 = panel.querySelectorAll('.mt[data-l]'), R2 = panel.querySelectorAll('.mt[data-r]'); let sel = null, left = q.pairs.length, miss = 0;
      L2.forEach(b => b.onclick = () => { L2.forEach(x => x.classList.remove('sel')); b.classList.add('sel'); sel = b; say(b.textContent); });
      R2.forEach(b => b.onclick = () => { if (!sel) { fb.className = 'fb show no'; fb.innerHTML = 'Tippe zuerst ein deutsches Wort an. · First tap a German word.'; return; }
        if (sel.dataset.l === b.dataset.r) { sel.classList.replace('sel', 'done'); b.classList.add('done'); sel = null; fb.className = 'fb';
          if (!--left) { if (!miss) score++; solved = true; fb.className = 'fb show ok'; fb.innerHTML = miss ? `✓ Fertig! (${miss} Fehler)` : '✓ Alles richtig!'; nx.hidden = false; nx.focus(); } }
        else { miss++; if (miss === 1) remember(q); [sel, b].forEach(x => { x.classList.remove('no'); void x.offsetWidth; x.classList.add('no'); });
          fb.className = 'fb show no'; fb.innerHTML = `✗ „${esc(sel.textContent)}“ heißt nicht „${esc(b.textContent)}“. Versuch es noch einmal!`; } });
    }
  }
  function fill(t, r) { const parts = String(r).split(' … '); let i = 0; return t.replace(/___/g, () => parts[i++] || ''); }
  function body(q) {
    const txt = q.q ? `<p class="qtext">${q.t === 'gap' || q.t === 'mc' ? q.q.replace(/___/g, '<span class="gap">…</span>') : q.q}</p>` : '';
    if (q.t === 'mc' || q.t === 'tf') { const n2 = q.t === 'tf' ? 2 : q.o.length, long = q.t !== 'tf' && q.o.some(x => x.length > 24);
      return `${q.t === 'tf' ? '<span class="from">Richtig oder falsch?</span>' : ''}${txt}<div class="opts ${long ? 'one' : ''}">${'<button class="opt"></button>'.repeat(n2)}</div>`; }
    if (q.t === 'listen') return `${txt}<button class="play" aria-label="Noch einmal anhören · play again">▶</button><div class="opts">${'<button class="opt"></button>'.repeat(q.o.length)}</div>`;
    if (q.t === 'gap') return `${txt}<div class="gapin"><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Deine Antwort · your answer"><button class="b go" id="chk">Prüfen · check</button></div><div class="keys" aria-label="Sonderzeichen">${['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'].map(c => `<button type="button">${c}</button>`).join('')}</div>`;
    if (q.t === 'order') return `<p class="qtext">${q.parts ? 'Ordne den Dialog! · Put the dialogue in order.' : 'Ordne zu! · Build the sentence.'}</p><div class="ordwrap" style="display:grid;gap:12px"><div class="ord ${q.parts ? 'parts' : ''}"></div><div class="bank ${q.parts ? 'parts' : ''}"></div></div><div class="row end"><button class="b" id="rst">↺ Neu mischen</button><button class="b go" id="chk">Prüfen · check</button></div>`;
    if (q.t === 'match') { const r = shuf(q.pairs.map((p, j) => [j, p[1]]));
      return `<p class="qtext">Verbinde! · Match the German words with their meaning.</p><div class="match"><div class="col">${q.pairs.map((p, j) => `<button class="mt" data-l="${j}">${esc(p[0])}</button>`).join('')}</div><div class="col">${r.map(([j, t]) => `<button class="mt" data-r="${j}">${esc(t)}</button>`).join('')}</div></div>`; }
    return txt;
  }
  show();
}

route();
})();
