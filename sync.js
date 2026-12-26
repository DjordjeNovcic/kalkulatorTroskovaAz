// Prijava i čuvanje na internetu (Firebase). Ko sme da čita i piše određuju pravila u firestore.rules.
import { initializeApp } from './fb-1/firebase-app.js';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, connectAuthEmulator } from './fb-1/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, setDoc, updateDoc, getDocFromServer, writeBatch, terminate, clearIndexedDbPersistence, connectFirestoreEmulator } from './fb-1/firebase-firestore.js';

// Ovo nije tajna: podatke štite prijava i pravila.
const OWN = document.documentElement.dataset.app === 'licno'; // licno/: svako ima svoje podatke i odvojenu prijavu
const app = initializeApp({
  apiKey: 'AIzaSyDIZIJpp-QjFbzy6TaS8FMulAeB6yRn6fc',
  authDomain: 'azimut-troskovi.firebaseapp.com',
  projectId: 'azimut-troskovi',
  storageBucket: 'azimut-troskovi.firebasestorage.app',
  messagingSenderId: '346531503628',
  appId: '1:346531503628:web:91dca5cdfbec3c14015829',
}, OWN ? 'licno' : undefined);
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
auth.languageCode = 'sr';
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
if (location.hostname === 'localhost') { // samo za probu na računaru
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true }); connectFirestoreEmulator(db, 'localhost', 8080);
}
const COL = { i: 'stavke', e: 'unosi' };
const base = () => OWN ? ['licno', auth.currentUser.uid] : ['kafici', 'azimut'];
const ref = key => doc(db, ...base(), COL[key[0]], key.slice(2));

export const user = cb => onAuthStateChanged(auth, cb);
export const login = (mail, pass) => signInWithEmailAndPassword(auth, mail, pass);
export const register = (mail, pass) => createUserWithEmailAndPassword(auth, mail, pass);
// Ko ima pristup: { mail, ok: odobren, off: uklonjen, t }. Odobrava samo vlasnik (firestore.rules).
const people = collection(db, 'kafici', 'azimut', 'clanovi');
export const mine = uid => getDocFromServer(doc(people, uid)).then(s => s.data() || null);
export const ask = (uid, mail) => setDoc(doc(people, uid), { mail, ok: false, off: false, t: Date.now() });
export const watchMine = (uid, cb, onError) => onSnapshot(doc(people, uid), s => cb(s.data() || null), onError);
export const watchPeople = (cb, onError) => onSnapshot(people, s => cb(s.docs.map(d => ({ uid: d.id, ...d.data() }))), onError);
export const ownWorks = uid => getDocFromServer(doc(db, 'licno', uid, 'stavke', 'proba')).then(() => true, e => e.code !== 'permission-denied');
export const setPerson = (uid, ok) => updateDoc(doc(people, uid), { ok, off: !ok });
export const forgot = mail => sendPasswordResetEmail(auth, mail);

// ops: { 'i/<id>' ili 'e/<id>': polja, ili null za brisanje }. Bez interneta čekaju u telefonu.
export function push(ops, onError) {
  const keys = Object.keys(ops);
  for (let n = 0; n < keys.length; n += 400) {
    const b = writeBatch(db);
    for (const k of keys.slice(n, n + 400)) ops[k] ? b.set(ref(k), ops[k]) : b.delete(ref(k));
    b.commit().catch(onError);
  }
}
let stop = null;
export function watch(onData, onError) {
  stop?.();
  const got = {}, info = {}; let timer;
  const off = Object.entries(COL).map(([k, name]) => onSnapshot(collection(db, ...base(), name), { includeMetadataChanges: true }, s => {
    // Zapisi čiji id počinje sa „_“ su ostali od starog podsetnika i nisu troškovi.
    got[k] = s.docs.filter(d => d.id[0] !== '_').map(d => [`${k}/${d.id}`, d.data()]); info[k] = s.metadata;
    // Obe zbirke se menjaju zajedno, pa se kratko sačeka i druga.
    clearTimeout(timer);
    if (got.i && got.e) timer = setTimeout(() => onData(Object.fromEntries([...got.i, ...got.e]), {
      server: !info.i.fromCache && !info.e.fromCache, pending: info.i.hasPendingWrites || info.e.hasPendingWrites }), 30);
  }, onError));
  stop = () => { clearTimeout(timer); off.forEach(f => f()); stop = null; };
}
export async function logout() {
  stop?.(); await signOut(auth); await terminate(db); await clearIndexedDbPersistence(db).catch(() => {});
}
