import { DurableObject } from 'cloudflare:workers';
const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...headers}});
const fail=(error,status=400)=>json({error},status);
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),n=>n.toString(16).padStart(2,'0')).join('');
const cookie=(value,max=2592000)=>({"Set-Cookie":"__Host-familyos="+value+"; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age="+max});
const validKey=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const clean=(x,n)=>typeof x==='string'?x.trim().slice(0,n):'';
const validDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const validTime=x=>x===''||typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
export default {async fetch(req,env){
 const u=new URL(req.url);
 if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
 if(req.method!=='GET'&&(req.headers.get('Origin')!==u.origin||!req.headers.get('Content-Type')?.startsWith('application/json')))return fail('Geçersiz istek',403);
 if(Number(req.headers.get('Content-Length')||0)>24000)return fail('İstek çok büyük',413);
 try{return await env.DB.get(env.DB.idFromName('familyos-v1')).fetch(req)}catch(e){console.error('FamilyOS',e?.name);return fail('Sunucu hatası',500)}
}};
export class Planner extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.sql=ctx.storage.sql;this.ctx=ctx;
 this.sql.exec("CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,keyhash TEXT UNIQUE NOT NULL,room TEXT);CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,uid TEXT NOT NULL,expires INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS invites(hash TEXT PRIMARY KEY,uid TEXT NOT NULL,expires INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,uid TEXT NOT NULL,room TEXT,title TEXT NOT NULL,day TEXT NOT NULL,start TEXT NOT NULL,end TEXT NOT NULL,kind TEXT NOT NULL,priority TEXT NOT NULL,notes TEXT NOT NULL,done INTEGER NOT NULL,rev INTEGER NOT NULL);CREATE INDEX IF NOT EXISTS item_owner ON items(uid,day);CREATE INDEX IF NOT EXISTS item_room ON items(room,day);CREATE TABLE IF NOT EXISTS limits(k TEXT PRIMARY KEY,n INTEGER NOT NULL,until INTEGER NOT NULL)");
 }
 one(q,...args){return this.sql.exec(q,...args).toArray()[0]}
 rate(k,max=20,window=600000){const t=Date.now(),v=this.one('SELECT * FROM limits WHERE k=?',k);if(v&&v.until>t&&v.n>=max)return false;this.sql.exec('INSERT INTO limits VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET n=excluded.n,until=excluded.until',k,v&&v.until>t?v.n+1:1,v&&v.until>t?v.until:t+window);return true}
 async session(uid){const s=token();this.sql.exec('DELETE FROM sessions WHERE expires<?',Date.now());this.sql.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(s),uid,Date.now()+2592000000);return cookie(s)}
 async user(req){const s=req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-familyos=([a-f0-9]{64})(?:;|$)/)?.[1];if(!s)return null;return this.one('SELECT u.id,u.name,u.room FROM sessions s JOIN users u ON u.id=s.uid WHERE s.hash=? AND s.expires>?',await hash(s),Date.now())}
 async fetch(req){const path=new URL(req.url).pathname.slice(5),method=req.method;let b={};
 if(method!=='GET'){try{const raw=await req.text();if(raw.length>24000)return fail('İstek çok büyük',413);b=JSON.parse(raw);if(!b||typeof b!=='object'||Array.isArray(b))return fail('Geçersiz veri')}catch{return fail('Geçersiz JSON')}}
 if(method==='POST'&&['register','login'].includes(path)){
 const ip=await hash(req.headers.get('CF-Connecting-IP')||'unknown');this.sql.exec('DELETE FROM limits WHERE until<?',Date.now());if(!this.rate(path+ip,path==='register'?8:25))return fail('Çok fazla deneme',429);
 if(path==='login'){if(!validKey(b.key))return fail('Geçersiz giriş anahtarı',401);const u=this.one('SELECT id FROM users WHERE keyhash=?',await hash(b.key));if(!u)return fail('Geçersiz giriş anahtarı',401);return json({ok:true},200,await this.session(u.id))}
 const name=clean(b.name,60);if(!name)return fail('İsim gerekli');const id=crypto.randomUUID(),key=token(),keyhash=await hash(key);this.sql.exec('INSERT INTO users VALUES(?,?,?,NULL)',id,name,keyhash);return json({key},201,await this.session(id));
 }
 const u=await this.user(req);if(!u)return fail('Giriş gerekli',401);
 if(method==='GET'&&path==='state'){const partner=u.room?this.one('SELECT name FROM users WHERE room=? AND id<>?',u.room,u.id):null;const items=this.sql.exec('SELECT i.*,u.name AS owner FROM items i JOIN users u ON u.id=i.uid WHERE i.uid=? OR (i.room IS NOT NULL AND i.room=?) ORDER BY day,start,id',u.id,u.room).toArray();return json({user:{id:u.id,name:u.name,paired:!!partner,partner:partner?.name},items})}
 if(method==='POST'&&path==='logout'){const s=req.headers.get('Cookie')?.match(/__Host-familyos=([a-f0-9]{64})/)?.[1];if(s)this.sql.exec('DELETE FROM sessions WHERE hash=?',await hash(s));return json({ok:true},200,cookie('',0))}
 if(method==='POST'&&path==='invite'){if(u.room)return fail('Zaten eşleşmiş durumdasınız');const code=token(),h=await hash(code);this.sql.exec('DELETE FROM invites WHERE uid=? OR expires<?',u.id,Date.now());this.sql.exec('INSERT INTO invites VALUES(?,?,?)',h,u.id,Date.now()+172800000);return json({code})}
 if(method==='POST'&&path==='join'){if(u.room||!validKey(b.code))return fail('Geçersiz davet');const h=await hash(b.code);let ok=false;this.ctx.storage.transactionSync(()=>{const i=this.one('SELECT i.uid,u.room FROM invites i JOIN users u ON u.id=i.uid WHERE i.hash=? AND i.expires>?',h,Date.now());const me=this.one('SELECT room FROM users WHERE id=?',u.id);if(!i||i.room||me.room||i.uid===u.id)return;const room=crypto.randomUUID();this.sql.exec('UPDATE users SET room=? WHERE id IN (?,?)',room,u.id,i.uid);this.sql.exec('DELETE FROM invites WHERE uid IN (?,?)',u.id,i.uid);ok=true});return ok?json({ok:true}):fail('Davet geçersiz veya kullanılmış')}
 if(method==='POST'&&path==='revoke-invite'){this.sql.exec('DELETE FROM invites WHERE uid=?',u.id);return json({ok:true})}
 if(method==='POST'&&path==='leave'){this.ctx.storage.transactionSync(()=>{const me=this.one('SELECT room FROM users WHERE id=?',u.id);if(me.room){this.sql.exec('UPDATE items SET room=NULL,rev=rev+1 WHERE room=?',me.room);this.sql.exec('UPDATE users SET room=NULL WHERE room=?',me.room)}this.sql.exec('DELETE FROM invites WHERE uid=?',u.id)});return json({ok:true})}
 if(method==='POST'&&path==='rotate-key'){const key=token(),h=await hash(key);this.ctx.storage.transactionSync(()=>{this.sql.exec('UPDATE users SET keyhash=? WHERE id=?',h,u.id);this.sql.exec('DELETE FROM sessions WHERE uid=?',u.id)});return json({key},200,await this.session(u.id))}
 if(method==='POST'&&path==='item'){const title=clean(b.title,160),notes=clean(b.notes,3000),day=b.day,start=b.start??'',end=b.end??'',kind=b.kind,priority=b.priority;
 if(!title||!validDay(day)||!validTime(start)||!validTime(end)||end&&(!start||end<=start)||!['ders','sinav','odev','gorev','kisisel','ortak','dinlenme'].includes(kind)||!['normal','high','low'].includes(priority))return fail('Alanları kontrol edin');
 const room=b.shared===true?u.room:null;if(b.shared===true&&!room)return fail('Paylaşmak için eşleşin');
 let saved=null;this.ctx.storage.transactionSync(()=>{const me=this.one('SELECT room FROM users WHERE id=?',u.id);if(room&&me.room!==room)return;
 if(b.id){const old=this.one('SELECT * FROM items WHERE id=? AND uid=?',b.id,u.id);if(!old||old.rev!==b.rev)return;this.sql.exec('UPDATE items SET room=?,title=?,day=?,start=?,end=?,kind=?,priority=?,notes=?,done=?,rev=rev+1 WHERE id=? AND uid=?',room,title,day,start,end,kind,priority,notes,b.done===true?1:0,b.id,u.id);saved=b.id}
 else {if(this.one('SELECT COUNT(*) AS n FROM items WHERE uid=?',u.id).n>=5000)return;const id=crypto.randomUUID();this.sql.exec('INSERT INTO items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',id,u.id,room,title,day,start,end,kind,priority,notes,b.done===true?1:0,1);saved=id}
 });return saved?json({id:saved}):fail('Kayıt değişmiş veya sınır dolmuş. Yenileyip tekrar deneyin.',409)}
 if(method==='POST'&&path==='delete-item'){const old=this.one('SELECT id FROM items WHERE id=? AND uid=? AND rev=?',b.id||'',u.id,b.rev??0);if(!old)return fail('Kayıt değişmiş veya bulunamadı',409);this.sql.exec('DELETE FROM items WHERE id=? AND uid=?',b.id,u.id);return json({ok:true})}
 return fail('Bulunamadı',404)
 }
}