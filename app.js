import { downloadReminder } from "./reminders.js";
import { saveProfile } from "./firebase-client.js";
import { sections, extra, albums, renderLife, upcoming } from "./life.js";
import { watchPhotos, storePhoto, setPhotoRoom } from "./photos.js";
import "./style.css";
import { onAuthStateChanged } from "firebase/auth";
import {
  connect,
  login,
  logout,
  loadState,
  createInvite,
  joinRoom,
  closeRoom,
  saveItem,
  deleteItem,
} from "./firebase-client.js";
import { dateKey, occurrences } from "./calendar.js";
import { parsePlans } from "./plan-import.js";
import { parseTranscript,renderTranscript } from "./transcript.js";
import { readTranscript,writeTranscript,removeTranscript } from "./firebase-client.js";
import { importPrivatePlans } from "./firebase-client.js";
const $ = (id) => document.getElementById(id),
  labels = {
    ders: "Ders",
    sinav: "Sınav",
    odev: "Ödev",
    gorev: "Görev",
    kisisel: "Kişisel",
    ortak: "Ortak zaman",
    dinlenme: "Dinlenme",
  };
const task = (x) => ["odev", "gorev"].includes(x.kind);
let state = null,
  view = "home",
  filter = "all",
  cursor = new Date(),
  editing = null,
  seq = 0;
const parse = (d) => new Date(d + "T12:00:00");
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const fmt = (d, opts) => new Intl.DateTimeFormat("tr-TR", opts).format(d);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
const toast = (t) => {
  $("toast").textContent = t;
  $("toast").hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => ($("toast").hidden = true), 5000);
};
function showAuth() {
  seq++;
  clearPhotos();
  state = null;
  $("auth").hidden = false;
  $("app").hidden = true;
  $("settingsBtn").hidden = true;
  $("content").replaceChildren();
  $("account").textContent = "";
  for (const id of ["settings", "editor", "keyDialog", "transcriptDialog"])
    if ($(id).open) $(id).close();
  $("secret").value = "";
}
async function refresh() {
  const request = ++seq;
  try {
    const next = await loadState();
    if (request !== seq || !next) return;
    state = next;
    syncPhotos();
    $("auth").hidden = true;
    $("app").hidden = false;
    $("settingsBtn").hidden = false;
    $("sync").textContent =
      "Senkronize • " + fmt(new Date(), { hour: "2-digit", minute: "2-digit" });
    render();
  } catch (error) {
    if (request !== seq) return;
    // Membership may have changed between querying the room and its plans.
    if (state) {
      state.items = state.items.filter((plan) => !plan.room);
      render();
      $("sync").textContent = "Planlar güncellenemedi. Yeniden bağlanılıyor.";
    } else {
      $("authStatus").textContent = friendly(error);
    }
  }
}
const own = (i) => i.uid === state.user.id;
function chosen() {
  return state.items
    .filter(
      (p) =>
        (!$("search").value ||
          (p.title + " " + p.notes + " " + (p.course || "") + " " + (p.activity || ""))
            .toLocaleLowerCase("tr")
            .includes($("search").value.toLocaleLowerCase("tr"))) &&
        (!$("kindFilter").value || p.kind === $("kindFilter").value),
    )
    .filter(
      (i) =>
        filter === "all" ||
        (filter === "mine" && own(i)) ||
        (filter === "shared" && i.room),
    );
}
function item(i) {
  const b = el(
    "button",
    "item" +
      (i.room ? " shared" : "") +
      (i.priority === "high" ? " high" : "") +
      (i.done ? " done" : ""),
    i.title,
  );
  b.dataset.kind = i.kind;
  b.append(
    el(
      "span",
      "",
      [
        i.start ? i.start + (i.end ? "–" + i.end : "") : "Tüm gün",
        i.activity || labels[i.kind],
        i.done ? "Tamamlandı" : i.stage,
        i.room ? (own(i) ? "Ortak · Benim" : "Ortak") : "Özel",
        i.repeat === "weekly" ? "Haftalık" : "",
      ]
        .filter(Boolean)
        .join(" · "),
    ),
  );
  b.onclick = () => edit(i.day, i);
  return b;
}
function day(d, compact = false) {
  const k = dateKey(d),
    a = el("article", "day" + (k === dateKey(new Date()) ? " today" : "")),
    h = el("div", "dayhead"),
    t = el(
      "h3",
      "",
      compact
        ? String(d.getDate())
        : fmt(d, { weekday: "long", day: "numeric", month: "short" }),
    ),
    b = el("button", "", "+");
  b.setAttribute("aria-label", k + " için plan ekle");
  b.onclick = () => edit(k);
  h.append(t, b);
  a.append(h);
  const items = occurrences(chosen(), k);
  for (const i of items) a.append(item(i));
  if (!items.length && !compact) a.append(el("p", "muted", "Plan yok"));
  return a;
}
function render() {
  const calendar = !sections[view];
  document.body.dataset.page=view;
  document.querySelector(".searchbar").hidden=!calendar;
  document.querySelector(".toolbar").hidden=!calendar;
  $("memoryHero").hidden=view!=="home" || !photos.length;
  $("add").hidden=["gallery","alerts","profile"].includes(view);
  if (!state) return;
  const u = state.user,
    today = dateKey(new Date());
  $("greeting").textContent = "MERHABA, " + u.name.toLocaleUpperCase("tr");
  $("pairStatus").textContent = u.paired ? "Ortak alan açık" : "Kişisel alan";
  $("account").textContent = u.name;
  $("unpaired").hidden = u.paired;
  $("invite").hidden = u.pending;
  $("revoke").hidden = !u.pending;
  $("join").hidden = u.pending;
  $("paired").hidden = !u.paired;
  const c = $("content");
  document
    .querySelectorAll("[data-module]")
    .forEach((b) =>
      b.classList.toggle(
        "active",
        b.dataset.module === (sections[view] ? view : "today"),
      ),
    );
  $("calendarNav").hidden = !!sections[view];
  if (sections[view]) {
    c.replaceChildren();
    $("heading").textContent = sections[view];
    $("subtitle").textContent = fmt(new Date(), {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    document.querySelector(".dates").hidden = true;
    if(view==="academic"){const card=el("section","life-card");card.append(el("h2","","Akademik geçmiş"));const b=el("button","","Kişisel transkript ve AGNO");b.onclick=openTranscript;card.append(b);c.append(card);}
    renderLife({
      view,
      plans: state.items,
      all: state.items,
      user: u,
      photos,
      container: c,
      item,
      settings,
      showPhoto,
      upload,
      courseDetail: (name, rows) => {
        $("courseName").textContent = name;
        $("coursePlans").replaceChildren(...rows.map(item));
        $("courseDialog").showModal();
      },
      profile: () => editProfile(),
      add: (kind) => {
        edit(today);
        $("editForm").elements.kind.value = kind;
      },
    });
    return;
  }
  c.replaceChildren();
  $("heading").textContent = {
    today: "Günlük plan",
    week: "Haftalık plan",
    month: "Aylık takvim",
    tasks: "Görevler",
  }[view];
  $("subtitle").textContent =
    view === "tasks"
      ? "Teslim tarihleri ve tamamlanan işler"
      : fmt(cursor, { day: "numeric", month: "long", year: "numeric" });
  document.querySelector(".dates").hidden = view === "tasks";
  if (view === "tasks") {
    const tasks = chosen()
      .filter(task)
      .sort((a, b) => a.done - b.done || a.day.localeCompare(b.day));
    for (const i of tasks) {
      const a = el("article", "task");
      a.append(
        el(
          "small",
          "",
          fmt(parse(i.day), { day: "numeric", month: "long" }) +
            (i.day < today && !i.done ? " · Gecikmiş" : ""),
        ),
        item(i),
      );
      c.append(a);
    }
    if (!tasks.length) c.append(el("p", "emptyText", "Henüz görev yok."));
    return;
  }
  const g = el("div", "days " + view);
  if (view === "today") g.append(day(cursor));
  else if (view === "week") {
    const monday = addDays(cursor, -((cursor.getDay() + 6) % 7));
    for (let n = 0; n < 7; n++) g.append(day(addDays(monday, n)));
  } else {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12),
      offset = (first.getDay() + 6) % 7,
      last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    for (const w of ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pa"])
      g.append(el("small", "", w));
    for (let n = 0; n < offset; n++) g.append(el("div"));
    for (let n = 0; n < last; n++) g.append(day(addDays(first, n), true));
  }
  c.append(g);
}
function updateRepeat() {
  const form = $("editForm");
  const repeat = form.elements.repeat.value === "weekly";
  $("repeatEnd").hidden = !repeat;
  form.elements.until.required = repeat && !form.elements.until.disabled;
  form.elements.until.min = form.elements.day.value;
}
function edit(day, plan = null) {
  editing = plan;
  $("deviceCalendar").hidden = !plan;
  const form = $("editForm");
  form.reset();
  $("editError").textContent = "";
  $("editTitle").textContent = plan ? "Plan ayrıntısı" : "Yeni plan";
  form.elements.day.value = plan?.day ?? day;
  form.elements.kind.value =
    plan?.kind ?? ({tasks:"gorev",academic:"ders",career:"freelance",events:"ortak"}[view] || "kisisel");
  $("activityTypes").replaceChildren(...[...new Set(state.items.map(p=>p.activity).filter(Boolean))].sort().map(a=>new Option(a,a)));
  if (plan) {
    for (const name of [
      "title",
      "start",
      "end",
      "priority",
      "notes",
      "repeat",
      "until",
      "stage",
      "course",
      "activity",
      "remind",
    ]) {
      if (plan[name] !== undefined) form.elements[name].value = plan[name];
    }
    form.elements.shared.checked = Boolean(plan.room);
    form.elements.done.checked = plan.done;
  }
  const readonly = Boolean(plan && !own(plan));
  for (const control of form.querySelectorAll(
    "input,textarea,select,button.primary",
  ))
    control.disabled = readonly;
  form.elements.shared.disabled = readonly || !state.user.paired;
  $("deleteBtn").hidden = !plan || readonly;
  $("seriesInfo").hidden = plan?.repeat !== "weekly";
  updateRepeat();
  $("editor").showModal();
}
function friendly(error) {
  return (
    {
      "permission-denied":
        "İşlem için izin yok. Davet geçersiz, kullanılmış veya süresi dolmuş olabilir.",
      unavailable: "Firebase bağlantısı kurulamadı. Tekrar dene.",
      "auth/operation-not-allowed":
        "Bu Firebase projesinde Google girişi henüz etkin değil.",
      "auth/popup-blocked":
        "Tarayıcı açılır pencereyi engelledi. İzin verip tekrar dene.",
      "auth/popup-closed-by-user": "Google giriş penceresi kapatıldı.",
    }[error.code] || error.message
  );
}
async function handle(action, errorId) {
  try {
    if (errorId) $(errorId).textContent = "";
    await action();
  } catch (error) {
    if (errorId) $(errorId).textContent = friendly(error);
    else toast(friendly(error));
    if (error.status === 409) await refresh();
  }
}
$("editForm").elements.repeat.onchange = updateRepeat;
$("editForm").elements.day.onchange = updateRepeat;
$("editForm").onsubmit = (event) => {
  event.preventDefault();
  if (!state || (editing && !own(editing))) return;
  const form = event.target;
  const save = form.querySelector("button.primary");
  handle(async () => {
    const { shared, done, ...values } = Object.fromEntries(new FormData(form));
    save.disabled = true;
    try {
      await saveItem(
        { ...values, done: Boolean(done) || values.stage === "Tamamlandı" },
        editing,
        shared ? state.user.room : null,
      );
      $("editor").close();
      await refresh();
      toast("Plan kaydedildi");
    } finally {
      save.disabled = false;
    }
  }, "editError");
};
$("deleteBtn").onclick = () =>
  handle(async () => {
    if (
      !editing ||
      !confirm(
        editing.repeat === "weekly"
          ? "Tekrar serisi silinsin mi?"
          : "Bu plan silinsin mi?",
      )
    )
      return;
    await deleteItem(editing);
    $("editor").close();
    await refresh();
  }, "editError");
$("add").onclick = () => edit(dateKey(cursor));
$("now").onclick = () => {
  cursor = new Date();
  render();
};
function shift(n) {
  cursor =
    view === "month"
      ? new Date(cursor.getFullYear(), cursor.getMonth() + n, 1, 12)
      : addDays(cursor, n * (view === "week" ? 7 : 1));
  render();
}
$("prev").onclick = () => shift(-1);
$("next").onclick = () => shift(1);
document.querySelectorAll("[data-view]").forEach(
  (b) =>
    (b.onclick = () => {
      view = b.dataset.view;
      document
        .querySelectorAll("[data-view]")
        .forEach((x) => x.classList.toggle("active", x === b));
      render();
    }),
);
document.querySelectorAll("[data-filter]").forEach(
  (b) =>
    (b.onclick = () => {
      filter = b.dataset.filter;
      document
        .querySelectorAll("[data-filter]")
        .forEach((x) => x.classList.toggle("selected", x === b));
      render();
    }),
);
function settings() {
  $("settingsError").textContent = "";
  $("settings").showModal();
}
$("settingsBtn").onclick = settings;
$("pairBtn").onclick = settings;
$("invite").onclick = () =>
  handle(async () => {
    $("secret").value = await createInvite();
    $("keyHelp").textContent =
      "Kodu yalnızca davet etmek istediğin kişiye gönder.";
    $("keyDialog").showModal();
    await refresh();
  }, "settingsError");
$("revoke").onclick = () =>
  handle(async () => {
    await closeRoom("pending");
    await refresh();
    toast("Davet iptal edildi");
  }, "settingsError");
$("join").onsubmit = (event) => {
  event.preventDefault();
  const form = event.target;
  handle(async () => {
    await joinRoom(form.elements.code.value.trim());
    form.reset();
    await refresh();
  }, "settingsError");
};
$("leave").onclick = () =>
  handle(async () => {
    if (!confirm("Ortak alan kapatılsın mı? Herkes kendi planlarını korur."))
      return;
    await closeRoom("active");
    await refresh();
  }, "settingsError");
$("logout").onclick = () => handle(logout, "settingsError");
$("export").onclick = () => {
  const a = el("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(state.items.filter(own), null, 2)], {
      type: "application/json",
    }),
  );
  a.download = "ikimiz-planlar.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("importPlans").onchange = (event) => {
  const input = event.target, file = input.files?.[0];
  if (!file || !state) return;
  const uid = state.user.id;
  input.disabled = true;
  handle(async () => {
    try {
      if(file.size > 300000) throw new Error("Dosya 300 KB sınırını aşıyor.");
      const plans = parsePlans(await file.text());
      const preview = plans.map(p => `${p.day} ${p.start || "Tüm gün"} · ${p.title}`).join("\n");
      if (!confirm(`${plans.length} plan yalnızca kendi takvimine eklenecek.\n\n${preview}\n\nDevam edilsin mi?`)) return;
      const result = await importPrivatePlans(plans, uid);
      await refresh();
      toast(`${result.added} plan eklendi, ${result.skipped} mevcut plan atlandı.`);
    } finally { input.value = ""; input.disabled = false; }
  }, "settingsError");
};
$("copyKey").onclick = () =>
  handle(async () => {
    await navigator.clipboard.writeText($("secret").value);
    toast("Kopyalandı");
  });
$("keyDialog").addEventListener("close", () => ($("secret").value = ""));
document
  .querySelectorAll("[data-close]")
  .forEach((b) => (b.onclick = () => $(b.dataset.close).close()));
$("googleLogin").onclick = () => handle(login, "authStatus");
window.addEventListener("online", () => {
  if (state) refresh();
});
document.addEventListener("visibilitychange", () => {
  if (state && !document.hidden) refresh();
});
setInterval(() => {
  if (state && !document.hidden) refresh();
}, 60000);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(console.error);
let photos = [],
  photoKey = "",
  stopPhotos = null,
  selectedPhoto = null,
  slide = 0;
let paused=false;
const sent = new Set();
function clearPhotos() {
  stopPhotos?.();
  stopPhotos = null;
  photoKey = "";
  photos = [];
  selectedPhoto = null;
  slide=0;$("memoryHero").hidden=true;$("slideImage").removeAttribute("src");delete $("slideImage").dataset.photo;
  sent.clear();

  $("largePhoto").removeAttribute("src");
  for (const id of [
    "uploadDialog",
    "photoDialog",
    "profileDialog",
    "courseDialog",
  ])
    if ($(id).open) $(id).close();
}
function syncPhotos() {
  const u = state.user,
    key = u.id + "/" + (u.room || "");
  if (key === photoKey) return;
  clearPhotos();
  photoKey = key;
  stopPhotos = watchPhotos(
    u,
    (list) => {
      if (photoKey !== key) return;
      photos = list;
      paintSlide();
      render();
    },
    () => toast("Fotoğraflar yüklenemedi."),
  );
}
function paintSlide() {
  const p = photos[slide % photos.length];
  $("memoryHero").hidden=!p || view!=="home";
  if(!p) return;
  const image=$("slideImage");
  if(image.dataset.photo===p.id)return;
  image.dataset.photo=p.id;image.src=p.image;image.alt=p.album+" albümünden fotoğraf";
  $("slideCaption").textContent=p.album+"  ·  "+(slide%photos.length+1)+" / "+photos.length;

  if(!matchMedia("(prefers-reduced-motion: reduce)").matches)image.animate([{opacity:.75},{opacity:1}],{duration:450});

}
function showPhoto(p) {
  selectedPhoto = p;
  $("largePhoto").src = p.image;
  $("photoLabel").textContent = p.album;
  $("sharePhoto").hidden = p.uid !== state.user.id || !state.user.paired;
  $("sharePhoto").textContent =
    p.room === state.user.room ? "Paylaşımı kapat" : "Ortak alanda paylaş";
  $("photoDialog").showModal();
}
function editProfile() {
  const f = $("profileForm");
  for (const key of ["name", "partner", "since"])
    f.elements[key].value = state.user[key] || "";
  $("profileDialog").showModal();
}
function upload() {
  $("albumNames").replaceChildren(
    ...[
      ...new Set(
        [...albums, state.user.name, state.user.partner].filter(Boolean),
      ),
    ].map((a) => new Option(a, a)),
  );
  const f = $("uploadForm");
  f.reset();
  f.elements.shared.disabled = !state.user.paired;
  $("photoError").textContent = "";
  $("uploadDialog").showModal();
}
function setupAppearance(){
  const root=document.documentElement,palette=$("palette"),night=$("night");
  const saved=localStorage.getItem("palette");
  palette.value=["lake","forest","sunset","orbit"].includes(saved)?saved:"lake";
  night.checked=(localStorage.getItem("appearance")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"))==="dark";
  const apply=()=>{root.dataset.palette=palette.value;root.dataset.theme=night.checked?"dark":"light";document.querySelector('meta[name="theme-color"]').content=getComputedStyle(root).getPropertyValue("--bg").trim()};
  apply();palette.onchange=()=>{localStorage.setItem("palette",palette.value);apply()};night.onchange=()=>{localStorage.setItem("appearance",night.checked?"dark":"light");apply()};
  $("theme").onclick=()=>$("appearance").showModal();
}
function initLife() {
  const theme = $("theme");
  theme.title = "Açık / koyu görünüm";
  $("deviceCalendar").onclick = () => editing && downloadReminder(editing);
  $("profileForm").onsubmit = (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.target));
    handle(async () => {
      await saveProfile(values);
      $("profileDialog").close();
      await refresh();
    }, "profileError");
  };
  Object.assign(labels, extra);
  for (const [key, name] of Object.entries(extra))
    $("editForm").elements.kind.add(new Option(name, key));
  $("kindFilter").add(new Option("Tüm kategoriler", ""));
  for (const [key, name] of Object.entries(labels))
    $("kindFilter").add(new Option(name, key));
  $("search").oninput = render;
  $("kindFilter").onchange = render;
  for (const a of albums) $("albumNames").append(new Option(a, a));
  for (const [key, name] of Object.entries({ ...sections, today: "Takvim" })) {
    const b = el("button", "module", name);
    b.dataset.module = key;
    b.onclick = () => {
      view = key;
      render();
    };
    $("modules").append(b);
  }
  setupAppearance();

  $("openSlide").onclick = () => {const photo=photos[slide % photos.length]; if(photo) showPhoto(photo)};
  $("slidePrev").onclick = () => {slide=(slide+photos.length-1)%photos.length;paintSlide()};
  $("slideNext").onclick = () => {slide=(slide+1)%photos.length;paintSlide()};
  $("slidePause").onclick = () => {paused=!paused; $("slidePause").textContent=paused?"▶":"Ⅱ";$("slidePause").setAttribute("aria-label",paused?"Slaytı oynat":"Slaytı duraklat")};
  $("sharePhoto").onclick = () =>
    handle(async () => {
      await setPhotoRoom(
        selectedPhoto.id,
        selectedPhoto.room === state.user.room ? null : state.user.room,
      );
      $("photoDialog").close();
    });
  $("uploadForm").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    handle(async () => {
      const b = f.querySelector(".primary");
      b.disabled = true;
      try {
        await storePhoto(
          f.elements.file.files[0],
          f.elements.album.value,
          state.user,
          f.elements.shared.checked,
        );
        $("uploadDialog").close();
      } finally {
        b.disabled = false;
      }
    }, "photoError");
  };
  setInterval(() => {
    if (
      !document.hidden &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      if(paused || document.querySelector("dialog[open]"))return;
      slide++;
      paintSlide();
    }
  }, 15000);
  setInterval(() => {
    if (!state) return;
    const now = Date.now();
    for (const p of upcoming(state.items, 1)) {
      if (!p.remind || p.done) continue;
      const key = p.id + "/" + p.occurrence;
      const at =
        Date.parse(p.occurrence + "T" + (p.start || "09:00")) -
        Number(p.remind) * 60000;
      if (now >= at && now - at < 60000 && !sent.has(key)) {
        sent.add(key);
        toast(p.title + " · " + (p.start || "Bugün"));
        if (window.Notification?.permission === "granted")
          navigator.serviceWorker?.ready
            .then((r) =>
              r.showNotification(p.title, {
                body: p.start || "Bugün",
                tag: key,
              }),
            )
            .catch(() => {});
      }
    }
  }, 15000);
}

initLife();
connect()
  .then((auth) => {
    onAuthStateChanged(auth, (user) => {
      $("googleLogin").disabled = false;
      $("authStatus").textContent = user ? "Takvim yükleniyor…" : "";
      if (user) refresh();
      else showAuth();
    });
  })
  .catch((error) => {
    $("authStatus").textContent = friendly(error);
  });

import "./life.css";

let transcriptRequest=0;
async function loadTranscriptView(uid){
  const generation=++transcriptRequest;
  $("transcriptContent").replaceChildren(el("p","muted","Yükleniyor…"));
  $("transcriptDelete").hidden=true;
  const data=await readTranscript(uid);
  if(generation!==transcriptRequest||state?.user.id!==uid||!$("transcriptDialog").open)return;
  renderTranscript($("transcriptContent"),data);
  $("transcriptDelete").hidden=!data;
}
function openTranscript(){
  $("transcriptError").textContent="";
  $("transcriptDialog").showModal();
  const uid=state.user.id;
  handle(()=>loadTranscriptView(uid),"transcriptError");
}
$("transcriptDialog").addEventListener("close",()=>{transcriptRequest++;$("transcriptContent").replaceChildren();$("transcriptFile").value="";$("transcriptError").textContent=""});
$("transcriptFile").onchange=(event)=>{
  const input=event.target,file=input.files?.[0],uid=state?.user.id;
  if(!file||!uid)return;
  input.disabled=true;
  handle(async()=>{try{
    if(file.size>250000)throw Error("Dosya çok büyük");
    const data=parseTranscript(await file.text());
    if(!confirm("Bu belge kendi hesabına ait mi? Mevcut transkriptin varsa değiştirilecek. Devam edilsin mi?"))return;
    await writeTranscript(uid,data);
    if(state?.user.id===uid&&$("transcriptDialog").open)await loadTranscriptView(uid);
  }finally{input.value="";input.disabled=false}},"transcriptError");
};
$("transcriptDelete").onclick=()=>{const uid=state?.user.id;if(uid&&confirm("Kişisel transkript silinsin mi?"))handle(async()=>{await removeTranscript(uid);await loadTranscriptView(uid)},"transcriptError")};
