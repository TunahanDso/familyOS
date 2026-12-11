import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, Timestamp, updateDoc, where, writeBatch } from 'firebase/firestore';

let env;
const code = 'a'.repeat(64);
const plan = { uid: 'owner', room: null, title: 'Ders', day: '2026-12-12', start: '09:00',
  end: '10:00', kind: 'ders', priority: 'normal', notes: '', done: false, rev: 1,
  repeat: 'weekly', until: '2027-01-09' };
const dbFor = (uid, verified = true) => env.authenticatedContext(uid, { email_verified: verified }).firestore();
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-familyos',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(() => env?.cleanup());

test('personal plans isolate accounts and validate revisions and fields', async () => {
  const owner = dbFor('owner');
  const guest = dbFor('guest');
  await assertSucceeds(setDoc(doc(owner, 'items/private'), plan));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'items/private')));
  await assertFails(getDoc(doc(dbFor('owner', false), 'items/private')));
  await assertFails(getDoc(doc(guest, 'items/private')));
  await assertFails(getDocs(collection(owner, 'items')));
  const own = await assertSucceeds(getDocs(query(collection(owner, 'items'), where('uid', '==', 'owner'))));
  assert.equal(own.size, 1);
  await assertFails(setDoc(doc(guest, 'items/forged'), plan));
  await assertFails(setDoc(doc(owner, 'items/bad'), { ...plan, end: '08:00' }));
  await assertFails(updateDoc(doc(owner, 'items/private'), { title: 'Eski sürüm' }));
  await assertSucceeds(updateDoc(doc(owner, 'items/private'), { title: 'Yeni sürüm', rev: 2 }));
});

test('invites are atomic and single use, and closing a room revokes shared reads', async () => {
  const owner = dbFor('owner');
  const guest = dbFor('guest');
  const outsider = dbFor('outsider');
  const room = db => doc(db, 'rooms', code);
  const shared = db => doc(db, 'items/shared');
  const invitation = { owner: 'owner', guest: '', status: 'pending',
    expires: Timestamp.fromMillis(Date.now() + 3600000) };
  await assertFails(setDoc(room(owner), invitation));
  const offer = writeBatch(owner);
  offer.set(room(owner), invitation);
  offer.set(doc(owner, 'pointers/owner'), { code });
  await assertSucceeds(offer.commit());
  await assertFails(getDocs(collection(guest, 'rooms')));
  await assertFails(setDoc(shared(owner), { ...plan, room: code }));
  await assertFails(updateDoc(room(guest), { guest: 'guest', status: 'active' }));
  const accept = writeBatch(guest);
  accept.update(room(guest), { guest: 'guest', status: 'active' });
  accept.set(doc(guest, 'pointers/guest'), { code });
  await assertSucceeds(accept.commit());
  const replay = writeBatch(outsider);
  replay.update(room(outsider), { guest: 'outsider', status: 'active' });
  replay.set(doc(outsider, 'pointers/outsider'), { code });
  await assertFails(replay.commit());
  await assertSucceeds(setDoc(shared(owner), { ...plan, room: code }));
  await assertSucceeds(getDoc(shared(guest)));
  const visible = await assertSucceeds(getDocs(query(collection(guest, 'items'), where('room', '==', code))));
  assert.equal(visible.size, 1);
  await assertFails(getDoc(doc(guest, 'items/private')));
  await assertFails(getDoc(shared(outsider)));
  await assertFails(updateDoc(shared(guest), { title: 'Yetkisiz', rev: 2 }));
  await assertFails(updateDoc(room(outsider), { status: 'closed' }));
  await assertSucceeds(updateDoc(room(guest), { status: 'closed' }));
  await assertFails(getDoc(shared(guest)));
  await assertSucceeds(getDoc(shared(owner)));
  await assertSucceeds(updateDoc(shared(owner), { room: null, rev: 2 }));
});

test('private profiles and photos remain isolated, including after revoking membership', async () => {
  const owner=dbFor('photo-owner'), guest=dbFor('photo-guest'), stranger=dbFor('other');
  const room='b'.repeat(64);
  await env.withSecurityRulesDisabled(async ctx=>{
    await setDoc(doc(ctx.firestore(),'rooms',room),{owner:'photo-owner',guest:'photo-guest',status:'active'});
  });
  const profile=db=>doc(db,'profiles/photo-owner');
  const memory=db=>doc(db,'memories/picture');
  await assertSucceeds(setDoc(profile(owner),{name:'A',partner:'B',since:''}));
  await assertFails(getDoc(profile(guest)));
  const photo={uid:'photo-owner',room:null,album:'Anılar',image:'data:image/jpeg;base64,/9j/AAAA',created:Timestamp.now()};
  await assertSucceeds(setDoc(memory(owner),photo));
  await assertFails(getDoc(memory(guest)));
  await assertFails(getDoc(memory(env.unauthenticatedContext().firestore())));
  await assertSucceeds(updateDoc(memory(owner),{room}));
  await assertSucceeds(getDoc(memory(guest)));
  await assertFails(getDoc(memory(stranger)));
  await assertFails(updateDoc(memory(guest),{album:'Diğer'}));
  await assertSucceeds(updateDoc(doc(owner,'rooms',room),{status:'closed'}));
  await assertFails(getDoc(memory(guest)));
  await assertSucceeds(getDoc(memory(owner)));
});

