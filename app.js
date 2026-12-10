import './style.css';
import { onAuthStateChanged } from 'firebase/auth';
import { connect, login, logout, loadState, createInvite, joinRoom, closeRoom, saveItem, deleteItem } from './firebase-client.js';
import { dateKey, occurrences } from './calendar.js';
const $=id=>document.getElementById(id), labels={ders:'Ders',sinav:'Sınav',odev:'Ödev',gorev:'Görev',kisisel:'Kişisel',ortak:'Ortak zaman',dinlenme:'Dinlenme'};
const task=x=>['odev','gorev'].includes(x.kind);
let state=null,view='today',filter='all',cursor=new Date(),editing=null,seq=0;
const parse=d=>new Date(d+'T12:00:00');
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const fmt=(d,opts)=>new Intl.DateTimeFormat('tr-TR',opts).format(d);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const toast=t=>{$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,5000)};
function showAuth() {
  seq++;
  state = null;
  $('auth').hidden = false;
  $('app').hidden = true;
  $('settingsBtn').hidden = true;
  $('content').replaceChildren();
  $('account').textContent = '';
  for (const id of ['settings','editor','keyDialog']) if ($(id).open) $(id).close();
  $('secret').value = '';
}
async function refresh() {
  const request = ++seq;
  try {
    const next = await loadState();
    if (request !== seq || !next) return;
    state = next;
    $('auth').hidden = true;
    $('app').hidden = false;
    $('settingsBtn').hidden = false;
    $('sync').textContent = 'Senkronize • ' + fmt(new Date(), {hour:'2-digit', minute:'2-digit'});
    render();
  } catch (error) {
    if (request !== seq) return;
    // Membership may have changed between querying the room and its plans.
    if (state) {
      state.items = state.items.filter(plan => !plan.room);
      render();
      $('sync').textContent = 'Planlar güncellenemedi. Yeniden bağlanılıyor.';
    } else {
      $('authStatus').textContent = friendly(error);
    }
  }
}
const own=i=>i.uid===state.user.id;
function chosen(){return state.items.filter(i=>filter==='all'||filter==='mine'&&own(i)||filter==='shared'&&i.room)}
function item(i){const b=el('button','item'+(i.room?' shared':'')+(i.priority==='high'?' high':'')+(i.done?' done':''),i.title);b.append(el('span','',[(i.start?i.start+(i.end?'–'+i.end:''):'Tüm gün'),labels[i.kind],i.room ? (own(i) ? 'Ortak · Benim' : 'Ortak') : 'Özel', i.repeat === 'weekly' ? 'Haftalık' : ''].filter(Boolean).join(' · ')));b.onclick=()=>edit(i.day,i);return b}
function day(d,compact=false){const k=dateKey(d),a=el('article','day'+(k===dateKey(new Date())?' today':'')),h=el('div','dayhead'),t=el('h3','',compact?String(d.getDate()):fmt(d,{weekday:'long',day:'numeric',month:'short'})),b=el('button','','+');b.setAttribute('aria-label',k+' için plan ekle');b.onclick=()=>edit(k);h.append(t,b);a.append(h);const items=occurrences(chosen(),k);for(const i of items)a.append(item(i));if(!items.length&&!compact)a.append(el('p','muted','Plan yok'));return a}
function render(){if(!state)return;const u=state.user,today=dateKey(new Date());$('greeting').textContent='MERHABA, '+u.name.toLocaleUpperCase('tr');$('pairStatus').textContent=u.paired?'Ortak alan açık':'Kişisel alan';$('account').textContent=u.name;$('unpaired').hidden=u.paired;$('invite').hidden=u.pending;$('revoke').hidden=!u.pending;$('join').hidden=u.pending;$('paired').hidden=!u.paired;$('statToday').textContent=occurrences(state.items,today).length;$('statTasks').textContent=state.items.filter(i=>own(i)&&task(i)&&!i.done).length;$('statShared').textContent=state.items.filter(i=>i.room).length;
 const c=$('content');c.replaceChildren();$('heading').textContent={today:'Günlük plan',week:'Haftalık plan',month:'Aylık takvim',tasks:'Görevler'}[view];$('subtitle').textContent=view==='tasks'?'Teslim tarihleri ve tamamlanan işler':fmt(cursor,{day:'numeric',month:'long',year:'numeric'});document.querySelector('.dates').hidden=view==='tasks';
 if(view==='tasks'){const tasks=chosen().filter(task).sort((a,b)=>a.done-b.done||a.day.localeCompare(b.day));for(const i of tasks){const a=el('article','task');a.append(el('small','',fmt(parse(i.day),{day:'numeric',month:'long'})+(i.day<today&&!i.done?' · Gecikmiş':'')),item(i));c.append(a)}if(!tasks.length)c.append(el('p','emptyText','Henüz görev yok.'));return}
 const g=el('div','days '+view);if(view==='today')g.append(day(cursor));else if(view==='week'){const monday=addDays(cursor,-((cursor.getDay()+6)%7));for(let n=0;n<7;n++)g.append(day(addDays(monday,n)))}else{const first=new Date(cursor.getFullYear(),cursor.getMonth(),1,12),offset=(first.getDay()+6)%7,last=new Date(cursor.getFullYear(),cursor.getMonth()+1,0).getDate();for(const w of ['Pt','Sa','Ça','Pe','Cu','Ct','Pa'])g.append(el('small','',w));for(let n=0;n<offset;n++)g.append(el('div'));for(let n=0;n<last;n++)g.append(day(addDays(first,n),true))}c.append(g)
}
function updateRepeat() {
  const form = $('editForm');
  const repeat = form.elements.repeat.value === 'weekly';
  $('repeatEnd').hidden = !repeat;
  form.elements.until.required = repeat && !form.elements.until.disabled;
  form.elements.until.min = form.elements.day.value;
}
function edit(day, plan = null) {
  editing = plan;
  const form = $('editForm');
  form.reset();
  $('editError').textContent = '';
  $('editTitle').textContent = plan ? 'Plan ayrıntısı' : 'Yeni plan';
  form.elements.day.value = plan?.day ?? day;
  form.elements.kind.value = plan?.kind ?? (view === 'tasks' ? 'gorev' : 'kisisel');
  if (plan) {
    for (const name of ['title','start','end','priority','notes','repeat','until']) {
      if (plan[name] !== undefined) form.elements[name].value = plan[name];
    }
    form.elements.shared.checked = Boolean(plan.room);
    form.elements.done.checked = plan.done;
  }
  const readonly = Boolean(plan && !own(plan));
  for (const control of form.querySelectorAll('input,textarea,select,button.primary')) control.disabled = readonly;
  form.elements.shared.disabled = readonly || !state.user.paired;
  $('deleteBtn').hidden = !plan || readonly;
  $('seriesInfo').hidden = plan?.repeat !== 'weekly';
  updateRepeat();
  $('editor').showModal();
}
function friendly(error) {
  return ({
    'permission-denied': 'İşlem için izin yok. Davet geçersiz, kullanılmış veya süresi dolmuş olabilir.',
    unavailable: 'Firebase bağlantısı kurulamadı. Tekrar dene.',
    'auth/operation-not-allowed': 'Bu Firebase projesinde Google girişi henüz etkin değil.',
    'auth/popup-blocked': 'Tarayıcı açılır pencereyi engelledi. İzin verip tekrar dene.',
    'auth/popup-closed-by-user': 'Google giriş penceresi kapatıldı.'
  })[error.code] || error.message;
}
async function handle(action, errorId) {
  try {
    if (errorId) $(errorId).textContent = '';
    await action();
  } catch (error) {
    if (errorId) $(errorId).textContent = friendly(error);
    else toast(friendly(error));
    if (error.status === 409) await refresh();
  }
}
$('editForm').elements.repeat.onchange = updateRepeat;
$('editForm').elements.day.onchange = updateRepeat;
$('editForm').onsubmit = event => {
  event.preventDefault();
  if (!state || (editing && !own(editing))) return;
  const form = event.target;
  const save = form.querySelector('button.primary');
  handle(async () => {
    const { shared, done, ...values } = Object.fromEntries(new FormData(form));
    save.disabled = true;
    try {
      await saveItem({ ...values, done: Boolean(done) }, editing, shared ? state.user.room : null);
      $('editor').close();
      await refresh();
      toast('Plan kaydedildi');
    } finally {
      save.disabled = false;
    }
  }, 'editError');
};
$('deleteBtn').onclick = () => handle(async () => {
  if (!editing || !confirm(editing.repeat === 'weekly' ? 'Tekrar serisi silinsin mi?' : 'Bu plan silinsin mi?')) return;
  await deleteItem(editing);
  $('editor').close();
  await refresh();
}, 'editError');
$('add').onclick=()=>edit(dateKey(cursor));$('now').onclick=()=>{cursor=new Date();render()};function shift(n){cursor=view==='month'?new Date(cursor.getFullYear(),cursor.getMonth()+n,1,12):addDays(cursor,n*(view==='week'?7:1));render()}$('prev').onclick=()=>shift(-1);$('next').onclick=()=>shift(1);
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;document.querySelectorAll('[data-view]').forEach(x=>x.classList.toggle('active',x===b));render()});document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('selected',x===b));render()});
function settings(){$('settingsError').textContent='';$('settings').showModal()}$('settingsBtn').onclick=settings;$('pairBtn').onclick=settings;
$('invite').onclick = () => handle(async () => {
  $('secret').value = await createInvite();
  $('keyHelp').textContent = 'Kodu yalnızca davet etmek istediğin kişiye gönder.';
  $('keyDialog').showModal();
  await refresh();
}, 'settingsError');
$('revoke').onclick = () => handle(async () => {
  await closeRoom('pending');
  await refresh();
  toast('Davet iptal edildi');
}, 'settingsError');
$('join').onsubmit = event => {
  event.preventDefault();
  const form = event.target;
  handle(async () => {
    await joinRoom(form.elements.code.value.trim());
    form.reset();
    await refresh();
  }, 'settingsError');
};
$('leave').onclick = () => handle(async () => {
  if (!confirm('Ortak alan kapatılsın mı? Herkes kendi planlarını korur.')) return;
  await closeRoom('active');
  await refresh();
}, 'settingsError');
$('logout').onclick = () => handle(logout, 'settingsError');
$('export').onclick=()=>{const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state.items.filter(own),null,2)],{type:'application/json'}));a.download='familyos-planlar.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('copyKey').onclick=()=>handle(async()=>{await navigator.clipboard.writeText($('secret').value);toast('Kopyalandı')});$('keyDialog').addEventListener('close',()=>$('secret').value='');document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
$('googleLogin').onclick = () => handle(login, 'authStatus');
window.addEventListener('online', () => { if (state) refresh(); });
document.addEventListener('visibilitychange', () => { if (state && !document.hidden) refresh(); });
setInterval(() => { if (state && !document.hidden) refresh(); }, 60000);
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(console.error);
connect().then(auth => {
  onAuthStateChanged(auth, user => {
    $('googleLogin').disabled = false;
    $('authStatus').textContent = user ? 'Takvim yükleniyor…' : '';
    if (user) refresh();
    else showAuth();
  });
}).catch(error => { $('authStatus').textContent = friendly(error); });
