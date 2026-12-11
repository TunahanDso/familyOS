import { occursOn, dateKey } from "./calendar.js";
export const sections = {
  home: "Ana sayfa",
  academic: "Akademi",
  career: "Kariyer",
  events: "Etkinlikler",
  gallery: "Anılar",
  alerts: "Bildirimler",
  profile: "Biz",
};
export const groups = {
  academic: ["ders", "sinav", "odev", "proje"],
  career: ["freelance", "basvuru", "gorusme", "cv"],
  events: [
    "konser",
    "film",
    "gezi",
    "yarisma",
    "hackathon",
    "aile",
    "ortak",
    "ozelgun",
  ],
};
export const extra = {
  proje: "Proje",
  freelance: "Freelance iş",
  basvuru: "Başvuru",
  gorusme: "Görüşme",
  cv: "CV görevi",
  konser: "Konser",
  film: "Film / dizi",
  gezi: "Gezi",
  yarisma: "Yarışma",
  hackathon: "Hackathon",
  aile: "İkimize özel",
  ozelgun: "Özel gün",
};
export const albums = ["Anılar", "Birlikte", "Etkinlikler", "Kişisel"];
const node = (tag, text, cls) =>
  Object.assign(document.createElement(tag), {
    textContent: text || "",
    className: cls || "",
  });
export function upcoming(plans, limit = 30) {
  const result = [];
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  for (let n = 0; n <= limit; n++, date.setDate(date.getDate() + 1)) {
    const day = dateKey(date);
    for (const p of plans
      .filter((x) => occursOn(x, day))
      .sort((a, b) => a.start.localeCompare(b.start)))
      result.push({ ...p, occurrence: day });
  }
  return result;
}
export function panel(parent, title) {
  const box = node("section", "", "life-card");
  box.append(node("h2", title));
  parent.append(box);
  return box;
}
export function renderLife({
  view,
  plans,
  all,
  user,
  photos,
  container,
  item,
  settings,
  showPhoto,
  upload,
  profile,
  courseDetail,
  add,
}) {
  const today = dateKey(new Date()),
    soon = upcoming(plans),
    grid = node("div", "", "life-grid");
  container.append(grid);
  function list(title, rows, empty) {
    const box = panel(grid, title);
    for (const p of rows) {
      const b = item(p);
      b.prepend(node("small", p.occurrence || p.day, "stamp"));
      box.append(b);
    }
    if (!rows.length)
      box.append(node("p", empty || "Henüz kayıt yok.", "muted"));
    return box;
  }
  function images(box, list) {
    const tiles = node("div", "", "photo-grid");
    box.append(tiles);
    for (const p of list) {
      const b = node("button", "", "photo"),
        img = document.createElement("img");
      img.src = p.image;
      img.alt = p.album;
      b.onclick = () => showPhoto(p);
      b.append(img, node("span", p.album));
      tiles.append(b);
    }
    if (!list.length)
      box.append(node("p", "Bu albümde henüz fotoğraf yok.", "muted"));
  }
  if (view === "home") {
    const agenda=soon.filter(p=>!p.done).slice(0,6);
    list("Sıradaki planlar",agenda,"Takviminiz açık. Aklınızdaki ilk planı ekleyebilirsiniz.");
    if(user.since)panel(grid,"Birlikte geçen günler").append(node("strong",String(Math.max(0,Math.floor((Date.parse(today)-Date.parse(user.since))/86400000)))));
    return;
  }
  if (groups[view]) {
    const rows = plans
      .filter((p) => groups[view].includes(p.kind))
      .sort((a, b) => a.day.localeCompare(b.day));
    if(!rows.length)grid.append(node("p","Burada henüz plan yok.","emptyText"));
    const grouped=new Map();
    for(const plan of rows){
      const title=plan.activity || extra[plan.kind] || ({ders:"Dersler",sinav:"Sınavlar",odev:"Ödevler",ortak:"Ortak planlar"})[plan.kind];
      if(!grouped.has(title))grouped.set(title,[]);
      grouped.get(title).push(plan);
    }
    for(const [title,entries] of grouped)list(title,entries);
    if(view==="academic"){
      const courses=[...new Set(rows.map(p=>p.course).filter(Boolean))];
      if(courses.length){const box=panel(grid,"Ders dosyaları");for(const name of courses){const link=node("button",name);link.onclick=()=>courseDetail(name,rows.filter(p=>p.course===name));box.append(link)}}
    }
    return;
  }
  if (view === "alerts") {
    list(
      "Geciken teslimler",
      plans.filter(
        (p) =>
          !p.done &&
          p.day < today &&
          ["odev", "proje", "gorev", "basvuru", "cv"].includes(p.kind),
      ),
    );
    list(
      "Önümüzdeki 7 gün",
      upcoming(plans, 7).filter((p) => !p.done),
    );
    const box = panel(grid, "Hatırlatıcılar");
    box.append(
      node("p", "Uygulama açıkken seçtiğin süreye göre hatırlatılır."),
    );
    const b = node("button", "Cihaz bildirimlerine izin ver");
    b.onclick = async () => {
      b.textContent =
        window.Notification &&
        (await Notification.requestPermission()) === "granted"
          ? "Bildirim izni açık"
          : "Uygulama içi hatırlatıcılar açık";
    };
    box.append(b);
    return;
  }
  if (view === "gallery") {
    const box = panel(grid, "Fotoğraf albümleri");
    box.classList.add("wide");
    const select = document.createElement("select");
    for (const a of [
      "Tümü",
      ...new Set([
        ...albums,
        ...[user.name, user.partner].filter(Boolean),
        ...photos.map((p) => p.album),
      ]),
    ])
      select.add(new Option(a, a));
    const button = node("button", "Fotoğraf ekle");
    button.onclick = upload;
    box.append(select, button);
    const wall = node("div");
    box.append(wall);
    const paint = () => {
      wall.replaceChildren();
      images(
        wall,
        photos.filter(
          (p) => select.value === "Tümü" || p.album === select.value,
        ),
      );
    };
    select.onchange = paint;
    paint();
    return;
  }
  const personal = panel(grid, user.name);
  personal.append(
    node("p", all.filter((p) => p.uid === user.id).length + " kişisel kayıt"),
  );
  const edit = node("button", "Profil ve özel tarih");
  edit.onclick = profile;
  personal.append(edit);
  const family = panel(grid, "Ortak yaşam alanı");
  family.append(
    node(
      "p",
      user.paired
        ? "İki kişilik alanınız açık."
        : "Diğer kişiyi davet ederek ortak takvimi açabilirsin.",
    ),
  );
  const b = node("button", "Birlikte kullanım ayarları");
  b.onclick = settings;
  family.append(b);
}
