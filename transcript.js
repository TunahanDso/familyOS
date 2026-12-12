import { validDate } from "./calendar.js";
const grades = ["AA","BA","BB","CB","CC","DC","DD","FD","FF","F0","G",null];
const str=(v,max)=>{if(typeof v!=="string"||v.length>max)throw Error("Geçersiz metin");return v};
const num=(v,max,min=0)=>{if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max)throw Error("Geçersiz sayı");return v};
const nullable=(v,max)=>v===null?null:num(v,max);
const integer=(v,max)=>{num(v,max);if(!Number.isInteger(v))throw Error("Tam sayı gerekli");return v};
const date=v=>{if(typeof v!=="string"||!validDate(v))throw Error("Geçersiz tarih");return v};
export function parseTranscript(raw){
 if(typeof raw!=="string"||raw.length>180000)throw Error("Dosya çok büyük");
 const r=JSON.parse(raw);
 if(r?.type!=="familyos.transcript"||r.schemaVersion!==1||!Array.isArray(r.terms)||r.terms.length<1||r.terms.length>30)throw Error("Geçersiz transkript biçimi");
 let count=0;const terms=r.terms.map(t=>{
 if(!Array.isArray(t.courses)||t.courses.length>80)throw Error("Ders listesi geçersiz");
 count+=t.courses.length;if(count>500)throw Error("Çok fazla ders");
 const courses=t.courses.map(c=>{
 if(!grades.includes(c.grade)||!["Z","S"].includes(c.type)||typeof c.excludedFromGpa!=="boolean")throw Error("Geçersiz ders");
 return {code:str(c.code,20),title:str(c.title,180),type:c.type,language:str(c.language,30),theory:integer(c.theory,100),practice:integer(c.practice,100),credits:integer(c.credits,100),ects:integer(c.ects,100),grade:c.grade,points:nullable(c.points,400),comment:str(c.comment,40),excludedFromGpa:c.excludedFromGpa};
 });
 return {term:str(t.term,60),gpa:nullable(t.gpa,4),cgpa:nullable(t.cgpa,4),nationalCredits:t.nationalCredits===null?null:integer(t.nationalCredits,1000),ects:t.ects===null?null:integer(t.ects,1000),courses};
 });
 return {schemaVersion:1,type:"familyos.transcript",university:str(r.university,100),program:str(r.program,150),language:str(r.language,50),documentDate:date(r.documentDate),universityDataDate:date(r.universityDataDate),reportedCgpa:num(r.reportedCgpa,4),reportedCompletedCredits:integer(r.reportedCompletedCredits,1000),derivedCompletedEcts:integer(r.derivedCompletedEcts,2000),terms};
}
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
export function renderTranscript(root,data){
 root.replaceChildren();
 if(!data){root.append(node("p","Henüz kişisel transkript yüklenmedi."));return}
 const fmt=n=>n===null?"—":n.toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2});
 root.append(node("p",data.university+" · "+data.program),node("p","Belge: "+data.documentDate+" · Üniversite verisi: "+data.universityDataDate));
 const summary=node("div");summary.className="stats";
 for(const [label,value] of [["AGNO",fmt(data.reportedCgpa)],["Tamamlanan kredi",String(data.reportedCompletedCredits)],["Hesaplanan AKTS",String(data.derivedCompletedEcts)]]){const a=node("article");a.append(node("small",label),node("strong",value));summary.append(a)}
 root.append(summary,node("p","AKTS değeri dosyadaki hesaplamadır; resmî mezuniyet denetimi değildir."));
 for(const t of [...data.terms].reverse()){
 const d=node("details");d.append(node("summary",t.term+" · DNO "+fmt(t.gpa)+" · AGNO "+fmt(t.cgpa)));
 for(const c of t.courses){const p=node("p");p.append(node("strong",c.code+" · "+c.title),node("br"),node("small",(c.grade??"Not yok")+" · "+c.credits+" kredi · "+c.ects+" AKTS · "+c.comment));d.append(p)}
 root.append(d);
 }
}
