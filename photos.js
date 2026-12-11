import {
  collection,
  doc,
  addDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { database } from "./firebase-client.js";
export function watchPhotos(user, change, error) {
  const ref = collection(database(), "memories");
  const buckets = new Map();
  function watch(key, value) {
    return onSnapshot(
      query(ref, where(key, "==", value)),
      (snap) => {
        buckets.set(
          key,
          snap.docs.map((d) => { const photo=d.data(); return { ...photo, album:photo.album==="Aile"?"Birlikte":photo.album, id:d.id }; }),
        );
        change(
          [
            ...new Map(
              [...buckets.values()].flat().map((p) => [p.id, p]),
            ).values(),
          ].sort(
            (a, b) => (b.created?.seconds || 0) - (a.created?.seconds || 0),
          ),
        );
      },
      (err) => {
        buckets.delete(key);
        change([]);
        error(err);
      },
    );
  }
  const stops = [watch("uid", user.id)];
  if (user.room) stops.push(watch("room", user.room));
  return () => stops.forEach((stop) => stop());
}
export async function storePhoto(file, album, user, shared) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const ratio = Math.min(1, 1080 / Math.max(img.width, img.height)),
      canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * ratio);
    canvas.height = Math.round(img.height * ratio);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    let quality = 0.8,
      image;
    do {
      image = canvas.toDataURL("image/jpeg", quality);
      quality -= 0.1;
    } while (image.length > 640000 && quality > 0.1);
    if (image.length > 640000) throw Error("Daha küçük bir fotoğraf seç.");
    await addDoc(collection(database(), "memories"), {
      uid: user.id,
      room: shared ? user.room : null,
      album,
      image,
      created: serverTimestamp(),
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function setPhotoRoom(id, room) {
  return updateDoc(doc(database(), "memories", id), { room });
}
