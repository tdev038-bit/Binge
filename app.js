// Hinge‑ish demo: all local, zero backend
const $ = (s, r=document)=> r.querySelector(s);
const $$ = (s, r=document)=> Array.from(r.querySelectorAll(s));

const KEYS = {
  ME: 'hingeish.me',
  LIKES: 'hingeish.likes',
  PASSES: 'hingeish.passes',
  SUPER: 'hingeish.super',
  MATCHES: 'hingeish.matches',
  CHAT: 'hingeish.chat'
};

const state = {
  profiles: [],
  index: 0,
  lastAction: null, // {type:'like'|'pass'|'super', id}
  currentChat: null
};

async function loadProfiles() {
  const res = await fetch('data/profiles.json', {cache:'no-store'});
  state.profiles = await res.json();
}

function lsGet(key, def) { try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; } }
function lsSet(key, val) { localStorage.setItem(key, JSON.stringify(val)); }

function setView(name) {
  $$('.tab').forEach(t=>{
    const on = t.dataset.view===name;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', on);
  });
  $$('.view').forEach(v=> v.classList.remove('active'));
  $('#view-'+name).classList.add('active');
  if (name==='matches') renderMatches();
  if (name==='chat') renderThreads();
}

function renderCard(p) {
  const el = document.createElement('div');
  el.className = 'card';
  el.dataset.id = p.id;

  const dots = p.photos.map((_,i)=>`<div class="dot ${i===0?'active':''}"></div>`).join('');
  el.innerHTML = `
    <div class="photos">
      <img src="${p.photos[0]}" alt="${p.name}">
      <div class="dots">${dots}</div>
    </div>
    <div class="meta">
      <div>
        <div class="name">${p.name}, ${p.age}</div>
        <div class="sub">${p.city}</div>
      </div>
      <button class="btn pill" data-open>View</button>
    </div>
  `;

  // Photo tap cycles
  let idx = 0;
  el.querySelector('img').addEventListener('click', ()=>{
    idx = (idx+1)%p.photos.length;
    el.querySelector('img').src = p.photos[idx];
    const ds = el.querySelectorAll('.dot'); ds.forEach((d,i)=> d.classList.toggle('active', i===idx));
  });

  // Open details
  el.querySelector('[data-open]').addEventListener('click', ()=> openProfile(p));

  addSwipeHandlers(el);
  return el;
}

function addSwipeHandlers(card) {
  let startX=0, curX=0, dragging=false;
  const onStart = (x)=>{ dragging=true; startX=x; curX=x; card.style.transition='none'; };
  const onMove = (x)=>{ if(!dragging) return; curX=x; const dx=x-startX; card.style.transform=`translateX(${dx}px) rotate(${dx/20}deg)`; card.style.opacity=String(1-Math.min(Math.abs(dx)/280,.4)); };
  const onEnd = ()=>{
    if(!dragging) return; dragging=false; const dx=curX-startX;
    if (dx>100) like(card,'like'); else if (dx<-100) pass(card); else { card.style.transition='transform .18s ease, opacity .18s ease'; card.style.transform=''; card.style.opacity='1'; }
  };
  card.addEventListener('touchstart', e=> onStart(e.touches[0].clientX), {passive:true});
  card.addEventListener('touchmove', e=> onMove(e.touches[0].clientX), {passive:true});
  card.addEventListener('touchend', onEnd);
  card.addEventListener('mousedown', e=> onStart(e.clientX));
  window.addEventListener('mousemove', e=> onMove(e.clientX));
  window.addEventListener('mouseup', onEnd);
}

function like(card, type='like') {
  const id = card.dataset.id;
  const key = type==='super' ? KEYS.SUPER : KEYS.LIKES;
  const arr = new Set(lsGet(key, [])); arr.add(id); lsSet(key, Array.from(arr));
  state.lastAction = {type, id};
  maybeMatch(id, type==='super');
  removeCard(card);
}
function pass(card) {
  const id = card.dataset.id;
  const arr = new Set(lsGet(KEYS.PASSES, [])); arr.add(id); lsSet(KEYS.PASSES, Array.from(arr));
  state.lastAction = {type:'pass', id};
  removeCard(card);
}
function removeCard(card) {
  card.style.transition='transform .25s ease, opacity .25s ease'; card.style.transform='translateX(120vw) rotate(20deg)'; card.style.opacity='0';
  setTimeout(()=>{ card.remove(); nextCard(); }, 220);
}

function rewind() {
  const a = state.lastAction; if (!a) { alert('Nothing to rewind'); return; }
  // remove from respective list
  const key = a.type==='pass'?KEYS.PASSES:(a.type==='super'?KEYS.SUPER:KEYS.LIKES);
  const arr = new Set(lsGet(key, [])); arr.delete(a.id); lsSet(key, Array.from(arr));
  // push profile back one step
  const i = state.profiles.findIndex(p=> String(p.id)===String(a.id));
  if (i>=0) state.index = Math.min(state.index, i);
  state.lastAction = null;
  nextCard(true);
}

function maybeMatch(id, force=false) {
  const p = state.profiles.find(x=> String(x.id)===String(id));
  if (!p) return;
  const matches = new Set(lsGet(KEYS.MATCHES, []));
  if (force || p.likesYou) {
    matches.add(String(id));
    lsSet(KEYS.MATCHES, Array.from(matches));
    alert(`It's a match with ${p.name}! 🎉`);
  }
  renderMatches();
}

function nextCard(keepExisting=false) {
  const stack = $('#card-stack');
  if (!keepExisting) {
    while (stack.children.length < 3 && state.index < state.profiles.length) {
      const p = state.profiles[state.index++];
      stack.prepend(renderCard(p));
    }
  } else {
    // re-render top card
    if (state.index < state.profiles.length) {
      stack.prepend(renderCard(state.profiles[state.index++]));
    }
  }
  if (state.index >= state.profiles.length && stack.children.length===0) {
    stack.innerHTML = '<p class="muted" style="text-align:center;margin-top:24px">No more profiles. Adjust filters or reset.</p>';
  }
}

function applyFilters() {
  const city = $('#f-city').value.trim().toLowerCase();
  const min = parseInt($('#f-min').value||'18',10);
  const max = parseInt($('#f-max').value||'99',10);
  const all = state._allProfiles || state.profiles;
  state._allProfiles = all;
  state.profiles = all.filter(p=> (!city || p.city.toLowerCase().includes(city)) && p.age>=min && p.age<=max);
  state.index = 0;
  $('#card-stack').innerHTML='';
  nextCard();
}

function resetFilters() {
  if (state._allProfiles) { state.profiles = state._allProfiles; state.index = 0; $('#card-stack').innerHTML=''; nextCard(); }
  $('#f-city').value=''; $('#f-min').value=''; $('#f-max').value='';
}

function renderMatches() {
  const list = $('#matches-list'); list.innerHTML='';
  const matchIds = new Set(lsGet(KEYS.MATCHES, []));
  const items = state.profiles.filter(p=> matchIds.has(String(p.id)));
  if (!items.length) { list.innerHTML = '<li class="muted">No matches yet — keep swiping!</li>'; return; }
  items.forEach(p=> {
    const li = document.createElement('li');
    li.innerHTML = `<img src="${p.photos[0]}" alt="${p.name}"><div><div><strong>${p.name}</strong> • ${p.city}</div><div class="muted">${p.age} • Match</div></div><button class="btn" style="margin-left:auto" data-chat="${p.id}">Open chat</button>`;
    li.querySelector('[data-chat]').addEventListener('click', ()=> { setView('chat'); openThread(p.id); });
    list.appendChild(li);
  });
}

function renderThreads() {
  const wrap = $('#chat-threads'); if (!wrap) return;
  wrap.innerHTML='';
  const matchIds = new Set(lsGet(KEYS.MATCHES, []));
  const items = state.profiles.filter(p=> matchIds.has(String(p.id)));
  items.forEach(p=> {
    const d = document.createElement('div'); d.className='thread'; d.textContent = `${p.name} • ${p.city}`;
    d.addEventListener('click', ()=> openThread(p.id));
    if (String(state.currentChat)===String(p.id)) d.classList.add('active');
    wrap.appendChild(d);
  });
  if (!items.length) wrap.innerHTML = '<div class="thread muted">No matches</div>';
}

function openThread(id) {
  state.currentChat = id; renderThreads();
  const p = state.profiles.find(x=> String(x.id)===String(id));
  const his = $('#chat-history'); his.innerHTML='';
  const key = `${KEYS.CHAT}.${id}`;
  const msgs = lsGet(key, []);
  msgs.forEach(m=> appendMsg(m.text, m.me));
  // greet if empty
  if (!msgs.length) {
    const greet = {text:`Hey, it's ${p.name}! 😊`, me:false};
    msgs.push(greet); lsSet(key, msgs); appendMsg(greet.text, false);
  }
  $('#chat-form').onsubmit = (e)=>{
    e.preventDefault();
    const val = $('#chat-input').value.trim();
    if (!val) return;
    msgs.push({text:val, me:true}); lsSet(key, msgs); appendMsg(val, true);
    $('#chat-input').value='';
  };
}

function appendMsg(text, me) {
  const d = document.createElement('div'); d.className = 'msg'+(me?' me':'');
  d.innerHTML = `<div class="bubble">${text}</div>`;
  $('#chat-history').appendChild(d);
  $('#chat-history').scrollTop = $('#chat-history').scrollHeight;
}

// Modal
function openProfile(p) {
  const c = $('#modal-content');
  c.innerHTML = `
    <div class="head"><img src="${p.photos[0]}" alt="${p.name}" style="width:48px;height:48px;border-radius:10px;object-fit:cover"><div><strong>${p.name}, ${p.age}</strong><div class="muted">${p.city}</div></div></div>
    <div class="body">
      <div class="prompt"><strong>Bio</strong><div>${p.bio||'—'}</div></div>
      ${p.prompts.map(pr=> `<div class="prompt"><strong>${pr.q}</strong><div>${pr.a}</div></div>`).join('')}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
        <button class="btn" id="m-like">❤ Like</button>
        <button class="btn" id="m-super">★ Super Like</button>
        <button class="btn subtle" id="m-pass">✖ Pass</button>
      </div>
    </div>
  `;
  const dlg = $('#modal'); dlg.showModal();
  $('#modal-close').onclick = ()=> dlg.close();
  $('#m-like').onclick = ()=> { like(findCard(p.id)); dlg.close(); };
  $('#m-super').onclick = ()=> { like(findCard(p.id), 'super'); dlg.close(); };
  $('#m-pass').onclick = ()=> { pass(findCard(p.id)); dlg.close(); };
}
function findCard(id){ return $(`#card-stack .card[data-id="${id}"]`) || null; }

function bindUI() {
  // tabs
  $$('.tab').forEach(t=> t.addEventListener('click', ()=> setView(t.dataset.view)));
  // actions
  $('#btn-like').addEventListener('click', ()=> { const c=$('#card-stack .card'); if(c) like(c,'like'); });
  $('#btn-pass').addEventListener('click', ()=> { const c=$('#card-stack .card'); if(c) pass(c); });
  $('#btn-super').addEventListener('click', ()=> { const c=$('#card-stack .card'); if(c) like(c,'super'); });
  $('#btn-rewind').addEventListener('click', rewind);
  // filters
  $('#f-apply').addEventListener('click', applyFilters);
  $('#f-reset').addEventListener('click', resetFilters);
  // me form
  const me = lsGet(KEYS.ME, {});
  $('#me-name').value = me.name||''; $('#me-age').value = me.age||''; $('#me-city').value = me.city||''; $('#me-bio').value = me.bio||''; $('#me-photo').value = me.photo||'';
  $('#me-form').addEventListener('submit', e=>{
    e.preventDefault();
    const data = { name:$('#me-name').value.trim(), age:parseInt($('#me-age').value||'0',10), city:$('#me-city').value.trim(), bio:$('#me-bio').value.trim(), photo:$('#me-photo').value.trim()||'assets/placeholder.jpg' };
    lsSet(KEYS.ME, data); alert('Profile saved locally.');
  });
  $('#reset').addEventListener('click', (e)=>{ e.preventDefault(); if(confirm('Reset local demo data?')) { Object.values(KEYS).forEach(k=> localStorage.removeItem(k)); location.reload(); } });
}

async function init() {
  bindUI();
  await loadProfiles();
  applyFilters(); // initial paint
  nextCard();
}
init();
