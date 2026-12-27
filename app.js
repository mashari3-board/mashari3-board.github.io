/* مشاريعي: لوحة متابعة المشاريع
   البيانات في Firebase Firestore، والدخول برمز (Firebase Authentication).
   بدون إعدادات Firebase تعمل في «وضع التجربة» وتحفظ في المتصفح. */
(() => {
'use strict';

/* ================= أدوات ================= */
const CFG = window.BOARD_CONFIG || {};
const CONFIGURED = !!(CFG.firebase && CFG.firebase.apiKey);
if(CONFIGURED && !window.firebase){ document.getElementById('boot').textContent = 'تعذّر تحميل Firebase. تحقق من الاتصال بالإنترنت ثم أعد فتح الصفحة.'; return; }
const DEMO = !CONFIGURED;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const now = () => new Date().toISOString();
const pad = n => String(n).padStart(2, '0');
const dayStr = t => { const d = t ? new Date(t) : new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const fmt = d => { if(!d) return ''; const x = /^\d{4}-\d\d-\d\d$/.test(d) ? new Date(d + 'T12:00:00') : new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('ar-MA', {year:'numeric', month:'long', day:'numeric'}); };
const fmtShort = d => { const x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('ar-MA', {day:'numeric', month:'long'}); };
const daysSince = d => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 864e5));
const daysTxt = n => n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? `${n} أيام` : `${n} يوماً`;
const ago = d => { const n = daysSince(d); return n === 0 ? 'اليوم' : n === 1 ? 'أمس' : 'منذ ' + daysTxt(n); };
const weeksTxt = w => w === 1 ? 'أسبوع' : w === 2 ? 'أسبوعان' : w <= 10 ? `${w} أسابيع` : `${w} أسبوعاً`;

/* ================= النموذج ================= */
const STATUS = {
  idea:    {label:'فكرة',              c:'var(--s-idea)'},
  active:  {label:'في البناء',         c:'var(--s-active)'},
  running: {label:'متابعة وتطوير',     c:'var(--s-running)'},
  done:    {label:'منجز',              c:'var(--s-done)'}
};
const WORK = ['active', 'running', 'done'];
const CRIT = {
  impact: {label:'العائد إذا نجح',       w:35, opts:{5:'دخل شهري مستمر أو تحوّل كبير', 4:'دخل مباشر أو زبناء', 3:'مهارة مطلوبة أو ملف أعمال', 2:'فائدة شخصية', 1:'تجربة فقط'}},
  speed:  {label:'أول نتيجة بعد',        w:30, opts:{5:'أقل من أسبوعين', 4:'2 إلى 4 أسابيع', 3:'1 إلى 3 أشهر', 2:'3 إلى 6 أشهر', 1:'أكثر من 6 أشهر'}},
  effort: {label:'حجم العمل',            w:20, opts:{5:'أقل من 20 ساعة', 4:'20 إلى 50 ساعة', 3:'50 إلى 150 ساعة', 2:'150 إلى 300 ساعة', 1:'أكثر من 300 ساعة'}},
  cost:   {label:'التكلفة',              w:15, opts:{5:'بدون تكلفة', 4:'أقل من 1000 درهم', 3:'1000 إلى 5000 درهم', 2:'5000 إلى 20000 درهم', 1:'أكثر من 20000 درهم'}}
};
const HOURS = {5:15, 4:35, 3:100, 2:225, 1:400};
const FREQ = {day:'يومياً', week:'في الأسبوع', month:'في الشهر'};
const PERIOD_NOW = {day:'اليوم', week:'هذا الأسبوع', month:'هذا الشهر'};
const FREQ_ORDER = {day:0, week:1, month:2};
const RF_OPTS = [['week:1','مرة في الأسبوع'],['week:2','مرتين في الأسبوع'],['week:3','3 مرات في الأسبوع'],['week:5','5 مرات في الأسبوع'],['day:1','كل يوم'],['month:1','مرة في الشهر'],['month:2','مرتين في الشهر']];
const freqLabel = r => r.freq === 'day' ? (r.times > 1 ? `${r.times} مرات يومياً` : 'كل يوم') : r.times === 1 ? `مرة ${FREQ[r.freq]}` : r.times === 2 ? `مرتين ${FREQ[r.freq]}` : `${r.times} مرات ${FREQ[r.freq]}`;
const DEF_META = {maxActive:2, owner:'', mentor:'', hoursPerWeek:10};

const c5 = v => { v = Math.round(+v); return v >= 1 && v <= 5 ? v : 3; };
function norm(p){
  const tasks = (Array.isArray(p.tasks) ? p.tasks : []).map(t => typeof t === 'string' ? {text:t} : t)
    .filter(t => t && String(t.text || '').trim())
    .map((t, i) => ({id:String(t.id || 't' + i), text:String(t.text).trim(), done:!!t.done, doneAt:t.doneAt || null, createdAt:t.createdAt || null}));
  const routines = (Array.isArray(p.routines) ? p.routines : []).map(r => typeof r === 'string' ? {text:r} : r)
    .filter(r => r && String(r.text || '').trim())
    .map((r, i) => ({id:String(r.id || 'r' + i), text:String(r.text).trim(), freq:['day', 'week', 'month'].includes(r.freq) ? r.freq : 'week',
      times:Math.min(7, Math.max(1, Math.round(+r.times) || 1)), createdAt:r.createdAt || null,
      log:(Array.isArray(r.log) ? r.log : []).filter(x => !isNaN(new Date(x))).slice(-150)}));
  let status = p.status === 'paused' ? 'idea' : p.status;
  if(!STATUS[status]) status = 'idea';
  return {
    id:String(p.id || uid()), name:String(p.name || 'بدون اسم'), idea:String(p.idea || ''), doneDef:String(p.doneDef || ''),
    deadline:/^\d{4}-\d\d-\d\d$/.test(p.deadline || '') ? p.deadline : '',
    impact:c5(p.impact), speed:c5(p.speed ?? 3), effort:c5(p.effort ?? 3), cost:c5(p.cost ?? 4),
    status, focus:status === 'active' && !!p.focus, tasks, routines,
    upkeepHours:Math.max(0, Math.min(40, +p.upkeepHours || 0)),
    createdAt:p.createdAt || now(), updatedAt:p.updatedAt || p.createdAt || now(),
    startedAt:p.startedAt || null, runningSince:p.runningSince || null, doneAt:p.doneAt || null
  };
}
function periodStart(freq){ const d = new Date(); d.setHours(0, 0, 0, 0); if(freq === 'week') d.setDate(d.getDate() - (d.getDay() + 6) % 7); if(freq === 'month') d.setDate(1); return d.getTime(); }
const countNow = r => r.log.filter(x => new Date(x).getTime() >= periodStart(r.freq)).length;
const adherence = p => p.routines.length ? Math.round(p.routines.reduce((s, r) => s + Math.min(countNow(r), r.times) / r.times, 0) / p.routines.length * 100) : 0;
const progress = p => p.tasks.length ? Math.round(p.tasks.filter(t => t.done).length / p.tasks.length * 100) : 0;
const score = p => Math.round(Object.entries(CRIT).reduce((s, [k, c]) => s + c.w * ((+p[k] || 3) - 1) / 4, 0));
const lastFollow = p => p.routines.flatMap(r => r.log).sort().pop();
const weekAgo = () => Date.now() - 7 * 864e5;
const doneThisWeek = p => p.tasks.filter(t => t.done && t.doneAt && new Date(t.doneAt) >= weekAgo()).length;

/* ================= الحالة ================= */
let S = {projects:[], meta:{...DEF_META}};
let role = null, openId = null, loaded = false, drawerStale = false;
let view = (() => { try{ return localStorage.getItem('mashari3-view') || 'today'; }catch(e){ return 'today'; } })();
const isOwner = () => role === 'owner';
const byId = id => S.projects.find(p => p.id === id);
const upkeep = () => S.projects.filter(p => p.status === 'running').reduce((s, p) => s + p.upkeepHours, 0);
const freeHours = () => Math.max(1, (S.meta.hoursPerWeek || 10) - upkeep());
const estText = p => { const h = HOURS[p.effort]; return `~${h} ساعة ≈ ${weeksTxt(Math.max(1, Math.ceil(h / freeHours())))}`; };
function list(st){
  const a = S.projects.filter(p => p.status === st);
  if(st === 'idea') return a.sort((x, y) => score(y) - score(x));
  if(st === 'active') return a.sort((x, y) => (y.focus - x.focus) || (y.updatedAt || '').localeCompare(x.updatedAt || ''));
  if(st === 'running') return a.sort((x, y) => adherence(x) - adherence(y));
  return a.sort((x, y) => (y.doneAt || '').localeCompare(x.doneAt || ''));
}

/* ================= التخزين ================= */
function makeLocalStore(){
  const KEY = 'mashari3-demo';
  const seed = () => ({projects:Array.isArray(CFG.demoSeed) ? CFG.demoSeed : [], meta:{}});
  const read = () => { try{ return JSON.parse(localStorage.getItem(KEY) || 'null') || seed(); }catch(e){ return seed(); } };
  const write = d => { try{ localStorage.setItem(KEY, JSON.stringify(d)); }catch(e){} };
  let authCb = null;
  return {
    onAuth(cb){ authCb = cb; let r = null; try{ r = sessionStorage.getItem('mashari3-demo-role'); }catch(e){} cb(r); },
    async login(r){ try{ sessionStorage.setItem('mashari3-demo-role', r); }catch(e){} authCb(r); },
    async logout(){ try{ sessionStorage.removeItem('mashari3-demo-role'); }catch(e){} authCb(null); },
    subscribe(onP, onM, onErr, mentor){ const d = read(); let ps = d.projects || []; if(mentor) ps = ps.filter(p => WORK.includes(p.status)); onP(ps); onM(d.meta || {}); return () => {}; },
    async saveProject(p){ const d = read(); d.projects = (d.projects || []).filter(x => x.id !== p.id); d.projects.push(p); write(d); },
    async deleteProject(id){ const d = read(); d.projects = (d.projects || []).filter(x => x.id !== id); write(d); },
    async saveMeta(m){ const d = read(); d.meta = m; write(d); }
  };
}
function makeFireStore(){
  firebase.initializeApp(CFG.firebase);
  const auth = firebase.auth(), db = firebase.firestore();
  const ownerE = String(CFG.ownerEmail || '').toLowerCase(), mentorE = String(CFG.mentorEmail || '').toLowerCase();
  const roleOf = u => !u ? null : (u.email || '').toLowerCase() === ownerE ? 'owner' : (u.email || '').toLowerCase() === mentorE ? 'mentor' : 'unknown';
  return {
    onAuth(cb){ auth.onAuthStateChanged(u => cb(roleOf(u))); },
    login(r, code){ return auth.signInWithEmailAndPassword(r === 'owner' ? CFG.ownerEmail : CFG.mentorEmail, code); },
    logout(){ return auth.signOut(); },
    subscribe(onP, onM, onErr, mentor){
      // المنتور لا يقرأ الأفكار أصلاً (قواعد الأمان تمنعه)، لذلك نطلب له المشاريع فقط
      const q = mentor ? db.collection('projects').where('status', 'in', WORK) : db.collection('projects');
      const a = q.onSnapshot(s => onP(s.docs.map(d => ({...d.data(), id:d.id}))), onErr);
      const b = db.doc('meta/settings').onSnapshot(s => onM(s.exists ? s.data() : {}), onErr);
      return () => { a(); b(); };
    },
    saveProject(p){ return db.collection('projects').doc(p.id).set(p); },
    deleteProject(id){ return db.collection('projects').doc(id).delete(); },
    saveMeta(m){ return db.doc('meta/settings').set(m); }
  };
}
const store = DEMO ? makeLocalStore() : makeFireStore();
const failSave = e => toast(e && e.code === 'permission-denied' ? 'ليست لديك صلاحية التعديل' : 'تعذّر الحفظ. تحقق من الاتصال.');
const plain = o => JSON.parse(JSON.stringify(o));
function persist(p, activity = true){
  if(!isOwner()) return;
  if(activity) p.updatedAt = now();
  store.saveProject(plain(p)).catch(failSave);
  render();
}
function removeProject(p){
  if(!isOwner()) return;
  S.projects = S.projects.filter(x => x !== p);
  store.deleteProject(p.id).catch(failSave);
  if(openId === p.id) closeDrawer();
  render();
}
function persistMeta(){ if(!isOwner()) return; store.saveMeta(plain(S.meta)).catch(failSave); render(); }

/* ================= الدخول ================= */
let unsub = null;
store.onAuth(r => {
  $('#boot').classList.add('hidden');
  if(unsub){ unsub(); unsub = null; }
  role = r; loaded = false;
  if(!r){ showLogin(); return; }
  if(r === 'unknown'){ store.logout(); showLogin('هذا الحساب غير معرّف في config.js'); return; }
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  const allowed = isOwner() ? ['today', 'projects', 'ideas'] : ['overview'];
  if(!allowed.includes(view)) view = allowed[0];
  unsub = store.subscribe(
    ps => { S.projects = ps.map(norm); loaded = true; render(); },
    m => { S.meta = {...DEF_META, ...m}; render(); },
    err => { toast('تعذّر الوصول إلى البيانات' + (err && err.code === 'permission-denied' ? ': لا صلاحية' : '')); },
    !isOwner()
  );
  render();
});
function showLogin(msg){
  $('#app').classList.add('hidden'); $('#login').classList.remove('hidden');
  $('#loginErr').textContent = msg || '';
  $('#demoNote').classList.toggle('hidden', !DEMO);
  closeDrawer(); closeModal();
}
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const r = $('#loginForm').role.value, code = $('#code').value, btn = $('#loginBtn');
  btn.disabled = true; $('#loginErr').textContent = '';
  try{ await store.login(r, code); $('#code').value = ''; }
  catch(err){
    const c = err && err.code || '';
    $('#loginErr').textContent = /too-many/.test(c) ? 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.' : /network/.test(c) ? 'لا يوجد اتصال بالإنترنت.' : 'الرمز غير صحيح.';
  }
  btn.disabled = false;
});

/* ================= العرض العام ================= */
let toastT;
function toast(m){ const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 4200); }
function setHead(title, sub, tools = ''){ $('#vTitle').textContent = title; $('#vSub').textContent = sub || ''; $('#vTools').innerHTML = tools; }

function render(){
  if(!role || role === 'unknown') return;
  document.body.classList.toggle('is-mentor', !isOwner());
  document.body.classList.toggle('is-owner', isOwner());
  $('#mentorBar').classList.toggle('hidden', isOwner());
  $('#demoBar').classList.toggle('hidden', !DEMO || !isOwner());
  if(CFG.demoText) $('#demoBar').textContent = CFG.demoText;
  const name = isOwner() ? (S.meta.owner || 'صاحب اللوحة') : (S.meta.mentor || 'المنتور');
  $('#whoTop').textContent = name + (isOwner() ? '' : ' · منتور');
  $('#who').innerHTML = `<b>${esc(name)}</b><small>${isOwner() ? 'صاحب اللوحة' : 'منتور · قراءة فقط'}${DEMO ? ' · تجربة' : ''}</small>`;
  $$('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  if(isOwner()){
    const alerts = dueItems().length + attention().length;
    const cb = $('#cntToday'); cb.textContent = alerts; cb.classList.toggle('hidden', !alerts);
    $('#cntIdeas').textContent = list('idea').length || '';
  }
  const ae = document.activeElement, keep = ae && ae.dataset && ae.dataset.keep && $('#view').contains(ae) ? {k:ae.dataset.keep, v:ae.value} : null;
  if(!loaded){ setHead('', ''); $('#view').innerHTML = '<p class="muted">جارٍ التحميل…</p>'; }
  else ({today:renderToday, projects:renderProjects, ideas:renderIdeas, overview:renderOverview}[view] || renderToday)();
  if(keep){ const i = $(`[data-keep="${keep.k}"]`); if(i){ i.value = keep.v; i.focus(); } }
  if(openId) renderDrawer();
}
const bar = (pct, c) => `<div class="bar"${c ? ` style="--c:${c}"` : ''}><i style="width:${pct}%"></i></div>`;

/* ================= اليوم (لصاحب اللوحة فقط) ================= */
function dueItems(){
  return list('running').flatMap(p => p.routines.filter(r => countNow(r) < r.times).map(r => ({p, r})))
    .sort((a, b) => FREQ_ORDER[a.r.freq] - FREQ_ORDER[b.r.freq]);
}
function attention(){
  const out = [];
  S.projects.forEach(p => {
    if(p.status === 'active'){
      const d = daysSince(p.updatedAt);
      if(d >= 7) out.push({p, t:`لا نشاط منذ ${daysTxt(d)}`});
      if(!p.tasks.length) out.push({p, t:'بدون مهام: قسّمه إلى خطوات صغيرة'});
      else if(p.tasks.every(t => t.done)) out.push({p, t:'كل المهام منجزة: هل حان وقت المتابعة؟'});
    }
    if(p.status === 'running'){
      const last = lastFollow(p);
      if(!p.routines.length) out.push({p, t:'بدون مهام متابعة متكررة'});
      else if(!last || daysSince(last) >= 7) out.push({p, t:'لا متابعة منذ أسبوع أو أكثر'});
    }
    if(p.deadline && WORK.slice(0, 2).includes(p.status) && new Date(p.deadline + 'T23:59:59') < new Date()) out.push({p, t:`تجاوز الموعد (${fmt(p.deadline)})`, red:true});
  });
  if(list('active').length > S.meta.maxActive) out.push({p:null, t:`${list('active').length} مشاريع في البناء والحد ${S.meta.maxActive}`, red:true});
  if(upkeep() >= S.meta.hoursPerWeek) out.push({p:null, t:'ساعات المتابعة تأخذ كل وقتك الأسبوعي', red:true});
  return out;
}
const counterBtn = (p, r) => { const c = countNow(r), full = c >= r.times;
  return `<button class="counter ${full ? 'ok' : ''}" data-act="rlog" data-id="${esc(p.id)}" data-r="${esc(r.id)}" ${isOwner() ? '' : 'disabled'} aria-label="${esc(r.text)}: ${Math.min(c, r.times)} من ${r.times}" title="${full ? 'مكتمل. اضغط للتراجع' : 'سجّل مرة'}">${full ? '✓ ' : isOwner() ? '+ ' : ''}${Math.min(c, r.times)}/${r.times}</button>`; };
const emptyWork = () => `<div class="empty-state"><h2>لا يوجد مشروع تعمل عليه</h2><p>اختر فكرة من صفحة «الأفكار» وابدأ العمل عليها.</p><button class="btn primary" data-view="ideas">افتح الأفكار</button></div>`;

function renderToday(){
  setHead('اليوم', new Date().toLocaleDateString('ar-MA', {weekday:'long', day:'numeric', month:'long'}));
  const act = list('active'), running = list('running');
  if(!act.length && !running.length){ $('#view').innerHTML = S.projects.length ? emptyWork() : firstRun(); return; }
  const f = act.find(p => p.focus);
  let focusHTML = '';
  if(f){
    const pr = progress(f), open = f.tasks.filter(t => !t.done), nx = open[0];
    focusHTML = `<section class="panel focus">
      <div class="focus-head">
        <div class="focus-txt"><div class="lab">تركيزي الآن</div><button class="focus-name" data-open="${esc(f.id)}">${esc(f.name)}</button></div>
        <div class="pct">${pr}<small>%</small></div>
      </div>
      ${bar(pr)}
      <div class="sub">${f.tasks.length - open.length} من ${f.tasks.length} مهمة</div>
      ${nx ? `<label class="next"><input type="checkbox" data-toggle="${esc(f.id)}:${esc(nx.id)}"><span><small>الخطوة التالية</small>${esc(nx.text)}</span></label>
        ${open.length > 1 ? `<ul class="after">${open.slice(1, 3).map(t => `<li>${esc(t.text)}</li>`).join('')}</ul>` : ''}`
      : `<p class="next static">${f.tasks.length ? 'كل المهام منجزة. إذا انطلق المشروع، انقله إلى المتابعة.' : 'لا مهام بعد. افتح المشروع وأضف أول خطوة.'}</p>`}
    </section>`;
  } else if(act.length){
    focusHTML = `<section class="panel"><h2>اختر مشروع التركيز</h2><div class="pick">${act.map(p => `<div class="pick-row"><b>${esc(p.name)}</b><button class="btn sm" data-act="focus" data-id="${esc(p.id)}">اجعله تركيزي</button></div>`).join('')}</div></section>`;
  }
  const due = dueItems();
  let dueHTML = '';
  if(running.length){
    const groups = {};
    due.forEach(x => (groups[x.p.id] = groups[x.p.id] || {p:x.p, items:[]}).items.push(x.r));
    dueHTML = `<section class="panel"><h2>متابعة مستحقة <span class="n">${due.length}</span></h2>${due.length
      ? Object.values(groups).map(g => `<div class="grp-h">${esc(g.p.name)}</div><ul class="checks">${g.items.map(r => `<li>${counterBtn(g.p, r)}<span>${esc(r.text)} <span class="fq">${PERIOD_NOW[r.freq]}</span></span></li>`).join('')}</ul>`).join('')
      : `<p class="ok-line">${running.some(p => p.routines.length) ? 'المتابعة مكتملة للفترة الحالية.' : 'أضف مهام متكررة لمشاريع المتابعة.'}</p>`}</section>`;
  }
  const att = attention();
  const others = act.filter(p => !p.focus);
  $('#view').innerHTML = `<div class="today"><div class="c1">${focusHTML}${dueHTML}</div><div class="c2">
    ${att.length ? `<section class="panel"><h2>يحتاج انتباهك <span class="n">${att.length}</span></h2><ul class="att">${att.map(a => `<li ${a.p ? `data-open="${esc(a.p.id)}"` : ''}><span class="sev ${a.red ? 'red' : ''}"></span><span>${a.p ? `<b>${esc(a.p.name)}</b> · ` : ''}${esc(a.t)}</span></li>`).join('')}</ul></section>` : ''}
    ${others.length ? `<section class="panel"><h2>في البناء أيضاً</h2><ul class="mini-list">${others.map(p => `<li data-open="${esc(p.id)}"><span>${esc(p.name)}</span>${bar(progress(p))}<b>${progress(p)}%</b></li>`).join('')}</ul></section>` : ''}
    <section class="panel"><div class="stats">
      <div class="stat"><b>${S.projects.flatMap(p => p.tasks).filter(t => t.done && t.doneAt && new Date(t.doneAt) >= weekAgo()).length}</b><span>مهمة في آخر 7 أيام</span></div>
      <div class="stat ${upkeep() >= S.meta.hoursPerWeek ? 'warn' : ''}"><b>${freeHours()}</b><span>ساعات حرة للبناء أسبوعياً</span></div>
    </div></section>
  </div></div>`;
}
const firstRun = () => `<div class="empty-state"><h2>ابدأ بتسجيل أفكارك</h2><p>كل فكرة تذهب إلى «الأفكار» حتى يأتي دورها، ثم تنقلها إلى «مشاريعي» حين تبدأ العمل عليها.</p><button class="btn primary" data-act="new">+ أضف فكرة</button> <button class="btn" data-act="import">استيراد من ملف</button></div>`;

/* ================= بطاقة مشروع (مشاريعي + نظرة المنتور) ================= */
function pcard(p){
  const id = esc(p.id), st = p.status, owner = isOwner();
  let body = '', chips = '';
  if(st === 'active'){
    const pr = progress(p), nd = p.tasks.filter(t => t.done).length, nx = p.tasks.find(t => !t.done), wk = doneThisWeek(p);
    body = `<div class="pc-prog"><span class="pc-pct">${pr}%</span>${bar(pr)}</div>
      <div class="pc-meta">${nd} من ${p.tasks.length} مهمة${wk ? ` · ${wk} هذا الأسبوع` : ''} · آخر نشاط ${ago(p.updatedAt)}</div>
      ${owner && nx ? `<div class="pc-next"><small>التالي</small>${esc(nx.text)}</div>` : ''}
      ${!owner && p.doneDef ? `<div class="pc-goal"><small>الهدف</small>${esc(p.doneDef)}</div>` : ''}`;
    if(daysSince(p.updatedAt) >= 7) chips += `<span class="chip warn">لا نشاط ${daysTxt(daysSince(p.updatedAt))}</span>`;
  }
  if(st === 'running'){
    const a = adherence(p), due = p.routines.filter(r => countNow(r) < r.times).length, l = lastFollow(p);
    body = p.routines.length ? `<div class="pc-prog"><span class="pc-pct" style="color:var(--s-running)">${a}%</span>${bar(a, 'var(--s-running)')}</div>
      <div class="pc-meta">التزام المتابعة الآن · ${due ? `${due} مستحقة` : 'مكتملة'}${l ? ` · آخر متابعة ${ago(l)}` : ''}</div>`
      : `<div class="pc-meta">لم تُضف مهام المتابعة بعد</div>`;
    if(p.routines.length && (!l || daysSince(l) >= 7)) chips += '<span class="chip warn">متابعة متأخرة</span>';
  }
  if(p.deadline && st !== 'done'){ const late = new Date(p.deadline + 'T23:59:59') < new Date(); chips += `<span class="chip ${late ? 'red' : ''}">${late ? 'تجاوز الموعد' : 'الموعد ' + fmtShort(p.deadline)}</span>`; }
  return `<article class="pcard ${p.focus && owner ? 'is-focus' : ''}" data-open="${id}" tabindex="0" role="button" aria-label="افتح ${esc(p.name)}">
    <div class="pc-top"><h3>${esc(p.name)}</h3>${p.focus && owner ? '<span class="chip focus">تركيز</span>' : ''}</div>
    ${body}${chips ? `<div class="chips">${chips}</div>` : ''}</article>`;
}
function doneBlock(){
  const d = list('done'); if(!d.length) return '';
  return `<details class="done-sec"><summary><span class="dot" style="--c:var(--s-done)"></span>منجزة <span class="n">${d.length}</span></summary>
    <ul class="mini-list">${d.map(p => `<li data-open="${esc(p.id)}"><span>${esc(p.name)}</span><span class="muted">${p.doneAt ? fmt(p.doneAt) : ''}</span></li>`).join('')}</ul></details>`;
}
const sec = (st, items, extra = '') => `<section class="psec"><h2><span class="dot" style="--c:${STATUS[st].c}"></span>${STATUS[st].label} ${extra}</h2>
  ${items.length ? `<div class="pgrid">${items.map(pcard).join('')}</div>` : `<div class="col-empty">${st === 'active' ? 'لا شيء في البناء. ابدأ فكرة من صفحة «الأفكار».' : 'لا مشاريع في المتابعة بعد.'}</div>`}</section>`;

/* ================= مشاريعي ================= */
function renderProjects(){
  const act = list('active'), run = list('running'), max = S.meta.maxActive;
  setHead('مشاريعي', 'ما تعمل عليه الآن. اضغط على أي مشروع لتفاصيله.');
  if(!act.length && !run.length && !list('done').length){ $('#view').innerHTML = S.projects.length ? emptyWork() : firstRun(); return; }
  $('#view').innerHTML = sec('active', act, `<span class="lim ${act.length >= max ? 'full' : ''}" title="الحد الأقصى">${act.length}/${max}</span>`)
    + sec('running', run, `<span class="n">${run.length}</span>`) + doneBlock();
}

/* ================= الأفكار ================= */
function renderIdeas(){
  const ideas = list('idea'), full = list('active').length >= S.meta.maxActive;
  setHead('الأفكار', 'مرتبة حسب الأولوية. لا يراها المنتور.');
  $('#view').innerHTML = `<form class="qadd-top"><input class="inp" data-keep="qadd" placeholder="فكرة جديدة؟ اكتب اسمها ثم Enter" aria-label="اسم فكرة جديدة"><button class="btn primary">إضافة</button></form>
    ${full && ideas.length ? `<p class="note-line">في البناء ${list('active').length}/${S.meta.maxActive}: أنهِ مشروعاً أو انقله إلى المتابعة قبل أن تبدأ فكرة جديدة.</p>` : ''}
    ${ideas.length ? `<ol class="ideas">${ideas.map((p, i) => `<li class="idea-row" data-open="${esc(p.id)}" tabindex="0">
      <span class="rank">${i + 1}</span>
      <div class="ir-main"><b>${esc(p.name)}</b>${p.idea ? `<small>${esc(p.idea)}</small>` : ''}</div>
      <span class="chip score" title="نقطة الأولوية">${score(p)}</span>
      <span class="chip hide-m">${estText(p)}</span>
      <button class="btn sm" data-act="start" data-id="${esc(p.id)}" ${full ? 'disabled title="وصلت للحد الأقصى في البناء"' : ''}>ابدأ العمل عليها</button>
    </li>`).join('')}</ol>` : '<div class="col-empty">لا أفكار بعد. اكتب أول فكرة في الأعلى.</div>'}`;
}

/* ================= نظرة المنتور ================= */
function renderOverview(){
  const act = list('active'), run = list('running');
  setHead(S.meta.owner ? `مشاريع ${S.meta.owner}` : 'نظرة عامة', 'التقدم في المشاريع الجارية.');
  if(!act.length && !run.length && !list('done').length){ $('#view').innerHTML = '<div class="empty-state"><h2>لا مشاريع جارية بعد</h2><p>ستظهر هنا حين يبدأ العمل على مشروع.</p></div>'; return; }
  const work = S.projects.filter(p => WORK.includes(p.status));
  const feed = work.flatMap(p => p.tasks.filter(t => t.done && t.doneAt).map(t => ({p, t:t.text, at:t.doneAt})))
    .concat(work.flatMap(p => p.routines.flatMap(r => r.log.map(at => ({p, t:r.text, at, r:true})))))
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  const wk = work.flatMap(p => p.tasks).filter(t => t.done && t.doneAt && new Date(t.doneAt) >= weekAgo()).length;
  const last = work.map(p => p.updatedAt).sort().pop();
  $('#view').innerHTML = `<div class="ostats">
      <div class="stat"><b>${act.length}</b><span>في البناء</span></div>
      <div class="stat"><b>${run.length}</b><span>في المتابعة</span></div>
      <div class="stat"><b>${wk}</b><span>مهمة في آخر 7 أيام</span></div>
      <div class="stat"><b>${last ? ago(last) : '—'}</b><span>آخر نشاط</span></div>
    </div>
    <div class="ov"><div>${sec('active', act)}${sec('running', run)}${doneBlock()}</div>
    <section class="panel feed"><h2>آخر ما أُنجز</h2>${feed.length ? `<ul class="feed-l">${feed.map(x => `<li><span class="dot" style="--c:${x.r ? 'var(--s-running)' : 'var(--s-active)'}"></span><div><span>${esc(x.t)}</span><small>${esc(x.p.name)} · ${ago(x.at)}</small></div></li>`).join('')}</ul>` : '<p class="ok-line">لا شيء بعد.</p>'}</section></div>`;
}

/* ================= تفاصيل المشروع ================= */
function openDrawer(id){
  openId = id; $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); $('#scrim').classList.add('on');
  renderDrawer(true);
}
function closeDrawer(){ openId = null; $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); $('#scrim').classList.remove('on'); }
function grow(el){ el.style.height = 'auto'; el.style.height = (el.scrollHeight + 2) + 'px'; }

function renderDrawer(force){
  const p = byId(openId); if(!p){ closeDrawer(); return; }
  const ae = document.activeElement;
  if(!force && ae && $('#drawer').contains(ae) && ae.matches('input:not([type=checkbox]),textarea,select')){ drawerStale = true; return; }
  const scroll = $('#drawer').scrollTop, O = isOwner(), st = p.status, id = esc(p.id);

  // المرحلة
  let stage = '';
  if(O){
    stage = st === 'idea'
      ? `<button class="btn primary" data-act="start" data-id="${id}">ابدأ العمل عليها</button>`
      : `<div class="stage" role="group" aria-label="المرحلة">${WORK.map(k => `<button class="${st === k ? 'on' : ''}" data-act="stage" data-s="${k}" data-id="${id}" style="--c:${STATUS[k].c}" aria-pressed="${st === k}">${STATUS[k].label}</button>`).join('')}</div>
         ${st === 'active' ? (p.focus ? '<span class="chip focus">مشروع التركيز</span>' : `<button class="btn sm ghost" data-act="focus" data-id="${id}">اجعله تركيزي</button>`) : ''}`;
  } else stage = `<span class="st-pill"><span class="dot" style="--c:${STATUS[st].c}"></span>${STATUS[st].label}</span>`;

  // سطر المعلومات
  const facts = [];
  if(st === 'active' && p.startedAt) facts.push('بدأ ' + fmt(p.startedAt));
  if(st === 'running' && p.runningSince) facts.push('في المتابعة منذ ' + fmt(p.runningSince));
  if(st === 'done' && p.doneAt) facts.push('أُنجز ' + fmt(p.doneAt));
  if(st !== 'idea') facts.push('آخر نشاط ' + ago(p.updatedAt));

  const head = O
    ? `<div class="f"><textarea class="inp plain" data-f="idea" rows="1" placeholder="وصف قصير للفكرة">${esc(p.idea)}</textarea></div>`
    : (p.idea ? `<p class="desc">${esc(p.idea)}</p>` : '');

  const props = [];
  if(st !== 'idea'){
    props.push(`<span>متى ينتهي البناء؟</span>${O ? `<textarea class="inp" rows="1" data-f="doneDef" placeholder="نتيجة يمكن قياسها">${esc(p.doneDef)}</textarea>` : `<span>${esc(p.doneDef) || '—'}</span>`}`);
    if(st !== 'done') props.push(`<span>الموعد النهائي</span>${O ? `<input class="inp" type="date" data-f="deadline" value="${esc(p.deadline)}">` : `<span>${p.deadline ? fmt(p.deadline) : '—'}</span>`}`);
    if(st === 'running') props.push(`<span>ساعات المتابعة أسبوعياً</span>${O ? `<input class="inp" type="number" min="0" max="40" step="0.5" data-f="upkeepHours" value="${p.upkeepHours}">` : `<span>${p.upkeepHours || '—'}</span>`}`);
  }

  // المهام
  const open = p.tasks.filter(t => !t.done), done = p.tasks.filter(t => t.done), pr = progress(p);
  const taskRow = (t, i) => `<li class="${t.done ? 'done' : ''}">
      <input type="checkbox" data-toggle="${id}:${esc(t.id)}" ${t.done ? 'checked' : ''} ${O ? '' : 'disabled'} aria-label="${esc(t.text)}">
      <span>${esc(t.text)}${!t.done && i === 0 && O ? ' <em class="tag">التالية</em>' : ''}${t.done && t.doneAt ? ` <small class="muted">${fmtShort(t.doneAt)}</small>` : ''}</span>
      ${O ? `<span class="row-act">${t.done || i === 0 ? '' : `<button class="icon" data-act="up" data-id="${id}" data-t="${esc(t.id)}" title="اجعلها التالية" aria-label="اجعلها التالية">↑</button>`}<button class="icon" data-act="deltask" data-id="${id}" data-t="${esc(t.id)}" title="حذف" aria-label="حذف المهمة">×</button></span>` : ''}</li>`;
  const tasksSec = st === 'idea' ? '' : `<section class="dr-s">
    <div class="sh"><h3>${st === 'running' ? 'مهام البناء' : 'المهام'}</h3><span class="n">${done.length} من ${p.tasks.length}</span></div>
    ${p.tasks.length ? bar(pr) : ''}
    ${O && st !== 'done' ? `<form class="addrow" data-form="task"><input class="inp" name="t" placeholder="+ أضف مهمة" aria-label="مهمة جديدة"></form>` : ''}
    ${open.length ? `<ul class="checks tasks">${open.map(taskRow).join('')}</ul>` : `<p class="ok-line">${p.tasks.length ? 'كل المهام منجزة.' : 'لا مهام بعد.'}</p>`}
    ${done.length ? `<details class="done-tasks"><summary>المنجزة (${done.length})</summary><ul class="checks tasks">${done.slice().reverse().map(taskRow).join('')}</ul></details>` : ''}
  </section>`;

  // المتابعة المتكررة
  const ad = adherence(p);
  const routSec = st === 'running' || p.routines.length ? `<section class="dr-s">
    <div class="sh"><h3>المتابعة المتكررة</h3><span class="n">${p.routines.length ? 'التزام ' + ad + '%' : ''}</span></div>
    ${p.routines.length ? bar(ad, 'var(--s-running)') : ''}
    <ul class="checks">${p.routines.map(r => `<li class="${countNow(r) >= r.times ? 'full' : ''}">${counterBtn(p, r)}<span>${esc(r.text)} <span class="fq">${freqLabel(r)}</span></span>
      ${O ? `<span class="row-act"><button class="icon" data-act="delr" data-id="${id}" data-r="${esc(r.id)}" title="حذف" aria-label="حذف">×</button></span>` : ''}</li>`).join('')}</ul>
    ${O ? `<form class="addrow" data-form="routine"><input class="inp" name="t" placeholder="+ مهمة متكررة: نشر، رد على الزبناء…" aria-label="مهمة متكررة جديدة"><select class="inp" name="f" aria-label="التكرار">${RF_OPTS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select><button class="btn sm">إضافة</button></form>` : ''}
  </section>` : '';

  // الأولوية (لصاحب اللوحة فقط)
  const prioSec = O ? `<details class="dr-s prio" ${st === 'idea' ? 'open' : ''}><summary><h3>الأولوية</h3><span class="chip score">${score(p)}/100</span></summary>
    <div class="prio-grid">${Object.entries(CRIT).map(([k, c]) => `<label><span>${c.label}</span><select class="inp" data-f="${k}">${[5,4,3,2,1].map(n => `<option value="${n}" ${p[k] === n ? 'selected' : ''}>${c.opts[n]}</option>`).join('')}</select></label>`).join('')}</div>
    <p class="muted est">الوقت التقديري ${estText(p)}</p></details>` : '';

  $('#drawer').innerHTML = `<header class="dr-h"><span class="dot" style="--c:${STATUS[st].c}"></span>
      <input class="dr-title" data-f="name" value="${esc(p.name)}" ${O ? '' : 'disabled'} aria-label="اسم المشروع">
      <button class="icon" data-act="close-drawer" title="إغلاق" aria-label="إغلاق">×</button></header>
    <div class="dr-body">
      <div class="stage-row">${stage}</div>
      ${head}
      ${facts.length ? `<div class="facts">${facts.join(' · ')}</div>` : ''}
      ${props.length ? `<div class="props">${props.join('')}</div>` : ''}
      ${st === 'running' ? routSec + tasksSec : tasksSec + routSec}
      ${prioSec}
      ${O ? `<div class="dr-foot"><button class="btn sm ghost danger" data-act="del" data-id="${id}">حذف ${st === 'idea' ? 'الفكرة' : 'المشروع'}</button></div>` : ''}
    </div>`;
  $$('#drawer textarea').forEach(grow);
  $('#drawer').scrollTop = scroll;
  drawerStale = false;
}
$('#drawer').addEventListener('input', e => { if(e.target.matches('textarea')) grow(e.target); });
$('#drawer').addEventListener('focusout', () => setTimeout(() => {
  if(drawerStale && !$('#drawer').contains(document.activeElement)) renderDrawer(true);
}, 0));

/* ================= منطق المراحل ================= */
async function setStatus(p, s){
  if(s === p.status) return true;
  if(s === 'active' && list('active').length >= S.meta.maxActive){
    toast(`في البناء ${list('active').length} مشاريع والحد ${S.meta.maxActive}. أنهِ واحداً أو انقله إلى المتابعة أولاً.`); return false;
  }
  const left = p.tasks.filter(t => !t.done).length;
  if(s === 'running' && p.status === 'active' && left && !(await confirmBox(`بقيت ${left} مهام غير منجزة في «${p.name}». تنقله إلى المتابعة رغم ذلك؟`, 'انقله'))) return false;
  if(s === 'done' && p.status === 'running' && !(await confirmBox(`اعتبار «${p.name}» منجزاً يعني التوقف عن متابعته. متأكد؟`, 'نعم'))) return false;
  if(s === 'done' && p.status === 'active' && left && !(await confirmBox(`بقيت ${left} مهام غير منجزة في «${p.name}». تعتبره منجزاً رغم ذلك؟`, 'نعم'))) return false;
  const wasFocus = p.focus;
  p.status = s;
  if(s !== 'active') p.focus = false;
  if(s === 'active'){ p.startedAt = p.startedAt || now(); if(!list('active').some(x => x.focus && x !== p)) p.focus = true; }
  if(s === 'running') p.runningSince = p.runningSince || now();
  if(s === 'done') p.doneAt = now();
  persist(p);
  if(wasFocus && s !== 'active'){ const nx = list('active')[0]; if(nx){ nx.focus = true; persist(nx, false); } }
  if(s === 'active') toast(p.tasks.length ? `«${p.name}» في البناء الآن.` : `«${p.name}» في البناء. أضف أول مهمة.`);
  if(s === 'running') toast(p.routines.length ? 'انتقل إلى المتابعة والتطوير.' : 'انتقل إلى المتابعة. أضف مهامه المتكررة.');
  if(s === 'done') toast('مبروك!');
  return true;
}
function setFocus(p){ S.projects.forEach(x => { if(x.focus && x !== p){ x.focus = false; persist(x, false); } }); p.focus = true; persist(p, false); }

/* ================= النوافذ ================= */
function openModal(html){ $('#modalBox').innerHTML = html; $('#modal').classList.remove('hidden'); const f = $('#modalBox input:not([type=hidden]),#modalBox textarea'); if(f) setTimeout(() => f.focus(), 30); }
function closeModal(){ $('#modal').classList.add('hidden'); $('#modalBox').innerHTML = ''; }
$('#modal').addEventListener('mousedown', e => { if(e.target.id === 'modal') closeModal(); });
function confirmBox(msg, ok = 'نعم', danger){
  return new Promise(res => {
    openModal(`<h2>${esc(msg)}</h2><div class="mb"><button class="btn ${danger ? 'danger' : 'primary'}" id="cYes">${esc(ok)}</button><button class="btn ghost" id="cNo">إلغاء</button></div>`);
    $('#cYes').onclick = () => { closeModal(); res(true); };
    $('#cNo').onclick = () => { closeModal(); res(false); };
  });
}
function openNew(){
  openModal(`<h2>فكرة أو مشروع جديد</h2><form id="newForm">
    <label class="fld"><span>الاسم</span><input class="inp" name="name" required></label>
    <label class="fld"><span>وصف قصير <span class="muted">(اختياري)</span></span><textarea class="inp" name="idea" rows="2"></textarea></label>
    <label class="fld"><span>أين يذهب؟</span><select class="inp" name="status"><option value="idea">الأفكار</option><option value="active">مشاريعي: في البناء</option><option value="running">مشاريعي: متابعة وتطوير</option></select></label>
    <div class="mb"><button class="btn primary">إنشاء</button><button type="button" class="btn ghost" data-act="close-modal">إلغاء</button></div></form>`);
  $('#newForm').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, name = f.name.value.trim(); if(!name) return;
    const p = norm({id:uid(), name, idea:f.idea.value.trim(), status:'idea'});
    S.projects.push(p); closeModal();
    if(f.status.value !== 'idea'){ if(!(await setStatus(p, f.status.value))) persist(p); } else persist(p);
    openDrawer(p.id);
  });
}
function openSettings(){
  const m = S.meta;
  openModal(`<h2>الإعدادات</h2><form id="setForm">
    <div class="f2"><label class="fld"><span>اسمي</span><input class="inp" name="owner" value="${esc(m.owner)}"></label>
    <label class="fld"><span>اسم المنتور</span><input class="inp" name="mentor" value="${esc(m.mentor)}"></label></div>
    <div class="f2"><label class="fld"><span>أقصى عدد مشاريع في البناء</span><select class="inp" name="maxActive">${[1,2,3,4].map(n => `<option value="${n}" ${m.maxActive === n ? 'selected' : ''}>${n}${n === 2 ? ' (موصى به)' : ''}</option>`).join('')}</select></label>
    <label class="fld"><span>ساعات العمل أسبوعياً</span><select class="inp" name="hoursPerWeek">${[3,5,7,10,15,20,30,40].map(n => `<option value="${n}" ${m.hoursPerWeek === n ? 'selected' : ''}>${n} ساعات</option>`).join('')}</select></label></div>
    <div class="mb"><button class="btn primary">حفظ</button><button type="button" class="btn ghost" data-act="close-modal">إغلاق</button></div></form>
    <hr class="sep"><p style="font-size:13px">نسخة احتياطية في ملف، أو استيراد مشاريع من ملف.</p>
    <div class="mb" style="margin-top:6px"><button class="btn" data-act="export">تنزيل نسخة احتياطية</button><button class="btn" data-act="import">استيراد من ملف</button></div>`);
  $('#setForm').addEventListener('submit', e => {
    e.preventDefault(); const f = e.target;
    Object.assign(S.meta, {owner:f.owner.value.trim(), mentor:f.mentor.value.trim(), maxActive:+f.maxActive.value, hoursPerWeek:+f.hoursPerWeek.value});
    closeModal(); persistMeta(); toast('تم الحفظ');
  });
}
function openAccount(){
  const name = isOwner() ? (S.meta.owner || 'صاحب اللوحة') : (S.meta.mentor || 'المنتور');
  openModal(`<h2>${esc(name)}</h2><p class="muted">${isOwner() ? 'صاحب اللوحة' : 'منتور · قراءة فقط'}</p>
    <div class="mb">${isOwner() ? '<button class="btn" data-act="new">+ فكرة أو مشروع</button><button class="btn" data-act="settings">الإعدادات</button>' : ''}<button class="btn" data-act="logout">خروج</button><button class="btn ghost" data-act="close-modal">إغلاق</button></div>`);
}
function exportJSON(){
  const blob = new Blob([JSON.stringify({projects:S.projects, meta:S.meta}, null, 2)], {type:'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mashari3-backup-${dayStr()}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('تم تنزيل النسخة الاحتياطية');
}
$('#importFile').addEventListener('change', e => {
  const file = e.target.files[0]; if(!file) return;
  const rd = new FileReader();
  rd.onload = async () => {
    try{
      const d = JSON.parse(rd.result); const arr = Array.isArray(d) ? d : d.projects; if(!Array.isArray(arr)) throw 0;
      closeModal();
      if(!(await confirmBox(`استيراد ${arr.length} مشروع؟`, 'استيراد'))) return;
      arr.map(norm).forEach(p => { S.projects = S.projects.filter(x => x.id !== p.id); S.projects.push(p); store.saveProject(plain(p)).catch(failSave); });
      if(d.meta && Object.keys(d.meta).length){ S.meta = {...S.meta, ...d.meta}; persistMeta(); }
      render(); toast(`تم استيراد ${arr.length} مشروع`);
    }catch(err){ toast('هذا الملف ليس ملف مشاريع صالحاً'); }
  };
  rd.readAsText(file); e.target.value = '';
});

/* ================= الأحداث ================= */
document.addEventListener('click', async e => {
  const v = e.target.closest('[data-view]');
  if(v){ view = v.dataset.view; try{ localStorage.setItem('mashari3-view', view); }catch(_){} closeModal(); render(); window.scrollTo(0, 0); return; }
  const b = e.target.closest('[data-act]');
  if(b){
    if(b.disabled) return;
    const a = b.dataset.act, p = b.dataset.id ? byId(b.dataset.id) : null;
    switch(a){
      case 'new': if(isOwner()){ closeModal(); openNew(); } break;
      case 'settings': if(isOwner()){ closeModal(); openSettings(); } break;
      case 'account': openAccount(); break;
      case 'logout': closeModal(); closeDrawer(); store.logout(); break;
      case 'close-drawer': closeDrawer(); break;
      case 'close-modal': closeModal(); break;
      case 'export': exportJSON(); break;
      case 'import': if(isOwner()) $('#importFile').click(); break;
      case 'focus': if(p && isOwner()) setFocus(p); break;
      case 'start': if(p && isOwner() && await setStatus(p, 'active')){ if(openId === p.id) renderDrawer(true); } break;
      case 'stage': if(p && isOwner()){ await setStatus(p, b.dataset.s); renderDrawer(true); } break;
      case 'del': if(p && isOwner() && await confirmBox(`حذف «${p.name}» نهائياً؟`, 'حذف', true)) removeProject(p); break;
      case 'deltask': if(p && isOwner()){ p.tasks = p.tasks.filter(t => t.id !== b.dataset.t); persist(p); renderDrawer(true); } break;
      case 'up': if(p && isOwner()){ const i = p.tasks.findIndex(t => t.id === b.dataset.t); if(i > -1){ const [t] = p.tasks.splice(i, 1); p.tasks.unshift(t); persist(p, false); renderDrawer(true); } } break;
      case 'delr': { if(!p || !isOwner()) break; const r = p.routines.find(x => x.id === b.dataset.r);
        if(r && await confirmBox(`حذف «${r.text}»؟`, 'حذف', true)){ p.routines = p.routines.filter(x => x !== r); persist(p); renderDrawer(true); } break; }
      case 'rlog': { if(!p || !isOwner()) break; const r = p.routines.find(x => x.id === b.dataset.r); if(!r) break;
        if(countNow(r) >= r.times){ const ps = periodStart(r.freq); for(let i = r.log.length - 1; i >= 0; i--){ if(new Date(r.log[i]).getTime() >= ps){ r.log.splice(i, 1); break; } } }
        else { r.log.push(now()); r.log = r.log.slice(-150); if(countNow(r) >= r.times) toast(`«${r.text}» مكتملة ${PERIOD_NOW[r.freq]}`); }
        persist(p); break; }
    }
    return;
  }
  const o = e.target.closest('[data-open]');
  if(o && !e.target.closest('input,button,select,textarea,label')) openDrawer(o.dataset.open);
});
document.addEventListener('keydown', e => {
  if(e.key === 'Escape'){ if(!$('#modal').classList.contains('hidden')) closeModal(); else if(openId) closeDrawer(); return; }
  if((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-open]') && !e.target.matches('input,button')){ e.preventDefault(); openDrawer(e.target.dataset.open); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if(t.dataset.toggle){
    if(!isOwner()){ t.checked = !t.checked; return; }
    const [pid, tid] = t.dataset.toggle.split(':'); const p = byId(pid), task = p && p.tasks.find(x => x.id === tid); if(!task) return;
    task.done = t.checked; task.doneAt = t.checked ? now() : null; persist(p); if(openId === p.id) renderDrawer(true);
    if(t.checked && p.tasks.every(x => x.done) && p.status === 'active') toast(`كل مهام «${p.name}» منجزة. إذا انطلق، انقله إلى المتابعة.`);
    return;
  }
  if(t.dataset.f && $('#drawer').contains(t)){
    const p = byId(openId); if(!p || !isOwner()) return;
    const f = t.dataset.f;
    if(f === 'name'){ const v = t.value.trim(); if(!v){ t.value = p.name; return; } p.name = v; }
    else if(CRIT[f]) p[f] = c5(t.value);
    else if(f === 'upkeepHours') p.upkeepHours = Math.max(0, Math.min(40, +t.value || 0));
    else p[f] = t.value.trim();
    persist(p, false);
    if(CRIT[f]) renderDrawer(true);
  }
});
document.addEventListener('submit', e => {
  const f = e.target;
  if(f.matches('.qadd-top')){
    e.preventDefault(); if(!isOwner()) return;
    const i = f.querySelector('input'), name = i.value.trim(); if(!name) return;
    i.value = ''; const p = norm({id:uid(), name, status:'idea'}); S.projects.push(p); persist(p);
    toast('أُضيفت. افتحها لتكمل الأولوية.'); return;
  }
  if(f.dataset.form === 'task' || f.dataset.form === 'routine'){
    e.preventDefault(); const p = byId(openId); if(!p || !isOwner()) return;
    const text = f.t.value.trim(); if(!text) return;
    if(f.dataset.form === 'task'){ if(p.tasks.some(t => t.text === text)){ toast('هذه المهمة موجودة'); return; } p.tasks.push({id:uid(), text, done:false, doneAt:null, createdAt:now()}); }
    else { if(p.routines.some(r => r.text === text)){ toast('هذه المهمة موجودة'); return; }
      const [freq, times] = f.f.value.split(':'); p.routines.push({id:uid(), text, freq, times:+times, createdAt:now(), log:[]}); }
    persist(p); renderDrawer(true);
    const again = $(`#drawer form[data-form="${f.dataset.form}"] input`); if(again) again.focus();
  }
});
})();
