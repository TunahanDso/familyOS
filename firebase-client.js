import { initializeApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import {
  setDoc,
  deleteDoc,
  collection,
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getDocsFromServer,
  getFirestore,
  query,
  runTransaction,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { validDate } from "./calendar.js";
import { planKey } from "./plan-import.js";
import { parseTranscript } from "./transcript.js";

const emulate =
  import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === "true";
export async function connect() {
  const config = emulate
    ? {
        projectId: "demo-familyos",
        apiKey: "demo-key",
        authDomain: "demo-familyos.firebaseapp.com",
      }
    : await fetch("/__/firebase/init.json", { cache: "no-store" }).then(
        (response) => {
          if (!response.ok)
            throw new Error("Firebase yapılandırması yüklenemedi.");
          return response.json();
        },
      );
  const app = initializeApp(config);
  auth = getAuth(app);
  db = getFirestore(app);
  if (emulate) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099");
    connectFirestoreEmulator(db, "127.0.0.1", 18371);
  }
  return auth;
}

let auth, db;
const pointer = (uid) => doc(db, "pointers", uid);
const roomRef = (code) => doc(db, "rooms", code);
const items = () => collection(db, "items");

async function membership(uid, read) {
  const link = await read(pointer(uid));
  if (!link.exists()) return null;
  const ref = roomRef(link.data().code);
  const room = await read(ref);
  return room.exists() ? { ref, ...room.data() } : null;
}

export function login() {
  return signInWithPopup(auth, new GoogleAuthProvider());
}
export function logout() {
  return signOut(auth);
}

export async function loadState() {
  const user = auth.currentUser;
  if (!user) return null;
  const { uid, displayName } = user;
  const room = await membership(uid, getDocFromServer);
  const active = room?.status === "active" ? room.ref.id : null;
  const own = getDocsFromServer(query(items(), where("uid", "==", uid)));
  const shared =
    active && getDocsFromServer(query(items(), where("room", "==", active)));
  const [privateResult, sharedResult, profile] = await Promise.all([
    own,
    shared,
    getDocFromServer(doc(db, "profiles", uid)),
  ]);
  const plans = new Map();
  for (const snapshot of [
    ...privateResult.docs,
    ...(sharedResult?.docs ?? []),
  ]) {
    const item = snapshot.data();
    plans.set(snapshot.id, {
      ...item,
      id: snapshot.id,
      room: active && item.room === active ? active : null,
    });
  }
  return {
    user: {
      id: uid,
      name: displayName || "Planlayıcı",
      ...profile.data(),
      paired: Boolean(active),
      room: active,
      pending: room?.status === "pending",
    },
    items: [...plans.values()],
  };
}

export function createInvite() {
  const uid = auth.currentUser.uid;
  const code = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return runTransaction(db, async (tx) => {
    const current = await membership(uid, (ref) => tx.get(ref));
    if (current?.status === "active")
      throw new Error("Zaten bir ortak alanın var.");
    if (current?.status === "pending")
      throw new Error("Önce mevcut daveti iptal et.");
    tx.set(pointer(uid), { code });
    tx.set(roomRef(code), {
      owner: uid,
      guest: "",
      status: "pending",
      expires: Timestamp.fromMillis(Date.now() + (48 * 60 - 1) * 60000),
    });
    return code;
  });
}

export function joinRoom(code) {
  if (!/^[a-f0-9]{64}$/.test(code)) throw new Error("Davet kodunu kontrol et.");
  const uid = auth.currentUser.uid;
  return runTransaction(db, async (tx) => {
    const ref = roomRef(code);
    const snapshot = await tx.get(ref);
    const room = snapshot.data();
    if (!room || room.status !== "pending" || room.owner === uid) {
      throw new Error("Bu davet kullanılamıyor.");
    }
    tx.set(pointer(uid), { code });
    tx.update(ref, { guest: uid, status: "active" });
  });
}

export function closeRoom(status) {
  const uid = auth.currentUser.uid;
  return runTransaction(db, async (tx) => {
    const room = await membership(uid, (ref) => tx.get(ref));
    if (room?.status === status) tx.update(room.ref, { status: "closed" });
  });
}

export function saveItem(values, previous, room) {
  const { uid } = auth.currentUser;
  const title = values.title.trim();
  if (
    !title ||
    !validDate(values.day) ||
    (values.end && (!values.start || values.end <= values.start)) ||
    (values.repeat === "weekly" &&
      (!validDate(values.until) || values.until < values.day))
  ) {
    throw new Error("Başlığı, tarihi ve saatleri kontrol et.");
  }
  const ref = previous ? doc(items(), previous.id) : doc(items());
  return runTransaction(db, async (tx) => {
    if (previous) await checkRevision(tx, ref, previous);
    tx.set(ref, {
      ...values,
      uid,
      room,
      title,
      notes: values.notes.trim(),
      until: values.repeat === "weekly" ? values.until : "",
      rev: (previous?.rev ?? 0) + 1,
    });
  });
}

export function deleteItem(previous) {
  return runTransaction(db, async (tx) => {
    const ref = doc(items(), previous.id);
    await checkRevision(tx, ref, previous);
    tx.delete(ref);
  });
}

async function checkRevision(tx, ref, previous) {
  const snapshot = await tx.get(ref);
  if (snapshot.data()?.rev !== previous.rev) {
    const error = new Error(
      "Plan başka bir cihazda değişti. Planı yeniden aç.",
    );
    error.status = 409;
    throw error;
  }
}

export function database() {
  return db;
}

export function saveProfile({ name, partner, since }) {
  return setDoc(doc(db, "profiles", auth.currentUser.uid), {
    name,
    partner,
    since,
  });
}

/** Import only into the signed-in owner's private calendar. Never trust UID/room from a file. */
export async function importPrivatePlans(plans, expectedUid) {
  if (!auth.currentUser || auth.currentUser.uid !== expectedUid) throw new Error("Oturum değişti.");
  const existing = await getDocsFromServer(query(items(), where("uid","==",expectedUid)));
  const seen = new Set(existing.docs.map(d => planKey(d.data())));
  const fresh = plans.filter(p => !seen.has(planKey(p)));
  const batch = writeBatch(db);
  for (const p of fresh) {
    const key = new TextEncoder().encode(JSON.stringify([expectedUid,planKey(p)]));
    const digest = await crypto.subtle.digest("SHA-256",key);
    const id = "import_" + Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
    batch.set(doc(items(),id),{...p,uid:expectedUid,room:null,rev:1});
  }
  if (!auth.currentUser || auth.currentUser.uid !== expectedUid) throw new Error("Oturum değişti.");
  if(fresh.length) await batch.commit();
  return { added:fresh.length, skipped:plans.length-fresh.length };
}

function transcriptRef(uid) {
  if (!auth.currentUser || auth.currentUser.uid !== uid) throw Error("Oturum değişti.");
  return doc(db,"transcripts",uid);
}
export async function readTranscript(uid) {
  const snap=await getDocFromServer(transcriptRef(uid));
  return snap.exists()?parseTranscript(snap.data().payload):null;
}
export async function writeTranscript(uid,data) {
  const payload=JSON.stringify(parseTranscript(JSON.stringify(data)));
  await setDoc(transcriptRef(uid),{payload});
}
export function removeTranscript(uid){return deleteDoc(transcriptRef(uid))}
