// Firebase Auth + Firestore adapter. Loaded lazily from Google's CDN only when
// config.js holds a real config, so local-only mode never touches the network.
//
// Firestore layout
//   users/{uid}            { householdId }
//   households/{hid}       { owner, members: [uid], invitedEmails: [email],
//                            state: {...whole ledger incl. snapshots}, updatedAt, updatedBy, rev }
import { firebaseConfig } from './config.js';

const VERSION = '10.12.2';
const CDN = `https://www.gstatic.com/firebasejs/${VERSION}/`;
let fb = null;

export const cloudConfigured = () =>
  !!(firebaseConfig && firebaseConfig.apiKey && !String(firebaseConfig.apiKey).startsWith('PASTE'));

async function load() {
  if (fb) return fb;
  const [app, auth, fs] = await Promise.all([
    import(CDN + 'firebase-app.js'),
    import(CDN + 'firebase-auth.js'),
    import(CDN + 'firebase-firestore.js'),
  ]);
  const instance = app.initializeApp(firebaseConfig);
  fb = { auth, fs, a: auth.getAuth(instance), db: fs.getFirestore(instance) };
  return fb;
}

/* ---------- Auth ---------- */
export async function watchAuth(cb) {
  const f = await load();
  return f.auth.onAuthStateChanged(f.a, cb);
}
export async function signInGoogle() {
  const f = await load();
  return f.auth.signInWithPopup(f.a, new f.auth.GoogleAuthProvider());
}
export async function signInEmail(email, password) {
  const f = await load();
  return f.auth.signInWithEmailAndPassword(f.a, email, password);
}
export async function createEmailAccount(email, password) {
  const f = await load();
  const cred = await f.auth.createUserWithEmailAndPassword(f.a, email, password);
  try { await f.auth.sendEmailVerification(cred.user); } catch { /* non-fatal */ }
  return cred;
}
export async function resetPassword(email) {
  const f = await load();
  return f.auth.sendPasswordResetEmail(f.a, email);
}
export async function signOut() {
  const f = await load();
  return f.auth.signOut(f.a);
}
export async function resendVerification() {
  const f = await load();
  if (f.a.currentUser) return f.auth.sendEmailVerification(f.a.currentUser);
}

/** Turn Firebase error codes into plain directions. */
export function authMessage(err) {
  const code = err?.code || '';
  const map = {
    'auth/invalid-credential': 'That email and password don’t match an account. Check both, or reset the password.',
    'auth/wrong-password': 'That password doesn’t match. Try again or reset it.',
    'auth/user-not-found': 'No account uses that email yet. Create one instead.',
    'auth/email-already-in-use': 'An account already uses that email. Sign in instead.',
    'auth/weak-password': 'Use a password of at least 6 characters.',
    'auth/invalid-email': 'That email address looks incomplete.',
    'auth/popup-closed-by-user': 'The Google window closed before sign-in finished. Try again when ready.',
    'auth/popup-blocked': 'The browser blocked the Google window. Allow pop-ups for this site and try again.',
    'auth/unauthorized-domain': 'This site’s domain isn’t on the Firebase authorized list yet. Add it under Authentication → Settings → Authorized domains.',
    'auth/operation-not-allowed': 'This sign-in method is turned off in Firebase. Enable it under Authentication → Sign-in method.',
    'auth/network-request-failed': 'Couldn’t reach Firebase. Check the connection and try again.',
    'permission-denied': 'Firebase refused access. Make sure firestore.rules from this project are published.',
  };
  return map[code] || `Sign-in didn’t complete (${code || err?.message || 'unknown error'}).`;
}

/* ---------- Household data ---------- */
const clean = (x) => JSON.parse(JSON.stringify(x)); // strips undefined, which Firestore rejects

export async function getHouseholdId(uid) {
  const { fs, db } = await load();
  const snap = await fs.getDoc(fs.doc(db, 'users', uid));
  return snap.exists() ? snap.data().householdId || null : null;
}

export async function createHousehold(user, state) {
  const { fs, db } = await load();
  const ref = fs.doc(fs.collection(db, 'households'));
  await fs.setDoc(ref, {
    owner: user.uid,
    members: [user.uid],
    invitedEmails: [],
    state: clean(state),
    updatedAt: fs.serverTimestamp(),
    updatedBy: user.uid,
    rev: 'init',
  });
  await fs.setDoc(fs.doc(db, 'users', user.uid), { householdId: ref.id });
  return ref.id;
}

export async function loadHousehold(hid) {
  const { fs, db } = await load();
  const snap = await fs.getDoc(fs.doc(db, 'households', hid));
  if (!snap.exists()) return null;
  return snap.data();
}

export async function saveState(hid, uid, state, rev) {
  const { fs, db } = await load();
  await fs.updateDoc(fs.doc(db, 'households', hid), {
    state: clean(state), updatedAt: fs.serverTimestamp(), updatedBy: uid, rev,
  });
}

export async function listenHousehold(hid, cb) {
  const { fs, db } = await load();
  return fs.onSnapshot(fs.doc(db, 'households', hid), (snap) => {
    if (!snap.exists() || snap.metadata.hasPendingWrites) return;
    cb(snap.data());
  });
}

export async function invitePartner(hid, email) {
  const { fs, db } = await load();
  await fs.updateDoc(fs.doc(db, 'households', hid), { invitedEmails: fs.arrayUnion(email.trim().toLowerCase()) });
}

export async function joinHousehold(hid, user) {
  const { fs, db } = await load();
  await fs.updateDoc(fs.doc(db, 'households', hid), { members: fs.arrayUnion(user.uid) });
  await fs.setDoc(fs.doc(db, 'users', user.uid), { householdId: hid });
}
