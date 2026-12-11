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
    list(
      user.name,
      soon.filter((p) => p.uid === user.id).slice(0, 2),
      "Takviminde yaklaşan plan yok.",
    );
    list(
      user.partner || "Birlikte",
      soon.filter((p) => p.uid !== user.id).slice(0, 2),
      "Henüz seninle paylaşılan plan yok.",
    );
    if (user.since) {
      const count = Math.floor(
        (Date.parse(today) - Date.parse(user.since)) / 86400000,
      );
      panel(grid, "Birlikte geçen günler").append(
        node("strong", String(Math.max(0, count))),
      );
    }
    list(
      "Bugün birlikte",
      soon.filter((p) => p.occurrence === today && p.room),
      "Bugün ortak planınız yok.",
    );
    list(
      "Yaklaşan dersler ve sınavlar",
      soon.filter((p) => ["ders", "sinav"].includes(p.kind)).slice(0, 4),
    );
    list(
      "Sıradaki etkinlikler",
      soon.filter((p) => groups.events.includes(p.kind)).slice(0, 4),
    );
    list(
      "Bekleyen işler",
      plans
        .filter(
          (p) => !p.done && ["odev", "proje", "gorev", "cv"].includes(p.kind),
        )
        .sort((a, b) => a.day.localeCompare(b.day))
        .slice(0, 5),
    );
    list(
      "Önemli günler",
      plans
        .filter((p) => p.kind === "ozelgun")
        .map((p) => ({
          ...p,
          title:
            p.title +
            " · " +
            Math.abs(
              Math.round((Date.parse(today) - Date.parse(p.day)) / 86400000),
            ) +
            (p.day < today ? " gün geçti" : " gün kaldı"),
        })),
    );
    list("Tamamlananlar", plans.filter((p) => p.done).slice(0, 5));
    images(panel(grid, "Son anılar"), photos.slice(0, 3));
    return;
  }
  if (groups[view]) {
    const rows = plans
      .filter((p) => groups[view].includes(p.kind))
      .sort((a, b) => a.day.localeCompare(b.day));
    for (const kind of groups[view]) {
      const box = list(
        extra[kind] ||
          { ders: "Dersler", sinav: "Sınavlar", odev: "Ödevler" }[kind],
        rows.filter((p) => p.kind === kind),
      );
      if (kind === "ders")
        for (const name of new Set(
          rows.filter((p) => p.course).map((p) => p.course),
        )) {
          const link = node("button", name);
          link.onclick = () =>
            courseDetail(
              name,
              rows.filter((p) => p.course === name),
            );
          box.append(link);
        }
      const btn = node("button", "+ Ekle");
      btn.onclick = () => add(kind);
      box.append(btn);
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
