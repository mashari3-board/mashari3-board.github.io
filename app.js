/* مشاريعي: لوحة متابعة المشاريع والعادات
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
const dateOf = s => new Date(s + 'T12:00:00');
const fmt = d => { if(!d) return ''; const x = /^\d{4}-\d\d-\d\d$/.test(d) ? dateOf(d) : new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('ar-MA', {year:'numeric', month:'long', day:'numeric'}); };
const fmtShort = d => { const x = /^\d{4}-\d\d-\d\d$/.test(d) ? dateOf(d) : new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('ar-MA', {day:'numeric', month:'long'}); };
const daysSince = d => Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 864e5));
const daysTxt = n => n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? `${n} أيام` : `${n} يوماً`;
const ago = d => { const n = daysSince(d); return n === 0 ? 'اليوم' : n === 1 ? 'أمس' : 'منذ ' + daysTxt(n); };
const weeksTxt = w => w === 1 ? 'أسبوع' : w === 2 ? 'أسبوعان' : w <= 10 ? `${w} أسابيع` : `${w} أسبوعاً`;
const addDays = (s, n) => { const d = dateOf(s); d.setDate(d.getDate() + n); return dayStr(d); };

/* ================= النموذج ================= */
const STATUS = {
  idea:    {label:'فكرة',          c:'var(--s-idea)'},
  active:  {label:'مرحلة البناء',  c:'var(--s-active)'},
  running: {label:'متابعة وتطوير', c:'var(--s-running)'},
  done:    {label:'منجز',          c:'var(--s-done)'}
};
const WORK = ['active', 'running', 'done'];
const KIND = {
  earn:  {label:'تكسب', note:'مشاريع تكسب منها رزقاً حلالاً وتخدم بها دينك.', c:'var(--k-earn)'},
  dawah: {label:'مشروع دعوي', note:'دعوة لله بلا ربح مادي. تُرتَّب حسب الأثر والنفع.', c:'var(--k-dawah)'}
};
// أيقونة لكل نوع: عملة لـ«تكسب»، وهلال لـ«مشروع دعوي»
const KICON = {
  earn: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 4.6v6.8M10 6.2c-.4-.6-1.1-.9-2-.9-1.1 0-1.9.6-1.9 1.4 0 1.9 4 1 4 2.9 0 .8-.8 1.4-2 1.4-.9 0-1.7-.4-2.1-1" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  dawah: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.6 2.2A6.2 6.2 0 1 0 13.8 11 5 5 0 0 1 10.6 2.2z" fill="currentColor"/><path d="M12.3 4.2l.45 1 1.05.1-.8.7.25 1.05-.95-.55-.95.55.25-1.05-.8-.7 1.05-.1z" fill="currentColor"/></svg>'
};
const kicon = k => `<span class="kic k-${k}">${KICON[k]}</span>`;
const CRIT = {
  impact: {label:'العائد إذا نجح', w:35, opts:{5:'دخل شهري مستمر أو تحوّل كبير', 4:'دخل مباشر أو زبناء', 3:'مهارة مطلوبة أو ملف أعمال', 2:'فائدة شخصية', 1:'تجربة فقط'}},
  speed:  {label:'أول نتيجة بعد',  w:30, opts:{5:'أقل من أسبوعين', 4:'2 إلى 4 أسابيع', 3:'1 إلى 3 أشهر', 2:'3 إلى 6 أشهر', 1:'أكثر من 6 أشهر'}},
  effort: {label:'حجم العمل',      w:20, opts:{5:'أقل من 20 ساعة', 4:'20 إلى 50 ساعة', 3:'50 إلى 150 ساعة', 2:'150 إلى 300 ساعة', 1:'أكثر من 300 ساعة'}},
  cost:   {label:'التكلفة',        w:15, opts:{5:'بدون تكلفة', 4:'أقل من 1000 درهم', 3:'1000 إلى 5000 درهم', 2:'5000 إلى 20000 درهم', 1:'أكثر من 20000 درهم'}}
};
const DAWAH_IMPACT = {label:'الأثر والنفع', w:35, opts:{5:'نفع واسع ومستمر (صدقة جارية)', 4:'نفع كبير لعدد كبير من الناس', 3:'نفع واضح لفئة محددة', 2:'نفع لأفراد قليلين', 1:'تجربة فقط'}};
const critFor = p => p.kind === 'dawah' ? {...CRIT, impact:DAWAH_IMPACT} : CRIT;
const HOURS = {5:15, 4:35, 3:100, 2:225, 1:400};
const FREQ = {day:'يومياً', week:'في الأسبوع', month:'في الشهر'};
const PERIOD_NOW = {day:'اليوم', week:'هذا الأسبوع', month:'هذا الشهر'};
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
    kind:p.kind === 'dawah' ? 'dawah' : 'earn',
    deadline:/^\d{4}-\d\d-\d\d$/.test(p.deadline || '') ? p.deadline : '',
    impact:c5(p.impact), speed:c5(p.speed ?? 3), effort:c5(p.effort ?? 3), cost:c5(p.cost ?? 4),
    status, tasks, routines,
    upkeepHours:Math.max(0, Math.min(40, +p.upkeepHours || 0)),
    createdAt:p.createdAt || now(), updatedAt:p.updatedAt || p.createdAt || now(),
    startedAt:p.startedAt || null, runningSince:p.runningSince || null, doneAt:p.doneAt || null
  };
}
const normHabit = h => ({id:String(h.id || uid()), name:String(h.name || 'عادة'), createdAt:h.createdAt || now(),
  log:Object.fromEntries(Object.entries(h.log && typeof h.log === 'object' ? h.log : {}).filter(([k, v]) => /^\d{4}-\d\d-\d\d$/.test(k) && v))});
const normDay = d => ({id:String(d.id || d.date), date:String(d.date || d.id),
  items:(Array.isArray(d.items) ? d.items : []).filter(i => i && (i.text || i.tid || i.rid || i.gid)).map(i => ({id:String(i.id || uid()), text:String(i.text || ''),
    done:!!i.done, doneAt:i.doneAt || null, pid:i.pid || null, tid:i.tid || null, rid:i.rid || null, gid:i.gid || null, logAt:i.logAt || null}))});

function periodStart(freq){ const d = new Date(); d.setHours(0, 0, 0, 0); if(freq === 'week') d.setDate(d.getDate() - (d.getDay() + 6) % 7); if(freq === 'month') d.setDate(1); return d.getTime(); }
const countNow = r => r.log.filter(x => new Date(x).getTime() >= periodStart(r.freq)).length;
const adherence = p => p.routines.length ? Math.round(p.routines.reduce((s, r) => s + Math.min(countNow(r), r.times) / r.times, 0) / p.routines.length * 100) : 0;
const progress = p => p.tasks.length ? Math.round(p.tasks.filter(t => t.done).length / p.tasks.length * 100) : 0;
const score = p => Math.round(Object.entries(critFor(p)).reduce((s, [k, c]) => s + c.w * ((+p[k] || 3) - 1) / 4, 0));
const lastFollow = p => p.routines.flatMap(r => r.log).sort().pop();
const weekAgo = () => Date.now() - 7 * 864e5;
const doneThisWeek = p => p.tasks.filter(t => t.done && t.doneAt && new Date(t.doneAt) >= weekAgo()).length;

/* ================= الحالة ================= */
let S = {projects:[], habits:[], days:{}, money:{months:{}, goals:[]}, gtd:[], meta:{...DEF_META}};
let role = null, openId = null, loaded = false, drawerStale = false, habitWeek = 0, moneyMonth = null;
const ls = (k, d) => { try{ return localStorage.getItem(k) || d; }catch(e){ return d; } };
const lsSet = (k, v) => { try{ localStorage.setItem(k, v); }catch(e){} };
let view = ls('mashari3-view', 'today'), ideaTab = ls('mashari3-ideatab', 'earn');
const isOwner = () => role === 'owner';
const byId = id => S.projects.find(p => p.id === id);
const upkeep = () => S.projects.filter(p => p.status === 'running').reduce((s, p) => s + p.upkeepHours, 0);
const freeHours = () => Math.max(1, (S.meta.hoursPerWeek || 10) - upkeep());
const estText = p => { const h = HOURS[p.effort]; return `~${h} ساعة ≈ ${weeksTxt(Math.max(1, Math.ceil(h / freeHours())))}`; };
function list(st, kind){
  const a = S.projects.filter(p => p.status === st && (!kind || p.kind === kind));
  if(st === 'idea') return a.sort((x, y) => score(y) - score(x));
  if(st === 'active') return a.sort((x, y) => (y.updatedAt || '').localeCompare(x.updatedAt || ''));
  if(st === 'running') return a.sort((x, y) => adherence(x) - adherence(y));
  return a.sort((x, y) => (y.doneAt || '').localeCompare(x.doneAt || ''));
}
const kindChip = p => `<span class="chip kind k-${p.kind}">${KICON[p.kind]}${KIND[p.kind].label}</span>`;
const kindLegend = () => `<div class="klegend">${Object.entries(KIND).map(([k, v]) => `<span class="k-${k}">${KICON[k]}${v.label}</span>`).join('')}</div>`;

/* ================= التخزين ================= */
function makeLocalStore(){
  const KEY = 'mashari3-demo';
  const blank = () => ({projects:Array.isArray(CFG.demoSeed) ? CFG.demoSeed : [], habits:[], days:[], meta:{}});
  const read = () => { try{ return {...blank(), ...(JSON.parse(localStorage.getItem(KEY) || 'null') || {})}; }catch(e){ return blank(); } };
  const write = d => { try{ localStorage.setItem(KEY, JSON.stringify(d)); }catch(e){} };
  let authCb = null;
  return {
    onAuth(cb){ authCb = cb; let r = null; try{ r = sessionStorage.getItem('mashari3-demo-role'); }catch(e){} Promise.resolve().then(() => cb(r)); },
    async login(r){ try{ sessionStorage.setItem('mashari3-demo-role', r); }catch(e){} authCb(r); },
    async logout(){ try{ sessionStorage.removeItem('mashari3-demo-role'); }catch(e){} authCb(null); },
    subscribe(h, mentor){
      const d = read();
      h.projects(mentor ? d.projects.filter(p => WORK.includes(p.status)) : d.projects); h.meta(d.meta || {});
      if(!mentor){ h.habits(d.habits || []); h.money(d.money || []); h.gtd(d.gtd || []); h.days((d.days || []).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7)); }
      return () => {};
    },
    async save(col, doc){ const d = read(); d[col] = (d[col] || []).filter(x => x.id !== doc.id); d[col].push(doc); write(d); },
    async remove(col, id){ const d = read(); d[col] = (d[col] || []).filter(x => x.id !== id); write(d); },
    async saveMeta(m){ const d = read(); d.meta = m; write(d); }
  };
}
function makeFireStore(){
  firebase.initializeApp(CFG.firebase);
  const auth = firebase.auth(), db = firebase.firestore();
  const ownerE = String(CFG.ownerEmail || '').toLowerCase(), mentorE = String(CFG.mentorEmail || '').toLowerCase();
  const roleOf = u => !u ? null : (u.email || '').toLowerCase() === ownerE ? 'owner' : (u.email || '').toLowerCase() === mentorE ? 'mentor' : 'unknown';
  const docs = s => s.docs.map(d => ({...d.data(), id:d.id}));
  return {
    onAuth(cb){ auth.onAuthStateChanged(u => cb(roleOf(u))); },
    login(r, code){ return auth.signInWithEmailAndPassword(r === 'owner' ? CFG.ownerEmail : CFG.mentorEmail, code); },
    logout(){ return auth.signOut(); },
    subscribe(h, mentor){
      // المنتور لا يقرأ إلا المشاريع الجارية (قواعد الأمان تمنعه من الأفكار والعادات واليوم)
      const subs = [];
      const q = mentor ? db.collection('projects').where('status', 'in', WORK) : db.collection('projects');
      subs.push(q.onSnapshot(s => h.projects(docs(s)), h.error));
      subs.push(db.doc('meta/settings').onSnapshot(s => h.meta(s.exists ? s.data() : {}), h.error));
      if(!mentor){
        subs.push(db.collection('habits').onSnapshot(s => h.habits(docs(s)), h.error));
        subs.push(db.collection('money').onSnapshot(s => h.money(docs(s)), h.error));
        subs.push(db.collection('gtd').onSnapshot(s => h.gtd(docs(s)), h.error));
        subs.push(db.collection('days').orderBy('date', 'desc').limit(7).onSnapshot(s => h.days(docs(s)), h.error));
      }
      return () => subs.forEach(u => u());
    },
    save(col, doc){ return db.collection(col).doc(doc.id).set(doc); },
    remove(col, id){ return db.collection(col).doc(id).delete(); },
    saveMeta(m){ return db.doc('meta/settings').set(m); }
  };
}
const store = DEMO ? makeLocalStore() : makeFireStore();
const failSave = e => toast(e && e.code === 'permission-denied' ? 'ليست لديك صلاحية الحفظ هنا' : 'تعذّر الحفظ. تحقق من الاتصال.');
const plain = o => JSON.parse(JSON.stringify(o));
function persist(p, activity = true){
  if(!isOwner()) return;
  if(activity) p.updatedAt = now();
  store.save('projects', plain(p)).catch(failSave);
  render();
}
function removeProject(p){
  if(!isOwner()) return;
  S.projects = S.projects.filter(x => x !== p);
  store.remove('projects', p.id).catch(failSave);
  if(openId === p.id) closeDrawer();
  render();
}
function saveHabit(h){ if(!isOwner()) return; store.save('habits', plain(h)).catch(failSave); render(); }
function saveDay(d){ if(!isOwner()) return; S.days[d.id] = d; store.save('days', plain(d)).catch(failSave); render(); }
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
  const allowed = isOwner() ? ['today', 'projects', 'ideas', 'gtd', 'habits', 'money'] : ['overview'];
  if(!allowed.includes(view)) view = allowed[0];
  unsub = store.subscribe({
    projects: ps => { S.projects = ps.map(norm); loaded = true; render(); },
    meta: m => { S.meta = {...DEF_META, ...m}; render(); },
    gtd: gs => { S.gtd = gs.map(normGtd); render(); },
    money: ms => { S.money = {months:{}, goals:[]}; ms.forEach(d => { if(d.id === 'goals') S.money.goals = (Array.isArray(d.items) ? d.items : []).map(normGoal); else if(/^\d{4}-\d\d$/.test(d.month || '')) S.money.months[d.month] = normMonth(d); }); render(); },
    habits: hs => { S.habits = hs.map(normHabit).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); render(); },
    days: ds => { const t = S.days[dayStr()]; S.days = {}; ds.map(normDay).forEach(d => S.days[d.id] = d); if(t && !S.days[t.id]) S.days[t.id] = t; render(); },
    error: err => toast('تعذّر الوصول إلى البيانات' + (err && err.code === 'permission-denied' ? ': لا صلاحية' : ''))
  }, !isOwner());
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
function setHead(title, sub){ $('#vTitle').textContent = title; $('#vSub').textContent = sub || ''; $('#vTools').innerHTML = ''; }

function render(){
  if(!role || role === 'unknown') return;
  document.body.classList.toggle('is-mentor', !isOwner());
  $('#mentorBar').classList.toggle('hidden', isOwner());
  $('#demoBar').classList.toggle('hidden', !DEMO || !isOwner());
  if(CFG.demoText) $('#demoBar').textContent = CFG.demoText;
  const name = isOwner() ? (S.meta.owner || 'صاحب اللوحة') : (S.meta.mentor || 'المنتور');
  $('#whoTop').textContent = name + (isOwner() ? '' : ' · منتور');
  $('#who').innerHTML = `<b>${esc(name)}</b><small>${isOwner() ? 'صاحب اللوحة' : 'منتور · قراءة فقط'}${DEMO ? ' · تجربة' : ''}</small>`;
  $$('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  if(isOwner()){
    const left = todayItems().filter(x => !x.done).length;
    const cb = $('#cntToday'); cb.textContent = left; cb.classList.toggle('hidden', !left);
    $('#cntIdeas').textContent = list('idea').length || '';
    $('#cntGtd').textContent = S.gtd.filter(g => !g.done && g.list === 'inbox').length || '';
  }
  const ae = document.activeElement, keep = ae && ae.dataset && ae.dataset.keep && $('#view').contains(ae) ? {k:ae.dataset.keep, v:ae.value} : null;
  if(!loaded){ setHead('', ''); $('#view').innerHTML = '<p class="muted">جارٍ التحميل…</p>'; }
  else ({today:renderToday, projects:renderProjects, ideas:renderIdeas, habits:renderHabits, money:renderMoney, gtd:renderGtd, overview:renderOverview}[view] || renderToday)();
  if(keep){ const i = $(`[data-keep="${keep.k}"]`); if(i){ i.value = keep.v; i.focus(); } }
  if(openId) renderDrawer();
}
const bar = (pct, c) => `<div class="bar"${c ? ` style="--c:${c}"` : ''}><i style="width:${pct}%"></i></div>`;

/* ================= اليوم: قائمة يملؤها صاحب اللوحة بنفسه ================= */
const getDay = k => S.days[k] || {id:k, date:k, items:[]};
// كل عنصر في اليوم إما مهمة حرة، أو مرتبط بمهمة مشروع، أو بمهمة متابعة متكررة
function resolveItem(it){
  const p = it.pid ? byId(it.pid) : null;
  if(p && it.tid){ const t = p.tasks.find(x => x.id === it.tid); if(t) return {...it, text:t.text, done:t.done, p}; }
  if(p && it.rid){ const r = p.routines.find(x => x.id === it.rid); if(r) return {...it, text:r.text, p, r}; }
  if(it.gid){ const g = S.gtd.find(x => x.id === it.gid); if(g) return {...it, text:g.title, done:g.done, p:null, g}; }
  return {...it, p:null, lost:!!(it.tid || it.rid)};
}
const todayItems = k => getDay(k || dayStr()).items.map(resolveItem);
function carryCandidate(){
  const today = dayStr();
  const prev = Object.values(S.days).filter(d => d.date < today).sort((a, b) => b.date.localeCompare(a.date))[0];
  if(!prev) return null;
  const left = prev.items.map(resolveItem).filter(x => !x.done && !(x.r));
  const already = new Set(getDay(today).items.map(i => i.tid || i.text));
  const todo = left.filter(x => !already.has(x.tid || x.text));
  return todo.length ? {date:prev.date, items:todo} : null;
}
function renderToday(){
  setHead('اليوم', new Date().toLocaleDateString('ar-MA', {weekday:'long', day:'numeric', month:'long'}));
  const items = todayItems(), done = items.filter(x => x.done).length, carry = carryCandidate();
  const row = it => `<li class="${it.done ? 'done' : ''}">
      <input type="checkbox" data-today="${esc(it.id)}" ${it.done ? 'checked' : ''} aria-label="${esc(it.text)}">
      <span>${esc(it.text)}${it.p ? ` <small class="from k-${it.p.kind}" data-open="${esc(it.p.id)}">${KICON[it.p.kind]}${esc(it.p.name)}${it.r ? ' · متابعة' : ''}</small>` : ''}${it.g ? ' <small class="from gfrom">الصندوق</small>' : ''}${it.lost ? ' <small class="muted">(حُذفت من المشروع)</small>' : ''}</span>
      <span class="row-act"><button class="icon" data-act="tdel" data-i="${esc(it.id)}" title="أزلها من اليوم" aria-label="أزلها من اليوم">×</button></span></li>`;
  $('#view').innerHTML = `<div class="day">
    <form class="qadd-top" data-form="today"><input class="inp" data-keep="tadd" name="t" placeholder="ماذا ستعمل اليوم؟ اكتب مهمة ثم Enter" aria-label="مهمة لليوم"><button class="btn primary">إضافة</button></form>
    <div class="day-tools"><button class="btn sm" data-act="pick">+ أضف من مشاريعي</button>${items.length ? `<span class="muted">${done} من ${items.length} منجزة</span>` : ''}</div>
    ${carry ? `<div class="carry"><span>بقيت ${carry.items.length} ${carry.items.length > 2 ? 'مهام' : 'مهمة'} غير منجزة من ${fmtShort(carry.date)}</span><button class="btn sm" data-act="carry">انقلها إلى اليوم</button></div>` : ''}
    ${items.length ? `${bar(Math.round(done / items.length * 100))}<ul class="checks tasks day-list">${items.filter(x => !x.done).concat(items.filter(x => x.done)).map(row).join('')}</ul>`
      : `<div class="empty-state slim"><h2>يومك فارغ</h2><p>أنت من يقرّر ما تعمل عليه اليوم: اكتب مهمة، أو اختر مهام من مشاريعك.</p></div>`}
  </div>`;
}
function addTodayItem(item){ const d = getDay(dayStr()); d.items = [...d.items, {id:uid(), done:false, doneAt:null, ...item}]; saveDay(d); }
function toggleToday(id, on){
  const d = getDay(dayStr()), it = d.items.find(x => x.id === id); if(!it) return;
  const r = resolveItem(it);
  if(r.p && it.tid){ const t = r.p.tasks.find(x => x.id === it.tid); t.done = on; t.doneAt = on ? now() : null; persist(r.p); }
  else if(r.g){ r.g.done = on; r.g.doneAt = on ? now() : null; saveGtd(r.g); }
  else if(r.p && r.r){
    if(on){ const at = now(); r.r.log.push(at); it.logAt = at; }
    else if(it.logAt){ r.r.log = r.r.log.filter(x => x !== it.logAt); it.logAt = null; }
    persist(r.p);
  }
  it.done = on; it.doneAt = on ? now() : null;
  saveDay(d);
}
function openPicker(){
  const inToday = new Set(getDay(dayStr()).items.map(i => i.tid || i.rid || i.gid).filter(Boolean));
  const groups = [...list('active'), ...list('running')].map(p => {
    const tasks = p.tasks.filter(t => !t.done && !inToday.has(t.id)).map(t => ({p, t}));
    const routs = p.status === 'running' ? p.routines.filter(r => countNow(r) < r.times && !inToday.has(r.id)).map(r => ({p, r})) : [];
    return {p, items:[...tasks, ...routs]};
  }).filter(g => g.items.length);
  const gn = S.gtd.filter(g => !g.done && g.list === 'next' && !inToday.has(g.id)).map(g => ({g}));
  if(gn.length) groups.push({p:{name:'الصندوق: الخطوة التالية'}, items:gn});
  if(!groups.length){ toast('لا توجد مهام مفتوحة في مشاريعك. أضف مهام من صفحة المشروع.'); return; }
  let n = 0; const flat = [];
  openModal(`<h2>أضف إلى اليوم من مشاريعي</h2><div class="picker">${groups.map(g => `<div class="grp-h">${esc(g.p.name)}</div>${g.items.map(x => { flat.push(x); const i = n++;
    return `<label class="chk"><input type="checkbox" data-i="${i}"><span>${esc(x.t ? x.t.text : x.r ? x.r.text : x.g.title)}${x.r ? ` <span class="fq">${freqLabel(x.r)}</span>` : ''}</span></label>`; }).join('')}`).join('')}</div>
    <div class="mb"><button class="btn primary" id="pickAdd">أضف المحدد</button><button class="btn ghost" data-act="close-modal">إلغاء</button></div>`);
  $('#pickAdd').onclick = () => {
    const sel = $$('#modalBox input:checked').map(c => flat[+c.dataset.i]);
    if(!sel.length){ closeModal(); return; }
    const d = getDay(dayStr());
    d.items = [...d.items, ...sel.map(x => x.g ? {id:uid(), text:x.g.title, done:false, doneAt:null, gid:x.g.id} : {id:uid(), text:x.t ? x.t.text : x.r.text, done:false, doneAt:null, pid:x.p.id, tid:x.t ? x.t.id : null, rid:x.r ? x.r.id : null})];
    closeModal(); saveDay(d); toast(`أُضيفت ${sel.length} إلى اليوم`);
  };
}

/* ================= بطاقة مشروع ================= */
function pcard(p){
  const id = esc(p.id), st = p.status, owner = isOwner();
  let body = '', chips = kindChip(p);
  if(st === 'active'){
    const pr = progress(p), nd = p.tasks.filter(t => t.done).length, nx = p.tasks.find(t => !t.done), wk = doneThisWeek(p);
    body = `<div class="pc-prog"><span class="pc-pct">${pr}%</span>${bar(pr, 'var(--k)')}</div>
      <div class="pc-meta">${nd} من ${p.tasks.length} مهمة${wk ? ` · ${wk} هذا الأسبوع` : ''} · آخر نشاط ${ago(p.updatedAt)}</div>
      ${owner && nx ? `<div class="pc-next"><small>التالي</small>${esc(nx.text)}</div>` : ''}
      ${!owner && p.doneDef ? `<div class="pc-goal"><small>الهدف</small>${esc(p.doneDef)}</div>` : ''}`;
    if(daysSince(p.updatedAt) >= 7) chips += `<span class="chip warn">لا نشاط ${daysTxt(daysSince(p.updatedAt))}</span>`;
  }
  if(st === 'running'){
    const a = adherence(p), due = p.routines.filter(r => countNow(r) < r.times).length, l = lastFollow(p);
    body = p.routines.length ? `<div class="pc-prog"><span class="pc-pct">${a}%</span>${bar(a, 'var(--k)')}</div>
      <div class="pc-meta">التزام المتابعة الآن · ${due ? `${due} مستحقة` : 'مكتملة'}${l ? ` · آخر متابعة ${ago(l)}` : ''}</div>`
      : `<div class="pc-meta">لم تُضف مهام المتابعة بعد</div>`;
    if(p.routines.length && (!l || daysSince(l) >= 7)) chips += '<span class="chip warn">متابعة متأخرة</span>';
  }
  if(p.deadline && st !== 'done'){ const late = new Date(p.deadline + 'T23:59:59') < new Date(); chips += `<span class="chip ${late ? 'red' : ''}">${late ? 'تجاوز الموعد' : 'الموعد ' + fmtShort(p.deadline)}</span>`; }
  return `<article class="pcard k-${p.kind}" data-open="${id}" tabindex="0" role="button" aria-label="افتح ${esc(p.name)}، ${KIND[p.kind].label}">
    <div class="pc-top">${kicon(p.kind)}<h3>${esc(p.name)}</h3></div>${body}<div class="chips">${chips}</div></article>`;
}
function doneBlock(){
  const d = list('done'); if(!d.length) return '';
  return `<details class="done-sec"><summary><span class="dot" style="--c:var(--s-done)"></span>منجزة <span class="n">${d.length}</span></summary>
    <ul class="mini-list">${d.map(p => `<li class="k-${p.kind}" data-open="${esc(p.id)}"><span>${esc(p.name)}</span>${kindChip(p)}<span class="muted">${p.doneAt ? fmt(p.doneAt) : ''}</span></li>`).join('')}</ul></details>`;
}
const sec = (st, items, extra = '') => `<section class="psec"><h2><span class="dot" style="--c:${STATUS[st].c}"></span>${STATUS[st].label} ${extra}</h2>
  ${items.length ? `<div class="pgrid">${items.map(pcard).join('')}</div>` : `<div class="col-empty">${st === 'active' ? 'لا شيء في مرحلة البناء. ابدأ فكرة من صفحة «الأفكار».' : 'لا مشاريع في المتابعة بعد.'}</div>`}</section>`;
const firstRun = () => `<div class="empty-state"><h2>ابدأ بتسجيل أفكارك</h2><p>كل فكرة تذهب إلى «الأفكار» حتى يأتي دورها، ثم تنقلها إلى «مشاريعي» حين تبدأ العمل عليها.</p><button class="btn primary" data-act="new">+ أضف فكرة</button> <button class="btn" data-act="import">استيراد من ملف</button></div>`;

/* ================= مشاريعي ================= */
function renderProjects(){
  const act = list('active'), run = list('running'), max = S.meta.maxActive;
  setHead('مشاريعي', 'ما تعمل عليه الآن. اضغط على أي مشروع لتفاصيله.'); $('#vTools').innerHTML = kindLegend();
  if(!act.length && !run.length && !list('done').length){ $('#view').innerHTML = S.projects.length ? `<div class="empty-state"><h2>لا يوجد مشروع تعمل عليه</h2><p>اختر فكرة من صفحة «الأفكار» وابدأ العمل عليها.</p><button class="btn primary" data-view="ideas">افتح الأفكار</button></div>` : firstRun(); return; }
  $('#view').innerHTML = sec('active', act, `<span class="lim ${act.length >= max ? 'full' : ''}" title="الحد الأقصى">${act.length}/${max}</span>`)
    + sec('running', run, `<span class="n">${run.length}</span>`) + doneBlock();
}

/* ================= الأفكار: تكسب، ومشروع دعوي ================= */
function renderIdeas(){
  const full = list('active').length >= S.meta.maxActive, ideas = list('idea', ideaTab);
  setHead('الأفكار', 'مرتبة حسب الأولوية. لا يراها المنتور.');
  $('#view').innerHTML = `<div class="ktabs" role="tablist">${Object.entries(KIND).map(([k, v]) => `<button role="tab" aria-selected="${ideaTab === k}" class="${ideaTab === k ? 'on' : ''}" data-act="itab" data-k="${k}" style="--c:${v.c}">${kicon(k)}${v.label} <span class="n">${list('idea', k).length}</span></button>`).join('')}</div>
    <p class="ktab-note">${KIND[ideaTab].note}</p>
    <form class="qadd-top" data-form="idea"><input class="inp" data-keep="qadd" name="t" placeholder="${ideaTab === 'earn' ? 'فكرة مشروع يكسب' : 'فكرة مشروع دعوي'}؟ اكتب اسمها ثم Enter" aria-label="اسم فكرة جديدة"><button class="btn primary">إضافة</button></form>
    ${full && ideas.length ? `<p class="note-line">مرحلة البناء ممتلئة (${list('active').length}/${S.meta.maxActive}): أنهِ مشروعاً أو انقله إلى المتابعة قبل أن تبدأ فكرة جديدة.</p>` : ''}
    ${ideas.length ? `<ol class="ideas k-${ideaTab}">${ideas.map((p, i) => `<li class="idea-row k-${p.kind}" data-open="${esc(p.id)}" tabindex="0">
      <span class="rank">${i + 1}</span>
      <div class="ir-main"><b>${esc(p.name)}</b>${p.idea ? `<small>${esc(p.idea)}</small>` : ''}</div>
      <span class="chip score" title="نقطة الأولوية">${score(p)}</span>
      <span class="chip hide-m">${estText(p)}</span>
      <button class="btn sm" data-act="start" data-id="${esc(p.id)}" ${full ? 'disabled title="مرحلة البناء ممتلئة"' : ''}>ابدأ العمل عليها</button>
    </li>`).join('')}</ol>` : `<div class="col-empty">لا أفكار بعد في «${KIND[ideaTab].label}». اكتب أول فكرة في الأعلى.</div>`}`;
}

/* ================= العادات ================= */
function weekDays(off){
  const d = new Date(); d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - (d.getDay() + 6) % 7 + off * 7);
  return [...Array(7)].map((_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return dayStr(x); });
}
function streak(h){
  let k = dayStr(), n = 0;
  if(!h.log[k]) k = addDays(k, -1);
  while(h.log[k]){ n++; k = addDays(k, -1); }
  return n;
}
function pct30(h){
  const today = dayStr(), start = [addDays(today, -29), dayStr(h.createdAt)].sort().pop();
  let total = 0, got = 0;
  for(let k = start; k <= today; k = addDays(k, 1)){ total++; if(h.log[k]) got++; }
  return total ? Math.round(got / total * 100) : 0;
}
function renderHabits(){
  setHead('العادات', 'علّم كل يوم أنجزت فيه العادة.');
  const days = weekDays(habitWeek), today = dayStr(), hs = S.habits;
  const doneToday = hs.filter(h => h.log[today]).length;
  const range = `${fmtShort(days[0])} - ${fmtShort(days[6])}`;
  $('#view').innerHTML = `<div class="hab-top">
      <div class="hab-nav"><button class="btn sm" data-act="hweek" data-d="-1" aria-label="الأسبوع السابق">›</button><b>${habitWeek === 0 ? 'هذا الأسبوع' : range}</b><button class="btn sm" data-act="hweek" data-d="1" ${habitWeek >= 0 ? 'disabled' : ''} aria-label="الأسبوع التالي">‹</button>${habitWeek ? '<button class="btn sm ghost" data-act="hweek" data-d="0">العودة لهذا الأسبوع</button>' : ''}</div>
      ${hs.length ? `<span class="muted">اليوم: ${doneToday} من ${hs.length}</span>` : ''}
    </div>
    ${hs.length ? `<div class="hab-wrap"><table class="hab"><thead><tr><th class="hn">العادة</th>${days.map(d => `<th class="${d === today ? 'tday' : ''}"><small>${dateOf(d).toLocaleDateString('ar-MA', {weekday:'narrow'})}</small>${dateOf(d).getDate()}</th>`).join('')}<th class="hide-m">السلسلة</th><th class="hide-m">آخر 30 يوماً</th></tr></thead>
      <tbody>${hs.map(h => `<tr><td class="hn"><button class="hname" data-act="hedit" data-id="${esc(h.id)}">${esc(h.name)}</button><small class="hsub show-m">${streak(h) ? 'سلسلة ' + daysTxt(streak(h)) + ' · ' : ''}${pct30(h)}% في 30 يوماً</small></td>
        ${days.map(d => { const on = !!h.log[d], fut = d > today; return `<td class="${d === today ? 'tday' : ''}"><button class="hc ${on ? 'on' : ''}" data-act="htoggle" data-id="${esc(h.id)}" data-d="${d}" ${fut ? 'disabled' : ''} aria-pressed="${on}" aria-label="${esc(h.name)}: ${fmtShort(d)}">${on ? '✓' : ''}</button></td>`; }).join('')}
        <td class="num hide-m">${streak(h) ? daysTxt(streak(h)) : '—'}</td><td class="num hide-m">${pct30(h)}%</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="empty-state slim"><h2>لا عادات بعد</h2><p>أضف عادة تريد بناءها، ثم علّم كل يوم تنجزها فيه.</p></div>'}
    <form class="qadd-top hadd" data-form="habit"><input class="inp" data-keep="hadd" name="t" placeholder="عادة جديدة: ورد القرآن، رياضة 20 دقيقة، قراءة 10 صفحات…" aria-label="عادة جديدة"><button class="btn">إضافة عادة</button></form>`;
}
function openHabitEdit(h){
  openModal(`<h2>تعديل العادة</h2><form id="hForm"><label class="fld"><span>الاسم</span><input class="inp" name="name" value="${esc(h.name)}" required></label>
    <p class="muted" style="font-size:13px">بدأت ${fmt(h.createdAt)} · السلسلة الحالية: ${streak(h) ? daysTxt(streak(h)) : '—'} · آخر 30 يوماً: ${pct30(h)}%</p>
    <div class="mb"><button class="btn primary">حفظ</button><button type="button" class="btn ghost danger" id="hDel">حذف العادة</button><button type="button" class="btn ghost" data-act="close-modal">إلغاء</button></div></form>`);
  $('#hForm').addEventListener('submit', e => { e.preventDefault(); const v = e.target.name.value.trim(); if(!v) return; h.name = v; closeModal(); saveHabit(h); });
  $('#hDel').onclick = async () => {
    if(!(await confirmBox(`حذف العادة «${h.name}» وكل سجلّها؟`, 'حذف', true))) return;
    S.habits = S.habits.filter(x => x !== h); store.remove('habits', h.id).catch(failSave); render();
  };
}

/* ================= المالية: فلوسي (دخل، مصاريف ثابتة ومتغيرة، ادخار) وفلوس المشاريع ================= */
const monthKey = d => { const x = d ? new Date(d) : new Date(); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}`; };
const addMonths = (k, n) => { const [y, m] = k.split('-').map(Number); return monthKey(new Date(y, m - 1 + n, 15)); };
const monthsBetween = (a, b) => { const [ay, am] = a.split('-').map(Number), [by, bm] = b.split('-').map(Number); return (by - ay) * 12 + (bm - am); };
const monthName = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 15).toLocaleDateString('ar-MA', {month:'long', year:'numeric'}); };
const money = n => (Math.round((+n || 0) * 100) / 100).toLocaleString('en-US', {maximumFractionDigits:2}) + ' درهم';
const sumA = a => (a || []).reduce((s, l) => s + (+l.amount || 0), 0);
const normLine = l => ({id:String(l.id || uid()), label:String(l.label || '').trim() || '—', amount:Math.max(0, Math.round((+l.amount || 0) * 100) / 100), date:/^\d{4}-\d\d-\d\d$/.test(l.date || '') ? l.date : null});
const normPM = v => ({income:(v && v.income || []).map(normLine), expenses:(v && v.expenses || []).map(normLine), draw:(v && v.draw || []).map(normLine)});
const normMonth = d => ({id:'m-' + d.month, month:d.month, income:(d.income || []).map(normLine), fixed:(d.fixed || []).map(normLine), variable:(d.variable || []).map(normLine),
  projects:Object.fromEntries(Object.entries(d.projects && typeof d.projects === 'object' ? d.projects : {}).map(([pid, v]) => [pid, normPM(v)]))});
const normGoal = g => ({id:String(g.id || uid()), name:String(g.name || 'هدف'), target:Math.max(0, +g.target || 0), deadline:/^\d{4}-\d\d$/.test(g.deadline || '') ? g.deadline : '',
  createdAt:g.createdAt || now(), log:(Array.isArray(g.log) ? g.log : []).filter(x => x && isFinite(+x.amount)).map(x => ({id:String(x.id || uid()), at:x.at || now(), amount:+x.amount}))});
const goalSaved = g => Math.max(0, g.log.reduce((s, x) => s + x.amount, 0));
// ما أخذته من المشاريع لنفسي يدخل في دخلي الشخصي تلقائياً
const drawsOf = m => Object.entries(m.projects || {}).map(([pid, v]) => ({pid, p:byId(pid), amount:sumA(v.draw)})).filter(x => x.amount > 0);
const personal = m => { const draws = drawsOf(m).reduce((s, x) => s + x.amount, 0), inc = sumA(m.income) + draws, fix = sumA(m.fixed), vari = sumA(m.variable);
  return {inc, fix, vari, out:fix + vari, sav:inc - fix - vari, draws}; };
// شهر بلا بيانات: الشهر الحالي أو القادم ينقل الدخل والمصاريف الثابتة من آخر شهر مسجّل
function getMonth(k){
  if(S.money.months[k]) return S.money.months[k];
  const m = {id:'m-' + k, month:k, income:[], fixed:[], variable:[], projects:{}, virtual:true};
  if(k >= monthKey()){
    const prev = Object.keys(S.money.months).filter(x => x < k).sort().pop();
    if(prev){ const p = S.money.months[prev]; m.income = p.income.map(l => ({...l})); m.fixed = p.fixed.map(l => ({...l})); m.from = prev; }
  }
  return m;
}
function saveMonth(m){
  if(!isOwner()) return;
  const d = {id:'m-' + m.month, month:m.month, income:m.income, fixed:m.fixed, variable:m.variable, projects:m.projects || {}};
  S.money.months[m.month] = normMonth(d);
  store.save('money', plain(d)).catch(failSave); render();
}
function saveGoals(){ if(!isOwner()) return; store.save('money', plain({id:'goals', items:S.money.goals})).catch(failSave); render(); }
// قائمة داخل الشهر: income / fixed / variable، أو p:<pid>:income|expenses|draw لمشروع
function listRef(m, t){
  if(!t.startsWith('p:')) return {get:() => m[t], set:v => { m[t] = v; }};
  const [, pid, key] = t.split(':'); m.projects = m.projects || {};
  const P = m.projects[pid] = m.projects[pid] || {income:[], expenses:[], draw:[]};
  return {get:() => P[key], set:v => { P[key] = v; }};
}
const MTYPE = {
  income:    {t:'الدخل', ph:'مثلاً: الراتب', c:'var(--s-running)'},
  fixed:     {t:'المصاريف الثابتة', ph:'مثلاً: الكراء، الإنترنت، الماء والكهرباء', c:'var(--k-earn)'},
  variable:  {t:'المصاريف المتغيرة', ph:'مثلاً: ملابس، تنقل، خرجة', c:'#e07a5f', dated:true},
  pincome:   {t:'مداخيل المشروع', ph:'مثلاً: مبيعات، طلبية', c:'var(--s-running)', dated:true},
  pexpenses: {t:'مصاريف المشروع', ph:'مثلاً: مواد أولية، تغليف، إشهار', c:'#e07a5f', dated:true},
  pdraw:     {t:'أخذتُ لنفسي', ph:'مثلاً: أجرتي من المشروع', c:'var(--acc)'}
};
const mtypeOf = t => t.startsWith('p:') ? MTYPE['p' + t.split(':')[2]] : MTYPE[t];
function lineList(m, t, k, extra = ''){
  const T = mtypeOf(t), arr0 = listRef(m, t).get(), cur = monthKey();
  const arr = T.dated ? arr0.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')) : arr0;
  const dDef = k === cur ? dayStr() : `${k}-01`;
  return `${arr.length || extra ? `<ul class="mlines">${extra}${arr.map(l => `<li data-act="medit" data-t="${t}" data-id="${esc(l.id)}" tabindex="0"><span class="ml">${esc(l.label)}${l.date ? ` <small>${fmtShort(l.date)}</small>` : ''}</span><b>${money(l.amount)}</b><button class="icon" data-act="mdel" data-t="${t}" data-id="${esc(l.id)}" title="حذف" aria-label="حذف ${esc(l.label)}">×</button></li>`).join('')}</ul>` : '<p class="ok-line">لا شيء بعد.</p>'}
    <form class="maddrow" data-form="mline" data-t="${t}"><input class="inp" name="t" placeholder="${T.ph}" aria-label="الوصف"><input class="inp num" name="a" type="number" min="0" step="0.01" inputmode="decimal" placeholder="المبلغ" aria-label="المبلغ">${T.dated ? `<input class="inp dt" name="d" type="date" value="${dDef}" aria-label="التاريخ">` : ''}<button class="btn sm">إضافة</button></form>`;
}
const monthNav = (k, cur) => `<div class="hab-top"><div class="hab-nav"><button class="btn sm" data-act="mweek" data-d="-1" aria-label="الشهر السابق">›</button><b>${monthName(k)}</b><button class="btn sm" data-act="mweek" data-d="1" ${k >= addMonths(cur, 1) ? 'disabled' : ''} aria-label="الشهر التالي">‹</button>${k !== cur ? '<button class="btn sm ghost" data-act="mweek" data-d="0">العودة لهذا الشهر</button>' : ''}</div></div>`;
let moneyTab = ls('mashari3-moneytab', 'me');
function renderMoney(){
  const cur = monthKey(), k = moneyMonth = moneyMonth || cur, m = getMonth(k);
  setHead('المالية', 'لا يراها المنتور.');
  const tabs = `<div class="ktabs mtabs" role="tablist">${[['me', 'فلوسي'], ['proj', 'فلوس المشاريع']].map(([id, l]) => `<button role="tab" aria-selected="${moneyTab === id}" class="${moneyTab === id ? 'on' : ''}" data-act="mtab" data-k="${id}" style="--c:${id === 'me' ? 'var(--s-running)' : 'var(--k-earn)'}">${l}</button>`).join('')}</div>`;
  $('#view').innerHTML = tabs + monthNav(k, cur) + (moneyTab === 'proj' ? moneyProjects(m, k) : moneyMe(m, k, cur));
}
function moneyMe(m, k, cur){
  const {inc, fix, vari, sav} = personal(m);
  const base = Math.max(inc, fix + vari) || 1, w = v => (Math.max(0, v) / base * 100).toFixed(2);
  const toGoals = S.money.goals.reduce((s, g) => s + g.log.filter(x => monthKey(x.at) === k).reduce((a, x) => a + x.amount, 0), 0);
  const drawRows = drawsOf(m).map(x => `<li class="derived" data-act="mtab" data-k="proj" tabindex="0"><span class="ml">${x.p ? kicon(x.p.kind) : ''} من ${esc(x.p ? x.p.name : 'مشروع')}</span><b>${money(x.amount)}</b><span class="icon" aria-hidden="true"></span></li>`).join('');
  const panel = (type, extra = '', total) => { const T = MTYPE[type];
    return `<section class="panel mpanel" style="--c:${T.c}"><h2><span class="dot" style="--c:${T.c}"></span>${T.t}<span class="n msum">${money(total ?? sumA(m[type]))}</span></h2>${lineList(m, type, k, extra)}</section>`; };
  const goals = S.money.goals.map(g => {
    const saved = goalSaved(g), pct = g.target ? Math.min(100, Math.round(saved / g.target * 100)) : 0, left = Math.max(0, g.target - saved);
    let per = '';
    if(g.deadline && left > 0){ const n = monthsBetween(cur, g.deadline) + 1; per = n > 0 ? `خاصك تخزن ${money(Math.ceil(left / n))} في الشهر حتى ${monthName(g.deadline)}` : 'فات الموعد'; }
    return `<div class="goal"><div class="goal-h"><button class="hname" data-act="gedit" data-id="${esc(g.id)}">${esc(g.name)}</button><span class="gpct">${pct}%</span></div>
      ${bar(pct, 'var(--s-running)')}
      <div class="goal-f"><small>${money(saved)} من ${money(g.target)} · ${left ? 'باقي ' + money(left) : 'تمّ الهدف ✓'}${per ? `<br>${per}` : ''}</small><button class="btn sm" data-act="gadd" data-id="${esc(g.id)}">+ أضف مبلغاً</button></div></div>`;
  }).join('');
  // حصيلة السنة: الأشهر المسجّلة من سنة الشهر المعروض
  const Y = k.slice(0, 4), yKeys = Object.keys(S.money.months).filter(x => x.startsWith(Y) && x <= cur).sort();
  const yT = yKeys.map(x => personal(S.money.months[x])), n = yT.length;
  const ySav = yT.reduce((s, t) => s + t.sav, 0), yOut = yT.reduce((s, t) => s + t.out, 0);
  const allSav = Object.keys(S.money.months).filter(x => x <= cur).reduce((s, x) => s + personal(S.money.months[x]).sav, 0);
  const hist = yKeys.slice().reverse().map(x => { const t = personal(S.money.months[x]);
    return `<tr data-act="mgo" data-k="${x}" class="${x === k ? 'on' : ''}"><td>${monthName(x)}</td><td>${money(t.inc)}</td><td>${money(t.out)}</td><td class="${t.sav < 0 ? 'neg' : 'pos'}">${money(t.sav)}</td></tr>`; }).join('');
  return `${m.from ? `<p class="note-line mfrom">نقلتُ الدخل والمصاريف الثابتة من ${monthName(m.from)}. عدّلها إذا تغيّرت.</p>` : ''}
    <div class="ostats mstats">
      <div class="stat"><b style="color:var(--s-running)">${money(inc)}</b><span>الدخل</span></div>
      <div class="stat"><b style="color:var(--k-earn)">${money(fix)}</b><span>المصاريف الثابتة</span></div>
      <div class="stat"><b style="color:#e07a5f">${money(vari)}</b><span>المصاريف المتغيرة</span></div>
      <div class="stat ${sav < 0 ? 'neg' : 'pos'}"><b>${money(sav)}</b><span>${sav < 0 ? 'عجز هذا الشهر' : 'الادخار'}${inc ? ` · ${Math.round(sav / inc * 100)}% من الدخل` : ''}</span></div>
    </div>
    ${inc || fix || vari ? `<div class="mbar" role="img" aria-label="توزيع الدخل"><i style="width:${w(fix)}%;background:var(--k-earn)"></i><i style="width:${w(vari)}%;background:#e07a5f"></i><i style="width:${w(sav)}%;background:var(--s-running)"></i></div>
    <div class="mlegend"><span><i style="background:var(--k-earn)"></i>ثابتة</span><span><i style="background:#e07a5f"></i>متغيرة</span><span><i style="background:var(--s-running)"></i>ادخار</span>${toGoals ? `<span class="muted">وضعتَ ${money(toGoals)} في الأهداف هذا الشهر</span>` : ''}</div>` : ''}
    <div class="mgrid">${panel('income', drawRows, inc)}${panel('fixed')}${panel('variable')}</div>
    ${n ? `<section class="panel year"><h2>حصيلة ${Y} <span class="n">${n === 1 ? 'شهر واحد مسجّل' : n === 2 ? 'شهران مسجّلان' : `${n} أشهر مسجّلة`}</span></h2>
      <div class="ystats">
        <div><b class="${ySav < 0 ? 'neg' : 'pos'}">${money(ySav)}</b><span>ادخار السنة</span></div>
        <div><b>${money(yOut / n)}</b><span>متوسط المصاريف في الشهر</span></div>
        <div><b class="${ySav < 0 ? 'neg' : 'pos'}">${money(ySav / n)}</b><span>متوسط الادخار في الشهر</span></div>
        <div><b class="${allSav < 0 ? 'neg' : 'pos'}">${money(allSav)}</b><span>مجموع ما ادخرتُه</span></div>
      </div>
      ${n > 1 ? `<details class="yhist"><summary>تفاصيل الأشهر</summary><div class="hab-wrap plain"><table class="mhist"><thead><tr><th>الشهر</th><th>الدخل</th><th>المصاريف</th><th>الادخار</th></tr></thead><tbody>${hist}</tbody></table></div></details>` : ''}
    </section>` : ''}
    <section class="panel goals"><h2>أهداف الادخار <span class="n">${S.money.goals.length || ''}</span></h2>
      ${goals || '<p class="ok-line">أضف شيئاً تريد أن تجمع له المال: سيارة، حاسوب، حج، صندوق طوارئ…</p>'}
      <form class="maddrow" data-form="goal"><input class="inp" name="t" placeholder="هدف جديد" aria-label="اسم الهدف"><input class="inp num" name="a" type="number" min="0" step="1" inputmode="decimal" placeholder="المبلغ المطلوب" aria-label="المبلغ المطلوب"><input class="inp dt" name="d" type="month" aria-label="الموعد (اختياري)" title="الموعد (اختياري)"><button class="btn sm">إضافة</button></form>
    </section>`;
}
// فلوس المشاريع: مداخيل ومصاريف كل مشروع، الربح، ما أخذته لنفسي، والباقي يبقى في المشروع لإعادة استثماره
function projBalance(pid, upTo){
  let bal = 0, yProfit = 0; const Y = upTo.slice(0, 4);
  Object.keys(S.money.months).filter(x => x <= upTo).forEach(x => { const v = (S.money.months[x].projects || {})[pid]; if(!v) return;
    const pr = sumA(v.income) - sumA(v.expenses); bal += pr - sumA(v.draw); if(x.startsWith(Y)) yProfit += pr; });
  return {bal, yProfit};
}
function moneyProjects(m, k){
  const withData = new Set(Object.keys(S.money.months).filter(x => x <= k).flatMap(x => Object.keys(S.money.months[x].projects || {})));
  const ps = S.projects.filter(p => p.kind === 'earn' && (['active', 'running'].includes(p.status) || withData.has(p.id)))
    .sort((a, b) => (['active', 'running'].includes(b.status) ? 1 : 0) - (['active', 'running'].includes(a.status) ? 1 : 0));
  if(!ps.length) return '<div class="empty-state slim"><h2>لا مشاريع «تكسب» جارية</h2><p>حين تبدأ العمل على مشروع من نوع «تكسب»، يظهر هنا لتسجّل مداخيله ومصاريفه.</p></div>';
  const tIn = ps.reduce((s, p) => s + sumA(((m.projects || {})[p.id] || {}).income), 0), tEx = ps.reduce((s, p) => s + sumA(((m.projects || {})[p.id] || {}).expenses), 0);
  const tDr = ps.reduce((s, p) => s + sumA(((m.projects || {})[p.id] || {}).draw), 0);
  return `<p class="ktab-note">فلوس المشروع منفصلة عن فلوسك. الربح يبقى في المشروع لتعيد استثماره، وما تأخذه لنفسك فقط يدخل في «فلوسي».</p>
    ${ps.length > 1 ? `<div class="ostats mstats"><div class="stat"><b style="color:var(--s-running)">${money(tIn)}</b><span>مداخيل المشاريع</span></div><div class="stat"><b style="color:#e07a5f">${money(tEx)}</b><span>مصاريف المشاريع</span></div><div class="stat ${tIn - tEx < 0 ? 'neg' : 'pos'}"><b>${money(tIn - tEx)}</b><span>الربح هذا الشهر</span></div><div class="stat"><b style="color:var(--acc)">${money(tDr)}</b><span>أخذتُه لنفسي</span></div></div>` : ''}
    ${ps.map(p => { const v = normPM((m.projects || {})[p.id]), pin = sumA(v.income), pex = sumA(v.expenses), pr = pin - pex, dr = sumA(v.draw), {bal, yProfit} = projBalance(p.id, k);
      return `<section class="panel pmoney k-${p.kind}"><h2>${kicon(p.kind)}<button class="hname" data-open="${esc(p.id)}">${esc(p.name)}</button><span class="n">${STATUS[p.status].label}</span></h2>
        <div class="pm-nums"><div><span>المداخيل</span><b style="color:var(--s-running)">${money(pin)}</b></div><div><span>المصاريف</span><b style="color:#e07a5f">${money(pex)}</b></div><div><span>الربح</span><b class="${pr < 0 ? 'neg' : 'pos'}">${money(pr)}</b></div><div><span>أخذتُ لنفسي</span><b style="color:var(--acc)">${money(dr)}</b></div></div>
        <div class="pm-grid"><div><h3>${MTYPE.pincome.t}</h3>${lineList(m, `p:${p.id}:income`, k)}</div><div><h3>${MTYPE.pexpenses.t}</h3>${lineList(m, `p:${p.id}:expenses`, k)}</div></div>
        <div class="pm-draw"><h3>${MTYPE.pdraw.t} <small class="muted">يُضاف إلى دخلك في «فلوسي»</small></h3>${lineList(m, `p:${p.id}:draw`, k)}</div>
        <div class="pm-foot"><span>بقي في المشروع هذا الشهر: <b class="${pr - dr < 0 ? 'neg' : 'pos'}">${money(pr - dr)}</b></span><span>رأس مال المشروع الآن: <b class="${bal < 0 ? 'neg' : 'pos'}">${money(bal)}</b></span><span>ربح ${k.slice(0, 4)}: <b>${money(yProfit)}</b></span></div>
      </section>`; }).join('')}`;
}
function openLineEdit(t, id){
  const m = getMonth(moneyMonth || monthKey()), T = mtypeOf(t), l = listRef(m, t).get().find(x => x.id === id); if(!l) return;
  openModal(`<h2>${T.t}</h2><form id="lForm"><label class="fld"><span>الوصف</span><input class="inp" name="label" value="${esc(l.label)}" required></label>
    <div class="f2"><label class="fld"><span>المبلغ (درهم)</span><input class="inp" name="amount" type="number" min="0" step="0.01" inputmode="decimal" value="${l.amount}" required></label>
    ${T.dated ? `<label class="fld"><span>التاريخ</span><input class="inp" name="date" type="date" value="${esc(l.date || '')}"></label>` : ''}</div>
    <div class="mb"><button class="btn primary">حفظ</button><button type="button" class="btn ghost" data-act="close-modal">إلغاء</button></div></form>`);
  $('#lForm').addEventListener('submit', e => { e.preventDefault(); const f = e.target;
    l.label = f.label.value.trim() || l.label; l.amount = Math.max(0, Math.round((+f.amount.value || 0) * 100) / 100); if(f.date) l.date = f.date.value || l.date;
    closeModal(); saveMonth(m); });
}
function openGoalDeposit(g){
  openModal(`<h2>${esc(g.name)}</h2><p class="muted">جمعت ${money(goalSaved(g))} من ${money(g.target)}</p><form id="gForm"><label class="fld"><span>المبلغ (درهم)</span><input class="inp" name="amount" type="number" min="0" step="0.01" inputmode="decimal" required></label>
    <div class="mb"><button class="btn primary" value="add">أضف</button><button type="button" class="btn" id="gTake">سحبت منه</button><button type="button" class="btn ghost" data-act="close-modal">إلغاء</button></div></form>`);
  const go = sign => { const a = +$('#gForm').amount.value; if(!(a > 0)){ toast('اكتب المبلغ'); return; } g.log.push({id:uid(), at:now(), amount:sign * Math.round(a * 100) / 100}); closeModal(); saveGoals(); };
  $('#gForm').addEventListener('submit', e => { e.preventDefault(); go(1); });
  $('#gTake').onclick = () => go(-1);
}
function openGoalEdit(g){
  openModal(`<h2>تعديل الهدف</h2><form id="geForm"><label class="fld"><span>الاسم</span><input class="inp" name="name" value="${esc(g.name)}" required></label>
    <div class="f2"><label class="fld"><span>المبلغ المطلوب (درهم)</span><input class="inp" name="target" type="number" min="0" step="1" value="${g.target}" required></label>
    <label class="fld"><span>الموعد <span class="muted">(اختياري)</span></span><input class="inp" name="deadline" type="month" value="${esc(g.deadline)}"></label></div>
    <div class="mb"><button class="btn primary">حفظ</button><button type="button" class="btn ghost danger" id="geDel">حذف الهدف</button><button type="button" class="btn ghost" data-act="close-modal">إلغاء</button></div></form>`);
  $('#geForm').addEventListener('submit', e => { e.preventDefault(); const f = e.target; g.name = f.name.value.trim() || g.name; g.target = Math.max(0, +f.target.value || 0); g.deadline = f.deadline.value || ''; closeModal(); saveGoals(); });
  $('#geDel').onclick = async () => { if(!(await confirmBox(`حذف الهدف «${g.name}»؟`, 'حذف', true))) return; S.money.goals = S.money.goals.filter(x => x !== g); saveGoals(); };
}

/* ================= الصندوق: نظام GTD (الوارد، الخطوة التالية، في الانتظار، يوماً ما، مرجع) ================= */
const GLIST = {
  inbox:   {t:'الوارد', c:'var(--acc)', hint:'كل جديد يدخل هنا. افرز كل عنصر: شيء تفعله، أم تنتظره، أم لاحقاً، أم للحفظ فقط؟'},
  next:    {t:'الخطوة التالية', c:'var(--s-active)', hint:'أشياء تقدر تفعلها الآن، مرتبة حسب المشروع.'},
  waiting: {t:'في الانتظار', c:'var(--s-paused)', hint:'متوقفة على شخص آخر. تابعها في المراجعة الأسبوعية.'},
  someday: {t:'يوماً ما', c:'var(--s-done)', hint:'أفكار ودورات لوقت لاحق. لا تشغل بالك بها الآن.'},
  ref:     {t:'مرجع', c:'var(--mut)', hint:'روابط ومعلومات للحفظ، بلا مهمة.'}
};
let gtdTab = ls('mashari3-gtdtab', 'inbox');
const normGtd = g => ({id:String(g.id || uid()), title:String(g.title || g.url || 'بدون عنوان').trim().slice(0, 300), url:/^https?:\/\//i.test(String(g.url || '').trim()) ? String(g.url).trim() : '',
  summary:String(g.summary || '').trim(), why:String(g.why || '').trim(), list:GLIST[g.list] ? g.list : 'inbox', pid:g.pid || null,
  time:String(g.time || '').trim(), waiting:String(g.waiting || '').trim(), done:!!g.done, doneAt:g.doneAt || null, createdAt:g.createdAt || now()});
function saveGtd(g){ if(!isOwner()) return; if(!S.gtd.includes(g)) S.gtd.push(g); store.save('gtd', plain(g)).catch(failSave); render(); }
function removeGtd(g){ if(!isOwner()) return; S.gtd = S.gtd.filter(x => x !== g); store.remove('gtd', g.id).catch(failSave); render(); }
const LIST_ALIASES = [['next', /^(next|الخطوة|خطوة|افعل)/i], ['waiting', /^(wait|في الانتظار|انتظار)/i], ['someday', /^(some|يوم|ربما|لاحق)/i], ['ref', /^(ref|مرجع)/i]];
const listOf = v => { const s = String(v || '').trim(); for(const [k, re] of LIST_ALIASES) if(re.test(s)) return k; return 'inbox'; };
const nname = s => String(s || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').toLowerCase().replace(/\s+/g, ' ').trim();
const projByName = n => { const q = nname(n); if(!q) return null; return S.projects.find(p => nname(p.name) === q) || S.projects.find(p => { const x = nname(p.name); return x.includes(q) || q.includes(x); }) || null; };
const hostOf = u => { try{ return new URL(u).hostname.replace(/^www\./, ''); }catch(e){ return ''; } };
// يقبل كتلة JSON من Claude، أو روابط عادية (كل رابط في سطر)
function parsePaste(txt){
  const s = String(txt || '').trim(); let arr = null;
  const a = s.indexOf('['), b = s.lastIndexOf(']');
  if(a > -1 && b > a){ try{ arr = JSON.parse(s.slice(a, b + 1)); }catch(e){} }
  if(!Array.isArray(arr)){ const c = s.indexOf('{'), d = s.lastIndexOf('}'); if(c > -1 && d > c){ try{ const o = JSON.parse(s.slice(c, d + 1)); arr = Array.isArray(o.items) ? o.items : Array.isArray(o.gtd) ? o.gtd : [o]; }catch(e){} } }
  if(Array.isArray(arr)) return arr.filter(x => x && typeof x === 'object' && (x.title || x.url || x.link)).map(x => { const p = projByName(x.project);
    return normGtd({title:x.title, url:x.url || x.link, summary:x.summary || x.note, why:x.why, list:listOf(x.list), pid:p ? p.id : null, time:x.time, waiting:x.waiting}); });
  return s.split('\n').map(l => l.trim()).filter(l => l && !/^```/.test(l)).map(l => { const u = (l.match(/https?:\/\/\S+/) || [''])[0], t = l.replace(u, '').replace(/^[-•*\d.)\s]+/, '').trim();
    return normGtd({title:t || hostOf(u) || u, url:u, list:'inbox'}); });
}
function claudePrompt(){
  const ps = S.projects.filter(p => p.status !== 'done').map(p => `- ${p.name} (${KIND[p.kind].label}، ${STATUS[p.status].label})`).join('\n') || '- لا مشاريع بعد';
  return `أنت تساعدني في فرز ما أجمعه بطريقة GTD. سأرسل لك روابط ولقطات شاشة.

لكل عنصر:
1. افتح الرابط أو اقرأ الصورة. إذا لم تستطع فتح رابط فقل ذلك واعتمد على ما يظهر فيه.
2. اكتب عنواناً قصيراً بالعربية، وملخصاً من سطر أو سطرين، ولماذا قد يهمني.
3. صنّفه في قائمة واحدة:
   - next: خطوة تالية، شيء سأفعله فعلاً. اكتب العنوان كفعل واضح (مثلاً: «شاهد الدرس الأول من دورة …») وقدّر الوقت.
   - waiting: متوقف على شخص آخر، واذكر من.
   - someday: يوماً ما أو ربما، لوقت لاحق.
   - ref: مرجع للحفظ فقط، بلا مهمة.
4. إذا ارتبط بأحد مشاريعي فاكتب اسمه كما هو بالضبط.

مشاريعي الآن:
${ps}

كن صريحاً معي: إذا كان العنصر لا يخدم مشاريعي الحالية فضعه في someday أو اقترح حذفه، حتى لا أتشتت.

اعرض لي الفرز باختصار أولاً، ثم أعطني في النهاية كتلة كود واحدة بصيغة JSON فقط، بلا أي نص داخلها، هكذا:
[{"title":"","url":"","summary":"","why":"","list":"next","project":"","time":"","waiting":""}]
العناصر التي تقترح حذفها لا تضعها في الكتلة.`;
}
function copyText(t, okMsg){
  const fallback = () => openModal(`<h2>انسخ النص</h2><p class="muted">حدّد النص وانسخه.</p><textarea class="inp" rows="12" readonly>${esc(t)}</textarea><div class="mb"><button class="btn ghost" data-act="close-modal">إغلاق</button></div>`);
  try{ navigator.clipboard.writeText(t).then(() => toast(okMsg), fallback); }catch(e){ fallback(); }
}
function openPaste(){
  openModal(`<h2>لصق من Claude</h2><p class="muted" style="font-size:13px">انسخ الكتلة التي أعطاك Claude والصقها هنا. تقدر أيضاً تلصق روابط عادية، كل رابط في سطر، فتدخل إلى «الوارد».</p>
    <textarea class="inp" id="gPaste" rows="8" dir="auto" placeholder="الصق هنا"></textarea>
    <div class="mb"><button class="btn primary" id="gImport">إضافة</button><button class="btn ghost" data-act="close-modal">إلغاء</button></div>`);
  $('#gImport').onclick = () => {
    const items = parsePaste($('#gPaste').value);
    if(!items.length){ toast('لم أجد شيئاً لإضافته'); return; }
    items.forEach(g => { S.gtd.push(g); store.save('gtd', plain(g)).catch(failSave); });
    const by = {}; items.forEach(g => by[g.list] = (by[g.list] || 0) + 1);
    closeModal(); gtdTab = items[0].list; render();
    toast(`أُضيف ${items.length}: ` + Object.entries(by).map(([k, n]) => `${GLIST[k].t} ${n}`).join('، '));
  };
}
function openGtdEdit(g){
  const opts = S.projects.filter(p => p.status !== 'done' || p.id === g.pid);
  openModal(`<h2>تعديل</h2><form id="xForm">
    <label class="fld"><span>العنوان</span><input class="inp" name="title" value="${esc(g.title)}" required></label>
    <label class="fld"><span>الرابط</span><input class="inp" name="url" dir="ltr" value="${esc(g.url)}" placeholder="https://"></label>
    <label class="fld"><span>ملخص</span><textarea class="inp" name="summary" rows="2">${esc(g.summary)}</textarea></label>
    <label class="fld"><span>لماذا يهمني</span><textarea class="inp" name="why" rows="2">${esc(g.why)}</textarea></label>
    <div class="f2"><label class="fld"><span>القائمة</span><select class="inp" name="list">${Object.entries(GLIST).map(([k, v]) => `<option value="${k}" ${g.list === k ? 'selected' : ''}>${v.t}</option>`).join('')}</select></label>
    <label class="fld"><span>المشروع</span><select class="inp" name="pid"><option value="">بدون</option>${opts.map(p => `<option value="${esc(p.id)}" ${g.pid === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div>
    <div class="f2"><label class="fld"><span>الوقت المتوقع</span><input class="inp" name="time" value="${esc(g.time)}" placeholder="مثلاً: 20 دقيقة"></label>
    <label class="fld"><span>ينتظر من؟</span><input class="inp" name="waiting" value="${esc(g.waiting)}"></label></div>
    <div class="mb"><button class="btn primary">حفظ</button>${g.pid && byId(g.pid) ? '<button type="button" class="btn" id="xTask">حوّلها مهمة في المشروع</button>' : ''}<button type="button" class="btn ghost danger" id="xDel">حذف</button><button type="button" class="btn ghost" data-act="close-modal">إلغاء</button></div></form>`);
  const read = f => { Object.assign(g, {title:f.title.value.trim() || g.title, url:/^https?:\/\//i.test(f.url.value.trim()) ? f.url.value.trim() : '', summary:f.summary.value.trim(), why:f.why.value.trim(),
    list:GLIST[f.list.value] ? f.list.value : g.list, pid:f.pid.value || null, time:f.time.value.trim(), waiting:f.waiting.value.trim()}); };
  $('#xForm').addEventListener('submit', e => { e.preventDefault(); read(e.target); closeModal(); saveGtd(g); });
  $('#xDel').onclick = () => { closeModal(); removeGtd(g); };
  const t = $('#xTask'); if(t) t.onclick = () => { read($('#xForm')); closeModal(); gtdToTask(g); };
}
function gtdToTask(g){
  const p = byId(g.pid); if(!p) return;
  p.tasks.push({id:uid(), text:g.title, done:false, doneAt:null, createdAt:now()}); persist(p);
  if(g.url){ g.list = 'ref'; saveGtd(g); } else removeGtd(g);
  toast(`أُضيفت مهمة إلى «${p.name}»${g.url ? '، وبقي الرابط في «مرجع»' : ''}`);
}
function openReview(){
  const c = k => S.gtd.filter(g => !g.done && g.list === k).length;
  const steps = [`فرّغ «الوارد» (${c('inbox')}): افرز كل عنصر`, `راجع «الخطوة التالية» (${c('next')}): احذف ما لم يعد مهماً`, `راجع «في الانتظار» (${c('waiting')}): هل تحتاج تذكّر أحداً؟`,
    `ألقِ نظرة على «يوماً ما» (${c('someday')}): هل حان وقت شيء منها؟`, 'راجع مشاريعك: هل لكل مشروع في مرحلة البناء خطوة تالية واضحة؟'];
  openModal(`<h2>المراجعة الأسبوعية</h2><p class="muted" style="font-size:13px">ربع ساعة كل أسبوع تبقي كل شيء واضحاً.</p>
    <div class="picker">${steps.map(t => `<label class="chk"><input type="checkbox"><span>${t}</span></label>`).join('')}</div>
    <div class="mb"><button class="btn primary" id="rvDone">أنهيت المراجعة</button><button class="btn ghost" data-act="close-modal">لاحقاً</button></div>`);
  $('#rvDone').onclick = () => { S.meta.lastReview = now(); closeModal(); persistMeta(); toast('أحسنت، كل شيء واضح الآن'); };
}
function renderGtd(){
  setHead('الصندوق', 'روابطك وأفكارك مفرزة على طريقة GTD. لا يراه المنتور.');
  $('#vTools').innerHTML = '<button class="btn sm" data-act="gprompt">نسخ تعليمات Claude</button><button class="btn sm primary" data-act="gpaste">لصق من Claude</button>';
  const open = S.gtd.filter(g => !g.done), cnt = k => open.filter(g => g.list === k).length;
  if(!GLIST[gtdTab]) gtdTab = 'inbox';
  const lr = S.meta.lastReview, rd = lr ? daysSince(lr) : null;
  const items = open.filter(g => g.list === gtdTab).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const done = S.gtd.filter(g => g.done && g.list === gtdTab).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
  const row = g => { const p = g.pid ? byId(g.pid) : null, id = esc(g.id), chk = g.list === 'next' || g.list === 'waiting';
    return `<li class="gitem${g.done ? ' done' : ''}" data-act="xedit" data-id="${id}" tabindex="0">
      ${chk ? `<input type="checkbox" data-gdone="${id}" ${g.done ? 'checked' : ''} aria-label="${esc(g.title)}">` : `<span class="gdot" style="--c:${GLIST[g.list].c}"></span>`}
      <div class="gmain"><div class="gtitle">${g.url ? `<a href="${esc(g.url)}" target="_blank" rel="noopener noreferrer">${esc(g.title)}</a>` : esc(g.title)}</div>
        ${g.summary ? `<div class="gsum">${esc(g.summary)}</div>` : ''}${g.why && !g.done ? `<div class="gwhy">${esc(g.why)}</div>` : ''}
        <div class="chips">${p ? `<span class="chip kind k-${p.kind}">${KICON[p.kind]}${esc(p.name)}</span>` : ''}${g.time ? `<span class="chip">${esc(g.time)}</span>` : ''}${g.waiting ? `<span class="chip warn">ينتظر: ${esc(g.waiting)}</span>` : ''}${g.url ? `<span class="chip">${esc(hostOf(g.url))}</span>` : ''}</div>
        ${g.list === 'inbox' ? `<div class="gsort">${['next', 'waiting', 'someday', 'ref'].map(k => `<button class="btn sm" data-act="xmove" data-id="${id}" data-l="${k}" style="--c:${GLIST[k].c}"><span class="dot" style="--c:${GLIST[k].c}"></span>${GLIST[k].t}</button>`).join('')}<button class="btn sm ghost danger" data-act="xdel" data-id="${id}">حذف</button></div>` : ''}
      </div>
      <span class="row-act">${g.list === 'next' && !g.done ? `<button class="icon" data-act="xtoday" data-id="${id}" title="أضفها إلى اليوم" aria-label="أضفها إلى اليوم">☀</button>` : ''}<button class="icon" data-act="xdel" data-id="${id}" title="حذف" aria-label="حذف">×</button></span></li>`; };
  let body;
  if(!items.length) body = `<div class="col-empty">${gtdTab === 'inbox' ? 'الوارد فارغ. اضغط «لصق من Claude»، أو اكتب فكرة أو رابطاً في الأعلى.' : 'لا شيء هنا.'}</div>`;
  else if(gtdTab === 'next'){
    const groups = {}; items.forEach(g => { const k = g.pid && byId(g.pid) ? g.pid : ''; (groups[k] = groups[k] || []).push(g); });
    body = Object.keys(groups).sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1)).map(k => { const p = k ? byId(k) : null;
      return `<h3 class="ggrp">${p ? `${kicon(p.kind)}${esc(p.name)}` : 'عام'} <span class="n">${groups[k].length}</span></h3><ul class="glist">${groups[k].map(row).join('')}</ul>`; }).join('');
  } else body = `<ul class="glist">${items.map(row).join('')}</ul>`;
  $('#view').innerHTML = `${rd === null || rd >= 7 ? `<div class="carry"><span>${rd === null ? 'لم تقم بمراجعة أسبوعية بعد.' : `آخر مراجعة أسبوعية كانت منذ ${daysTxt(rd)}.`}</span><button class="btn sm" data-act="greview">ابدأ المراجعة</button></div>` : ''}
    <form class="qadd-top" data-form="gcap"><input class="inp" data-keep="gcap" name="t" placeholder="فكرة أو رابط سريع؟ اكتبه ثم Enter ليدخل إلى «الوارد»" aria-label="إضافة سريعة"><button class="btn">إضافة</button></form>
    <div class="ktabs gtabs" role="tablist">${Object.entries(GLIST).map(([k, v]) => `<button role="tab" aria-selected="${gtdTab === k}" class="${gtdTab === k ? 'on' : ''}" data-act="gtab" data-k="${k}" style="--c:${v.c}"><span class="dot" style="--c:${v.c}"></span>${v.t} <span class="n">${cnt(k) || ''}</span></button>`).join('')}</div>
    <p class="ktab-note">${GLIST[gtdTab].hint}</p>
    ${body}
    ${done.length ? `<details class="done-tasks gdone"><summary>المنجزة (${done.length})</summary><ul class="glist">${done.slice(0, 30).map(row).join('')}</ul></details>` : ''}
    ${rd !== null && rd < 7 ? `<p class="mnote">آخر مراجعة أسبوعية: ${ago(lr)} · <button class="linkbtn" data-act="greview">راجع الآن</button></p>` : ''}`;
}

/* ================= نظرة المنتور ================= */
function renderOverview(){
  const act = list('active'), run = list('running');
  setHead(S.meta.owner ? `مشاريع ${S.meta.owner}` : 'نظرة عامة', 'التقدم في المشاريع الجارية.'); $('#vTools').innerHTML = kindLegend();
  if(!act.length && !run.length && !list('done').length){ $('#view').innerHTML = '<div class="empty-state"><h2>لا مشاريع جارية بعد</h2><p>ستظهر هنا حين يبدأ العمل على مشروع.</p></div>'; return; }
  const work = S.projects.filter(p => WORK.includes(p.status));
  const feed = work.flatMap(p => p.tasks.filter(t => t.done && t.doneAt).map(t => ({p, t:t.text, at:t.doneAt})))
    .concat(work.flatMap(p => p.routines.flatMap(r => r.log.map(at => ({p, t:r.text, at, r:true})))))
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  const wk = work.flatMap(p => p.tasks).filter(t => t.done && t.doneAt && new Date(t.doneAt) >= weekAgo()).length;
  const last = work.map(p => p.updatedAt).sort().pop();
  $('#view').innerHTML = `<div class="ostats">
      <div class="stat"><b>${act.length}</b><span>في مرحلة البناء</span></div>
      <div class="stat"><b>${run.length}</b><span>في المتابعة والتطوير</span></div>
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
  const scroll = $('#drawer').scrollTop, O = isOwner(), st = p.status, id = esc(p.id), C = critFor(p);

  let stage = '';
  if(O){
    stage = st === 'idea'
      ? `<button class="btn primary" data-act="start" data-id="${id}">ابدأ العمل عليها</button>`
      : `<div class="stage" role="group" aria-label="المرحلة">${WORK.map(k => `<button class="${st === k ? 'on' : ''}" data-act="stage" data-s="${k}" data-id="${id}" style="--c:${STATUS[k].c}" aria-pressed="${st === k}">${STATUS[k].label}</button>`).join('')}</div>`;
  } else stage = `<span class="st-pill"><span class="dot" style="--c:${STATUS[st].c}"></span>${STATUS[st].label}</span>`;

  const facts = [];
  if(st === 'active' && p.startedAt) facts.push('بدأ ' + fmt(p.startedAt));
  if(st === 'running' && p.runningSince) facts.push('في المتابعة منذ ' + fmt(p.runningSince));
  if(st === 'done' && p.doneAt) facts.push('أُنجز ' + fmt(p.doneAt));
  if(st !== 'idea') facts.push('آخر نشاط ' + ago(p.updatedAt));

  const head = O
    ? `<div class="f"><textarea class="inp plain" data-f="idea" rows="1" placeholder="وصف قصير للفكرة">${esc(p.idea)}</textarea></div>`
    : (p.idea ? `<p class="desc">${esc(p.idea)}</p>` : '');

  const props = [];
  props.push(`<span>النوع</span>${O ? `<select class="inp" data-f="kind">${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${p.kind === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>` : `<span>${KIND[p.kind].label}</span>`}`);
  if(st !== 'idea'){
    props.push(`<span>متى ينتهي البناء؟</span>${O ? `<textarea class="inp" rows="1" data-f="doneDef" placeholder="نتيجة يمكن قياسها">${esc(p.doneDef)}</textarea>` : `<span>${esc(p.doneDef) || '—'}</span>`}`);
    if(st !== 'done') props.push(`<span>الموعد النهائي</span>${O ? `<input class="inp" type="date" data-f="deadline" value="${esc(p.deadline)}">` : `<span>${p.deadline ? fmt(p.deadline) : '—'}</span>`}`);
    if(st === 'running') props.push(`<span>ساعات المتابعة أسبوعياً</span>${O ? `<input class="inp" type="number" min="0" max="40" step="0.5" data-f="upkeepHours" value="${p.upkeepHours}">` : `<span>${p.upkeepHours || '—'}</span>`}`);
  }

  const open = p.tasks.filter(t => !t.done), done = p.tasks.filter(t => t.done), pr = progress(p);
  const inToday = new Set(getDay(dayStr()).items.map(i => i.tid).filter(Boolean));
  const taskRow = (t, i) => `<li class="${t.done ? 'done' : ''}">
      <input type="checkbox" data-toggle="${id}:${esc(t.id)}" ${t.done ? 'checked' : ''} ${O ? '' : 'disabled'} aria-label="${esc(t.text)}">
      <span>${esc(t.text)}${!t.done && O && inToday.has(t.id) ? ' <em class="tag">في اليوم</em>' : ''}${t.done && t.doneAt ? ` <small class="muted">${fmtShort(t.doneAt)}</small>` : ''}</span>
      ${O ? `<span class="row-act">${t.done ? '' : `${inToday.has(t.id) ? '' : `<button class="icon" data-act="totoday" data-id="${id}" data-t="${esc(t.id)}" title="أضفها إلى اليوم" aria-label="أضفها إلى اليوم">☀</button>`}${i === 0 ? '' : `<button class="icon" data-act="up" data-id="${id}" data-t="${esc(t.id)}" title="انقلها إلى الأعلى" aria-label="انقلها إلى الأعلى">↑</button>`}`}<button class="icon" data-act="deltask" data-id="${id}" data-t="${esc(t.id)}" title="حذف" aria-label="حذف المهمة">×</button></span>` : ''}</li>`;
  const tasksSec = st === 'idea' ? '' : `<section class="dr-s">
    <div class="sh"><h3>${st === 'running' ? 'مهام البناء' : 'المهام'}</h3><span class="n">${done.length} من ${p.tasks.length}</span></div>
    ${p.tasks.length ? bar(pr) : ''}
    ${O && st !== 'done' ? `<form class="addrow" data-form="task"><input class="inp" name="t" placeholder="+ أضف مهمة" aria-label="مهمة جديدة"></form>` : ''}
    ${open.length ? `<ul class="checks tasks">${open.map(taskRow).join('')}</ul>` : `<p class="ok-line">${p.tasks.length ? 'كل المهام منجزة.' : 'لا مهام بعد.'}</p>`}
    ${done.length ? `<details class="done-tasks"><summary>المنجزة (${done.length})</summary><ul class="checks tasks">${done.slice().reverse().map(taskRow).join('')}</ul></details>` : ''}
  </section>`;

  const ad = adherence(p);
  const counterBtn = r => { const c = countNow(r), full = c >= r.times;
    return `<button class="counter ${full ? 'ok' : ''}" data-act="rlog" data-id="${id}" data-r="${esc(r.id)}" ${O ? '' : 'disabled'} aria-label="${esc(r.text)}: ${Math.min(c, r.times)} من ${r.times}" title="${full ? 'مكتمل. اضغط للتراجع' : 'سجّل مرة'}">${full ? '✓ ' : O ? '+ ' : ''}${Math.min(c, r.times)}/${r.times}</button>`; };
  const routSec = st === 'running' || p.routines.length ? `<section class="dr-s">
    <div class="sh"><h3>المتابعة المتكررة</h3><span class="n">${p.routines.length ? 'التزام ' + ad + '%' : ''}</span></div>
    ${p.routines.length ? bar(ad, 'var(--s-running)') : ''}
    <ul class="checks">${p.routines.map(r => `<li class="${countNow(r) >= r.times ? 'full' : ''}">${counterBtn(r)}<span>${esc(r.text)} <span class="fq">${freqLabel(r)} · ${PERIOD_NOW[r.freq]}</span></span>
      ${O ? `<span class="row-act"><button class="icon" data-act="delr" data-id="${id}" data-r="${esc(r.id)}" title="حذف" aria-label="حذف">×</button></span>` : ''}</li>`).join('')}</ul>
    ${O ? `<form class="addrow" data-form="routine"><input class="inp" name="t" placeholder="+ مهمة متكررة: نشر، رد على الزبناء…" aria-label="مهمة متكررة جديدة"><select class="inp" name="f" aria-label="التكرار">${RF_OPTS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select><button class="btn sm">إضافة</button></form>` : ''}
  </section>` : '';

  const prioSec = O ? `<details class="dr-s prio" ${st === 'idea' ? 'open' : ''}><summary><h3>الأولوية</h3><span class="chip score">${score(p)}/100</span></summary>
    <div class="prio-grid">${Object.entries(C).map(([k, c]) => `<label><span>${c.label}</span><select class="inp" data-f="${k}">${[5,4,3,2,1].map(n => `<option value="${n}" ${p[k] === n ? 'selected' : ''}>${c.opts[n]}</option>`).join('')}</select></label>`).join('')}</div>
    <p class="muted est">الوقت التقديري ${estText(p)}</p></details>` : '';

  $('#drawer').className = 'drawer open k-' + p.kind;
  $('#drawer').innerHTML = `<header class="dr-h"><span class="dot" style="--c:${STATUS[st].c}"></span>
      <input class="dr-title" data-f="name" value="${esc(p.name)}" ${O ? '' : 'disabled'} aria-label="اسم المشروع">
      <button class="icon" data-act="close-drawer" title="إغلاق" aria-label="إغلاق">×</button></header>
    <div class="dr-body">
      <div class="stage-row">${stage}${kindChip(p)}</div>
      ${head}
      ${facts.length ? `<div class="facts">${facts.join(' · ')}</div>` : ''}
      <div class="props">${props.join('')}</div>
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
    toast(`مرحلة البناء فيها ${list('active').length} مشاريع والحد ${S.meta.maxActive}. أنهِ واحداً أو انقله إلى المتابعة أولاً.`); return false;
  }
  const left = p.tasks.filter(t => !t.done).length;
  if(s === 'running' && p.status === 'active' && left && !(await confirmBox(`بقيت ${left} مهام غير منجزة في «${p.name}». تنقله إلى المتابعة رغم ذلك؟`, 'انقله'))) return false;
  if(s === 'done' && p.status === 'running' && !(await confirmBox(`اعتبار «${p.name}» منجزاً يعني التوقف عن متابعته. متأكد؟`, 'نعم'))) return false;
  if(s === 'done' && p.status === 'active' && left && !(await confirmBox(`بقيت ${left} مهام غير منجزة في «${p.name}». تعتبره منجزاً رغم ذلك؟`, 'نعم'))) return false;
  p.status = s;
  if(s === 'active') p.startedAt = p.startedAt || now();
  if(s === 'running') p.runningSince = p.runningSince || now();
  if(s === 'done') p.doneAt = now();
  persist(p);
  if(s === 'active') toast(p.tasks.length ? `«${p.name}» في مرحلة البناء الآن.` : `«${p.name}» في مرحلة البناء. أضف أول مهمة.`);
  if(s === 'running') toast(p.routines.length ? 'انتقل إلى المتابعة والتطوير.' : 'انتقل إلى المتابعة. أضف مهامه المتكررة.');
  if(s === 'done') toast('مبروك!');
  return true;
}

/* ================= النوافذ ================= */
function openModal(html){ $('#modalBox').innerHTML = html; $('#modal').classList.remove('hidden'); const f = $('#modalBox input:not([type=hidden]):not([type=checkbox]):not([type=radio]),#modalBox textarea'); if(f) setTimeout(() => f.focus(), 30); }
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
    <div class="fld"><span class="lbl">النوع</span><div class="seg">${Object.entries(KIND).map(([k, v]) => `<label><input type="radio" name="kind" value="${k}" ${(view === 'ideas' ? ideaTab : 'earn') === k ? 'checked' : ''}><span>${KICON[k]} ${v.label}</span></label>`).join('')}</div></div>
    <label class="fld"><span>وصف قصير <span class="muted">(اختياري)</span></span><textarea class="inp" name="idea" rows="2"></textarea></label>
    <label class="fld"><span>أين يذهب؟</span><select class="inp" name="status"><option value="idea">الأفكار</option><option value="active">مشاريعي: مرحلة البناء</option><option value="running">مشاريعي: متابعة وتطوير</option></select></label>
    <div class="mb"><button class="btn primary">إنشاء</button><button type="button" class="btn ghost" data-act="close-modal">إلغاء</button></div></form>`);
  $('#newForm').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, name = f.name.value.trim(); if(!name) return;
    const p = norm({id:uid(), name, idea:f.idea.value.trim(), kind:f.kind.value, status:'idea'});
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
    <div class="f2"><label class="fld"><span>أقصى عدد مشاريع في مرحلة البناء</span><select class="inp" name="maxActive">${[1,2,3,4].map(n => `<option value="${n}" ${m.maxActive === n ? 'selected' : ''}>${n}${n === 2 ? ' (موصى به)' : ''}</option>`).join('')}</select></label>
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
  const blob = new Blob([JSON.stringify({projects:S.projects, habits:S.habits, money:{months:Object.values(S.money.months), goals:S.money.goals}, gtd:S.gtd, meta:S.meta}, null, 2)], {type:'application/json'});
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
      if(!(await confirmBox(`استيراد ${arr.length} مشروع${Array.isArray(d.habits) && d.habits.length ? ` و${d.habits.length} عادة` : ''}؟`, 'استيراد'))) return;
      arr.map(norm).forEach(p => { S.projects = S.projects.filter(x => x.id !== p.id); S.projects.push(p); store.save('projects', plain(p)).catch(failSave); });
      (Array.isArray(d.habits) ? d.habits : []).map(normHabit).forEach(h => { S.habits = S.habits.filter(x => x.id !== h.id); S.habits.push(h); store.save('habits', plain(h)).catch(failSave); });
      if(d.meta && Object.keys(d.meta).length){ S.meta = {...S.meta, ...d.meta}; persistMeta(); }
      (Array.isArray(d.gtd) ? d.gtd : []).map(normGtd).forEach(g => { S.gtd = S.gtd.filter(x => x.id !== g.id); S.gtd.push(g); store.save('gtd', plain(g)).catch(failSave); });
      if(d.money && typeof d.money === 'object'){
        (Array.isArray(d.money.months) ? d.money.months : []).map(normMonth).forEach(m => { S.money.months[m.month] = m; store.save('money', plain(m)).catch(failSave); });
        if(Array.isArray(d.money.goals)){ S.money.goals = d.money.goals.map(normGoal); saveGoals(); }
      }
      render(); toast(`تم استيراد ${arr.length} مشروع`);
    }catch(err){ toast('هذا الملف ليس ملف مشاريع صالحاً'); }
  };
  rd.readAsText(file); e.target.value = '';
});

/* ================= الأحداث ================= */
document.addEventListener('click', async e => {
  if(e.target.closest('a[target=_blank], input[data-gdone]')) return;
  const v = e.target.closest('[data-view]');
  if(v){ view = v.dataset.view; lsSet('mashari3-view', view); closeModal(); closeDrawer(); render(); window.scrollTo(0, 0); return; }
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
      case 'itab': ideaTab = b.dataset.k; lsSet('mashari3-ideatab', ideaTab); render(); break;
      case 'start': if(p && isOwner() && await setStatus(p, 'active')){ if(openId === p.id) renderDrawer(true); } break;
      case 'stage': if(p && isOwner()){ await setStatus(p, b.dataset.s); renderDrawer(true); } break;
      case 'del': if(p && isOwner() && await confirmBox(`حذف «${p.name}» نهائياً؟`, 'حذف', true)) removeProject(p); break;
      case 'deltask': if(p && isOwner()){ p.tasks = p.tasks.filter(t => t.id !== b.dataset.t); persist(p); renderDrawer(true); } break;
      case 'up': if(p && isOwner()){ const i = p.tasks.findIndex(t => t.id === b.dataset.t); if(i > -1){ const [t] = p.tasks.splice(i, 1); p.tasks.unshift(t); persist(p, false); renderDrawer(true); } } break;
      case 'totoday': if(p && isOwner()){ const t = p.tasks.find(x => x.id === b.dataset.t); if(t){ addTodayItem({text:t.text, pid:p.id, tid:t.id}); toast('أُضيفت إلى اليوم'); renderDrawer(true); } } break;
      case 'delr': { if(!p || !isOwner()) break; const r = p.routines.find(x => x.id === b.dataset.r);
        if(r && await confirmBox(`حذف «${r.text}»؟`, 'حذف', true)){ p.routines = p.routines.filter(x => x !== r); persist(p); renderDrawer(true); } break; }
      case 'rlog': { if(!p || !isOwner()) break; const r = p.routines.find(x => x.id === b.dataset.r); if(!r) break;
        if(countNow(r) >= r.times){ const ps = periodStart(r.freq); for(let i = r.log.length - 1; i >= 0; i--){ if(new Date(r.log[i]).getTime() >= ps){ r.log.splice(i, 1); break; } } }
        else { r.log.push(now()); r.log = r.log.slice(-150); if(countNow(r) >= r.times) toast(`«${r.text}» مكتملة ${PERIOD_NOW[r.freq]}`); }
        persist(p); break; }
      case 'pick': if(isOwner()) openPicker(); break;
      case 'tdel': { const d = getDay(dayStr()); d.items = d.items.filter(x => x.id !== b.dataset.i); saveDay(d); break; }
      case 'carry': { const c = carryCandidate(); if(!c) break; const d = getDay(dayStr());
        d.items = [...d.items, ...c.items.map(x => ({id:uid(), text:x.text, done:false, doneAt:null, pid:x.pid, tid:x.tid, rid:null}))]; saveDay(d); toast('نُقلت إلى اليوم'); break; }
      case 'hweek': { const d = +b.dataset.d; habitWeek = d === 0 ? 0 : Math.min(0, habitWeek + d); render(); break; }
      case 'htoggle': { const h = S.habits.find(x => x.id === b.dataset.id); if(!h || !isOwner()) break; const k = b.dataset.d;
        if(h.log[k]) delete h.log[k]; else h.log[k] = true; saveHabit(h); break; }
      case 'mweek': { const d = +b.dataset.d, cur = monthKey(); moneyMonth = d === 0 ? cur : addMonths(moneyMonth || cur, d); if(moneyMonth > addMonths(cur, 1)) moneyMonth = addMonths(cur, 1); render(); break; }
      case 'mgo': moneyMonth = b.dataset.k; render(); window.scrollTo(0, 0); break;
      case 'medit': if(isOwner()) openLineEdit(b.dataset.t, b.dataset.id); break;
      case 'mdel': { if(!isOwner()) break; const m = getMonth(moneyMonth || monthKey()), r = listRef(m, b.dataset.t); r.set(r.get().filter(l => l.id !== b.dataset.id)); saveMonth(m); break; }
      case 'gtab': gtdTab = b.dataset.k; lsSet('mashari3-gtdtab', gtdTab); render(); break;
      case 'gpaste': if(isOwner()) openPaste(); break;
      case 'gprompt': copyText(claudePrompt(), 'نُسخت التعليمات. الصقها في أول محادثة جديدة مع Claude، ثم أرسل روابطك.'); break;
      case 'greview': if(isOwner()) openReview(); break;
      case 'xedit': { const g = S.gtd.find(x => x.id === b.dataset.id); if(g && isOwner()) openGtdEdit(g); break; }
      case 'xmove': { const g = S.gtd.find(x => x.id === b.dataset.id); if(g && isOwner()){ g.list = b.dataset.l; saveGtd(g); toast(`نُقلت إلى «${GLIST[g.list].t}»`); } break; }
      case 'xdel': { const g = S.gtd.find(x => x.id === b.dataset.id); if(g && isOwner()) removeGtd(g); break; }
      case 'xtoday': { const g = S.gtd.find(x => x.id === b.dataset.id); if(!g || !isOwner()) break;
        if(getDay(dayStr()).items.some(i => i.gid === g.id)){ toast('موجودة في اليوم'); break; } addTodayItem({text:g.title, gid:g.id}); toast('أُضيفت إلى اليوم'); break; }
      case 'mtab': moneyTab = b.dataset.k; lsSet('mashari3-moneytab', moneyTab); render(); break;
      case 'gadd': { const g = S.money.goals.find(x => x.id === b.dataset.id); if(g && isOwner()) openGoalDeposit(g); break; }
      case 'gedit': { const g = S.money.goals.find(x => x.id === b.dataset.id); if(g && isOwner()) openGoalEdit(g); break; }
      case 'hedit': { const h = S.habits.find(x => x.id === b.dataset.id); if(h && isOwner()) openHabitEdit(h); break; }
    }
    return;
  }
  const o = e.target.closest('[data-open]');
  if(o && (o.matches('small.from, .hname[data-open]') || !e.target.closest('input,button,select,textarea,label'))) openDrawer(o.dataset.open);
});
document.addEventListener('keydown', e => {
  if(e.key === 'Escape'){ if(!$('#modal').classList.contains('hidden')) closeModal(); else if(openId) closeDrawer(); return; }
  if((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-open]') && !e.target.matches('input,button')){ e.preventDefault(); openDrawer(e.target.dataset.open); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if(t.dataset.gdone){ const g = S.gtd.find(x => x.id === t.dataset.gdone); if(g && isOwner()){ g.done = t.checked; g.doneAt = t.checked ? now() : null; saveGtd(g); } return; }
  if(t.dataset.today){ if(!isOwner()) return; toggleToday(t.dataset.today, t.checked); return; }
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
    else if(f === 'kind') p.kind = t.value === 'dawah' ? 'dawah' : 'earn';
    else p[f] = t.value.trim();
    persist(p, false);
    if(CRIT[f] || f === 'kind') renderDrawer(true);
  }
});
document.addEventListener('submit', e => {
  const f = e.target, form = f.dataset.form;
  if(!form) return;
  e.preventDefault(); if(!isOwner()) return;
  const input = f.querySelector('input[name=t]'), text = input ? input.value.trim() : '';
  if(!text) return;
  if(form === 'idea'){ input.value = ''; const p = norm({id:uid(), name:text, kind:ideaTab, status:'idea'}); S.projects.push(p); persist(p); toast('أُضيفت. افتحها لتكمل الأولوية.'); return; }
  if(form === 'today'){ input.value = ''; addTodayItem({text}); return; }
  if(form === 'gcap'){ input.value = ''; const u = (text.match(/https?:\/\/\S+/) || [''])[0], t = text.replace(u, '').trim(); saveGtd(normGtd({title:t || hostOf(u) || u, url:u, list:'inbox'})); gtdTab = 'inbox'; render(); return; }
  if(form === 'mline'){
    const t = f.dataset.t, a = +f.a.value;
    if(!(a > 0)){ toast('اكتب المبلغ'); f.a.focus(); return; }
    const m = getMonth(moneyMonth || monthKey());
    const r = listRef(m, t); r.set([...r.get(), {id:uid(), label:text, amount:Math.round(a * 100) / 100, date:mtypeOf(t).dated ? (f.d && f.d.value) || dayStr() : null}]);
    input.value = ''; f.a.value = ''; saveMonth(m);
    const again = $(`form[data-form="mline"][data-t="${t}"] input[name=t]`); if(again) again.focus();
    return;
  }
  if(form === 'goal'){
    const a = +f.a.value; if(!(a > 0)){ toast('اكتب المبلغ المطلوب'); f.a.focus(); return; }
    S.money.goals.push(normGoal({id:uid(), name:text, target:a, deadline:f.d.value, createdAt:now(), log:[]}));
    input.value = ''; f.a.value = ''; f.d.value = ''; saveGoals(); return;
  }
  if(form === 'habit'){ input.value = ''; const h = normHabit({id:uid(), name:text, createdAt:now(), log:{}}); S.habits.push(h); saveHabit(h); return; }
  if(form === 'task' || form === 'routine'){
    const p = byId(openId); if(!p) return;
    if(form === 'task'){ if(p.tasks.some(t => t.text === text)){ toast('هذه المهمة موجودة'); return; } p.tasks.push({id:uid(), text, done:false, doneAt:null, createdAt:now()}); }
    else { if(p.routines.some(r => r.text === text)){ toast('هذه المهمة موجودة'); return; }
      const [freq, times] = f.f.value.split(':'); p.routines.push({id:uid(), text, freq, times:+times, createdAt:now(), log:[]}); }
    persist(p); renderDrawer(true);
    const again = $(`#drawer form[data-form="${form}"] input`); if(again) again.focus();
  }
});
})();
