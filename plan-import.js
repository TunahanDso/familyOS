import { validDate } from "./calendar.js";
const kinds = ["ders","sinav","odev","gorev","kisisel","ortak","dinlenme","proje","freelance","basvuru","gorusme","cv","konser","film","gezi","yarisma","hackathon","aile","ozelgun"];
const stages = ["Planlandı","Başladı","Devam ediyor","Tamamlandı","Gecikti"];
const time = x => typeof x === "string" && (x === "" || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x));
function str(x, max, fallback = "") {
  if (x === undefined) x = fallback;
  if (typeof x !== "string" || x.length > max) throw new Error("Geçersiz metin alanı.");
  return x.trim();
}
export function planKey(p) { return JSON.stringify([p.kind,p.title.trim().normalize("NFC").toLocaleLowerCase("tr"),p.day,p.start]); }
export function parsePlans(raw) {
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows) || !rows.length || rows.length > 50) throw new Error("Dosya 1–50 plan içeren JSON listesi olmalı.");
  const seen = new Set();
  return rows.map((r,i) => {
    try {
      if (!r || typeof r !== "object" || Array.isArray(r)) throw new Error("Kayıt nesne olmalı.");
      const p = {
        title:str(r.title,160), day:str(r.day,10), start:str(r.start,5), end:str(r.end,5),
        kind:str(r.kind,20), priority:str(r.priority,10,"normal"), notes:str(r.notes,3000),
        done:r.done ?? false, repeat:str(r.repeat,10,"none"), until:str(r.until,10),
        stage:str(r.stage,20,"Planlandı"), course:str(r.course,100), remind:str(r.remind,4),
        activity:str(r.activity,60)
      };
      if (!p.title || !validDate(p.day) || !time(p.start) || !time(p.end) ||
          (p.end && (!p.start || p.end <= p.start)) || !kinds.includes(p.kind) ||
          !["normal","high","low"].includes(p.priority) || typeof p.done !== "boolean" ||
          !stages.includes(p.stage) || !["","15","60","1440"].includes(p.remind) ||
          !["none","weekly"].includes(p.repeat) ||
          (p.repeat === "weekly" && (!validDate(p.until) || p.until < p.day))) throw new Error("Tarih, saat veya kategori geçersiz.");
      if (p.repeat === "none") p.until = "";
      const key=planKey(p); if(seen.has(key)) throw new Error("Dosyada yinelenen plan var.");
      seen.add(key); return p;
    } catch(e) { throw new Error("Kayıt "+(i+1)+": "+e.message); }
  });
}
