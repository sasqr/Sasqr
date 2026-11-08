// app.js — логика интерфейса. Firebase импортируется из ./firebase.js
import { F, Au } from './firebase.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const hm = ts => new Date(ts).toLocaleTimeString('ru-RU', { hour:'2-digit', minute:'2-digit' });
const FAV = { id:'fav', title:'Избранное', members:[] };
const FONTS = {
  manrope:['Manrope','"Manrope","Segoe UI",system-ui,sans-serif'],
  nunito:['Nunito','"Nunito","Trebuchet MS",sans-serif'],
  lora:['Lora','"Lora",Georgia,serif'],
  mono:['Mono','"JetBrains Mono",ui-monospace,monospace']
};
const THEMES = { auto:'Авто', light:'Светлая', dark:'Тёмная' };
const BGS = { ice:['Лёд','#7cc4ff'], sunset:['Закат','#ff9a8b'], forest:['Лес','#6fd6a0'] };

let me=null, chats=[], favs=[], cur=null, unsubMsgs=null, subs=[], msgs=[], profs={},
    mode='up', lastKey='', lastN=0, registering=false;
let S = { font:'manrope', size:16, theme:'auto', bg:'ice' };

const colorOf = u => { let h=0; for (const c of String(u)) h=(h*31+c.charCodeAt(0))%360; return `hsl(${h} 55% 45%)`; };
const P = (...a) => F.doc(...a);
const C = (...a) => F.collection(...a);

/* ---------- ripple + toast ---------- */
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2;
  const sp = document.createElement('span');
  sp.className = 'ripple';
  sp.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX-r.left-s/2}px;top:${e.clientY-r.top-s/2}px`;
  b.appendChild(sp);
  setTimeout(() => sp.remove(), 700);
});
let tt;
function toast(t) {
  const e = $('toast');
  e.textContent = t; e.classList.add('on');
  clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2800);
}

/* ---------- настройки оформления ---------- */
function applyS() {
  const r = document.documentElement;
  r.style.setProperty('--font', (FONTS[S.font] || FONTS.manrope)[1]);
  r.style.setProperty('--fs', S.size + 'px');
  if (S.theme === 'auto') r.removeAttribute('data-theme'); else r.dataset.theme = S.theme;
  r.dataset.bg = S.bg;
  const chip = (k,v,label,on,extra) => `<button class="chip ${on?'on':''}" data-k="${k}" data-v="${v}" ${extra||''}>${label}</button>`;
  $('o-font').innerHTML  = Object.entries(FONTS).map(([v,f]) => chip('font',v,f[0],S.font===v,`style="font-family:${f[1].replace(/"/g,"'")}"`)).join('');
  $('o-theme').innerHTML = Object.entries(THEMES).map(([v,l]) => chip('theme',v,l,S.theme===v)).join('');
  $('o-bg').innerHTML    = Object.entries(BGS).map(([v,b]) => chip('bg',v,`<span class="dot" style="background:${b[1]}"></span>${b[0]}`,S.bg===v)).join('');
  $('sz').value = S.size; $('szv').textContent = S.size + ' px';
}
async function saveS() {
  applyS();
  if (me) try { await F.setDoc(P('users', me.id, 'prefs', 'settings'), { ...S }); } catch {}
}
$('settings').addEventListener('click', e => {
  const c = e.target.closest('.chip[data-k]');
  if (c) { S[c.dataset.k] = c.dataset.v; saveS(); }
  else if (e.target === $('settings')) $('settings').classList.remove('on');
});
$('sz').addEventListener('input', () => { S.size = +$('sz').value; saveS(); });
$('gear').addEventListener('click', () => {
  $('mecard').innerHTML = me ? avatar(me) + `<b>${esc(me.name)}</b><span>@${esc(me.username)}</span>` : '';
  $('settings').classList.add('on');
});
$('xset').addEventListener('click', () => $('settings').classList.remove('on'));

/* ---------- аватары ---------- */
function avatar(p, fallback) {
  const n = (p && p.name) || fallback || '?';
  return `<div class="av" style="background:${(p && p.color) || '#0a84a8'}">${esc(n.trim()[0] || '?').toUpperCase()}</div>`;
}
const star = '<div class="av star" style="background:linear-gradient(145deg,#ffd27a,#ff9a4a)"><svg class="i big" aria-hidden="true"><use href="#i-star"/></svg></div>';

/* ---------- диалог подтверждения ---------- */
function ask({ title, text, ok, pass, validate }) {
  return new Promise(res => {
    $('d-t').textContent = title; $('d-p').textContent = text;
    $('d-ok').textContent = ok; $('d-ok').disabled = false;
    const inp = $('d-in');
    inp.style.display = pass ? '' : 'none';
    inp.value = ''; $('d-err').textContent = '';
    $('dlg').classList.add('on');
    if (pass) setTimeout(() => inp.focus(), 80);
    const ac = new AbortController(), o = { signal: ac.signal };
    const done = v => { ac.abort(); $('dlg').classList.remove('on'); res(v); };
    $('d-no').addEventListener('click', () => done(null), o);
    $('d-ok').addEventListener('click', async () => {
      if (validate) {
        $('d-ok').disabled = true;
        const er = await validate(inp.value);
        $('d-ok').disabled = false;
        if (er) { $('d-err').textContent = er; return; }
      }
      done({ value: inp.value });
    }, o);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') $('d-ok').click(); }, o);
  });
}

/* ---------- экран входа ---------- */
function showView(v) { ['welcome','form'].forEach(n => $('v-'+n).classList.toggle('on', n === v)); }
function setMode(m) {
  mode = m; const up = m === 'up';
  $('a-title').textContent = up ? 'Создайте аккаунт' : 'С возвращением';
  $('a-sub').textContent   = up ? 'Придумайте логин и пароль' : 'Войдите в свой аккаунт';
  $('a-name').style.display = up ? '' : 'none';
  $('a-pass').autocomplete = up ? 'new-password' : 'current-password';
  $('a-go').textContent = up ? 'Создать аккаунт' : 'Войти';
  $('a-switch').textContent = up ? 'Не в первый раз? Войти' : 'Нет аккаунта? Зарегистрироваться';
  $('a-err').textContent = '';
}
$('go-start').addEventListener('click', () => { setMode('up'); showView('form'); });
$('a-back').addEventListener('click', () => showView('welcome'));
$('a-switch').addEventListener('click', () => { setMode(mode === 'up' ? 'in' : 'up'); showView('form'); });

const err = t => { $('a-err').textContent = t; $('w-err').textContent = t; };
const mail = u => u + '@sasqr.app';

function authErr(e) {
  const c = e.code || '';
  if (c === 'auth/email-already-in-use') return 'Этот логин уже занят';
  if (['auth/invalid-credential','auth/wrong-password','auth/user-not-found','auth/invalid-login-credentials'].includes(c)) return 'Неверный логин или пароль';
  if (c === 'auth/operation-not-allowed' || c === 'auth/configuration-not-found') return 'Вход по логину и паролю сейчас недоступен';
  if (c === 'auth/too-many-requests') return 'Слишком много попыток. Подождите немного';
  if (c === 'auth/network-request-failed') return 'Нет связи с интернетом';
  if (c === 'permission-denied' || c === 'firestore/permission-denied') return 'Нет доступа к данным';
  return 'Что-то пошло не так. Попробуйте ещё раз';
}

$('a-go').addEventListener('click', async () => {
  const u = $('a-user').value.trim().toLowerCase(), pw = $('a-pass').value;
  if (!/^[a-z0-9_]{3,20}$/.test(u)) { err('Логин: 3–20 символов, a–z, 0–9 и _'); return; }
  if (pw.length < 6) { err('Пароль должен быть не короче 6 символов'); return; }
  $('a-go').disabled = true;
  try {
    if (mode === 'up') {
      registering = true;
      const cr = await Au.createUser(mail(u), pw);
      const d = { username: u, name: $('a-name').value.trim().slice(0,40) || u, created: Date.now() };
      await F.setDoc(P('users', cr.user.uid), d);
      enter(cr.user.uid, d);
    } else {
      await Au.signIn(mail(u), pw);
    }
  } catch (e) { err(authErr(e)); }
  finally { registering = false; $('a-go').disabled = false; }
});
$('a-pass').addEventListener('keydown', e => { if (e.key === 'Enter') $('a-go').click(); });

function enter(uid, d) {
  if (me && me.id === uid) return;
  me = { id: uid, username: d.username, name: d.name, color: colorOf(uid) };
  profs[uid] = me;
  $('a-pass').value = ''; err(''); $('auth').classList.remove('on');
  subscribe(); renderList(); toast('Добро пожаловать, ' + d.name + '!');
}
function uiLogout() {
  subs.forEach(f => f()); subs = [];
  if (unsubMsgs) { unsubMsgs(); unsubMsgs = null; }
  me = null; chats = []; favs = []; cur = null; msgs = []; lastKey = '';
  S = { font:'manrope', size:16, theme:'auto', bg:'ice' }; applyS();
  $('app').classList.remove('open'); $('settings').classList.remove('on');
  $('hname').textContent = ''; $('hav').innerHTML = ''; $('t').disabled = true;
  $('msgs').innerHTML = '<div class="empty">Выберите чат слева или найдите человека кнопкой «+»</div>';
  $('list').innerHTML = ''; setMode('up'); showView('welcome'); $('auth').classList.add('on');
}
$('logout').addEventListener('click', async () => {
  const r = await ask({ title:'Выйти из аккаунта?', text:'Чтобы вернуться, понадобятся логин и пароль.', ok:'Выйти' });
  if (r) await Au.signOut();
});
$('delacc').addEventListener('click', async () => {
  const r = await ask({
    title:'Удалить аккаунт?',
    text:'Будут удалены ваши чаты, избранное и настройки. Введите пароль для подтверждения.',
    ok:'Удалить', pass:true,
    validate: async pw => {
      if (!pw) return 'Введите пароль';
      try {
        await Au.reauth(Au.auth.currentUser, Au.EmailAuthProvider.credential(Au.auth.currentUser.email, pw));
      } catch { return 'Неверный пароль'; }
    }
  });
  if (!r) return;
  const uid = me.id;
  try {
    for (const c of chats) {
      const ms = await F.getDocs(C('chats', c.id, 'messages'));
      for (const m of ms.docs) if (m.data().from === uid) await F.deleteDoc(m.ref);
      await F.deleteDoc(P('chats', c.id));
    }
    for (const sub of ['favs','prefs']) {
      const s = await F.getDocs(C('users', uid, sub));
      for (const d of s.docs) await F.deleteDoc(d.ref);
    }
    await F.deleteDoc(P('users', uid));
    await Au.deleteUser(Au.auth.currentUser);
    toast('Аккаунт удалён');
  } catch { toast('Не удалось удалить аккаунт'); }
});

/* ---------- чаты ---------- */
async function loadProfs(ids) {
  const need = [...new Set(ids)].filter(i => i && !profs[i]);
  await Promise.all(need.map(async i => {
    try {
      const s = await F.getDoc(P('users', i));
      const d = s.exists() ? s.data() : null;
      profs[i] = { id:i, username:d ? d.username : '', name:d ? d.name : 'Удалённый аккаунт', color: colorOf(i) };
    } catch {}
  }));
}
const other   = c => c.members.find(i => i !== me.id);
const nameOf  = id => (profs[id] && profs[id].name) || 'Пользователь';
const titleOf = c => c.id === 'fav' ? c.title : nameOf(other(c));

function renderList() {
  if (!me) { $('list').innerHTML = ''; return; }
  const fl = favs[favs.length - 1];
  const items = [`<button class="chat ${cur&&cur.id==='fav'?'on':''}" data-id="fav">${star}<div class="ci"><div class="n"><span>Избранное</span><small>${fl ? hm(fl.ts) : ''}</small></div><div class="l">${esc(fl ? fl.text : 'Заметки только для вас')}</div></div></button>`];
  chats.forEach(c => items.push(`<button class="chat ${cur&&cur.id===c.id?'on':''}" data-id="${esc(c.id)}">${avatar(profs[other(c)], titleOf(c))}<div class="ci"><div class="n"><span>${esc(titleOf(c))}</span><small>${c.updatedAt && c.last ? hm(c.updatedAt) : ''}</small></div><div class="l">${esc(c.last || 'Нет сообщений')}</div></div></button>`));
  $('list').innerHTML = items.join('') + (chats.length ? '' : '<div class="empty">Чатов пока нет. Нажмите «+» и найдите человека.</div>');
}
function renderMsgs() {
  if (!msgs.length) {
    lastKey = cur.id; lastN = 0;
    $('msgs').innerHTML = '<div class="empty">' + (cur.id === 'fav' ? 'Сохраняйте сюда заметки и ссылки.' : 'Сообщений пока нет. Напишите первое.') + '</div>';
    return;
  }
  const from = lastKey === cur.id ? lastN : msgs.length;
  $('msgs').innerHTML = msgs.map((m, i) => `<div class="m ${m.from===me.id?'me':'them'} ${i>=from?'new':''}">${esc(m.text)}<div class="mf">${m.from===me.id&&m.id?`<button class="del" data-id="${esc(m.id)}" aria-label="Удалить"><svg class="i"><use href="#i-trash"/></svg></button>`:''}<time>${hm(m.ts)}</time></div></div>`).join('');
  lastKey = cur.id; lastN = msgs.length; $('msgs').scrollTop = 1e9;
}
const favMsgs = () => favs.map(f => ({ from: me.id, text: f.text, ts: f.ts, id: f.id }));

function openChat(c) {
  cur = c; $('app').classList.add('open'); $('t').disabled = false;
  $('hname').textContent = titleOf(c);
  $('hav').innerHTML = c.id === 'fav' ? star : avatar(profs[other(c)], titleOf(c));
  if (unsubMsgs) { unsubMsgs(); unsubMsgs = null; }
  renderList(); lastKey = '';
  if (c.id === 'fav') { msgs = favMsgs(); renderMsgs(); return; }
  msgs = []; renderMsgs();
  unsubMsgs = F.onSnapshot(
    F.query(C('chats', c.id, 'messages'), F.orderBy('ts'), F.limit(200)),
    s => { msgs = s.docs.map(d => ({ ...d.data(), id: d.id })); renderMsgs(); },
    () => { $('msgs').innerHTML = '<div class="empty">Не удалось загрузить сообщения.</div>'; }
  );
}
$('list').addEventListener('click', e => {
  const b = e.target.closest('.chat'); if (!b) return;
  openChat(b.dataset.id === 'fav' ? FAV : chats.find(c => c.id === b.dataset.id));
});
$('back').addEventListener('click', () => $('app').classList.remove('open'));

$('msgs').addEventListener('click', async e => {
  const b = e.target.closest('.del'); if (!b || !cur) return;
  const id = b.dataset.id;
  const r = await ask({ title:'Удалить сообщение?', text: cur.id === 'fav' ? 'Заметка будет удалена.' : 'Сообщение исчезнет и у собеседника.', ok:'Удалить' });
  if (!r) return;
  try {
    if (cur.id === 'fav') await F.deleteDoc(P('users', me.id, 'favs', id));
    else {
      await F.deleteDoc(P('chats', cur.id, 'messages', id));
      const rest = msgs.filter(m => m.id !== id), l = rest[rest.length - 1];
      await F.setDoc(P('chats', cur.id), { last: l ? l.text : '', updatedAt: l ? l.ts : Date.now() }, { merge: true });
    }
    toast('Сообщение удалено');
  } catch { toast('Не удалось удалить сообщение'); }
});

$('f').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('t').value.trim(); if (!v || !cur) return;
  $('t').value = ''; const ts = Date.now();
  try {
    if (cur.id === 'fav') { await F.addDoc(C('users', me.id, 'favs'), { text: v, ts }); return; }
    await F.addDoc(C('chats', cur.id, 'messages'), { from: me.id, text: v, ts });
    await F.setDoc(P('chats', cur.id), { members: cur.members, last: v, updatedAt: ts }, { merge: true });
  } catch { $('t').value = v; toast('Сообщение не отправлено. Проверьте соединение'); }
});

$('add').addEventListener('click', () => { $('search').classList.add('on'); $('q').value = ''; $('q').focus(); find(''); });
$('sclose').addEventListener('click', () => $('search').classList.remove('on'));
let tmr;
$('q').addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => find($('q').value), 250); });
async function find(q) {
  q = q.trim().toLowerCase().replace(/^@/, '');
  let r = [];
  try {
    const s = await F.getDocs(F.query(C('users'), F.limit(300)));
    r = s.docs.filter(d => d.id !== me.id)
      .map(d => ({ id: d.id, username: d.data().username, name: d.data().name, color: colorOf(d.id) }))
      .filter(p => !q || p.username.includes(q) || p.name.toLowerCase().includes(q));
    r.forEach(p => profs[p.id] = p);
  } catch {}
  $('found').innerHTML = r.length
    ? r.map(p => `<button class="chat" data-id="${esc(p.id)}">${avatar(p)}<div class="ci"><div class="n"><span>${esc(p.name)}</span></div><div class="l">@${esc(p.username)}</div></div></button>`).join('')
    : '<div class="empty">Никого не найдено.</div>';
}
$('found').addEventListener('click', async e => {
  const b = e.target.closest('.chat'); if (!b) return;
  const pid = b.dataset.id, id = [me.id, pid].sort().join('_');
  let c = chats.find(x => x.id === id);
  if (!c) {
    c = { id, members: [me.id, pid].sort(), last: '', updatedAt: Date.now() };
    try { await F.setDoc(P('chats', id), { members: c.members }, { merge: true }); }
    catch { toast('Не удалось создать чат'); return; }
  }
  $('search').classList.remove('on');
  openChat(c);
});
$('search').addEventListener('click', e => { if (e.target === $('search')) $('search').classList.remove('on'); });

function subscribe() {
  subs.push(F.onSnapshot(C('users', me.id, 'favs'), s => {
    favs = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.ts - b.ts);
    renderList();
    if (cur && cur.id === 'fav') { msgs = favMsgs(); renderMsgs(); }
  }, () => {}));
  subs.push(F.onSnapshot(P('users', me.id, 'prefs', 'settings'), s => {
    if (s.exists()) { S = { ...S, ...s.data() }; applyS(); }
  }, () => {}));
  subs.push(F.onSnapshot(
    F.query(C('chats'), F.where('members', 'array-contains', me.id)),
    async s => {
      chats = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.updatedAt||0) - (a.updatedAt||0));
      await loadProfs(chats.map(other)); renderList();
      if (cur && cur.id !== 'fav') {
        const n = chats.find(c => c.id === cur.id);
        if (n) { cur = n; $('hname').textContent = titleOf(n); $('hav').innerHTML = avatar(profs[other(n)], titleOf(n)); }
      }
    },
    () => { $('list').innerHTML = '<div class="empty">Не удалось загрузить чаты.</div>'; }
  ));
}

/* ---------- запуск ---------- */
Au.onAuth(async u => {
  if (!u) { if (me || !$('auth').classList.contains('on')) uiLogout(); return; }
  if (registering) return;
  try {
    const s = await F.getDoc(P('users', u.uid));
    if (s.exists()) enter(u.uid, s.data());
    else enter(u.uid, { username: (u.email||'').split('@')[0], name: (u.email||'').split('@')[0] });
  } catch { err('Не удалось загрузить профиль. Попробуйте войти ещё раз'); }
});

applyS(); setMode('up');