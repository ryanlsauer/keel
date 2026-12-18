// ─────────────────────────────────────────────────────────────────────────────
// Paste your Firebase web app config here (Firebase console → Project settings
// → General → Your apps → SDK setup and configuration → "Config").
//
// These values are not secrets: they identify your project to Google. Access to
// your data is controlled by firestore.rules, which you deploy separately.
//
// Leave apiKey as "PASTE_..." and Keel runs in local-only mode (data stays in
// this browser). Everything except sign-in and sync works without Firebase.
// ─────────────────────────────────────────────────────────────────────────────
export const firebaseConfig = {
  apiKey: "AIzaSyC4C-fwsAkXUokTp7ePep1wtUDnfa9TH1w",
  authDomain: "keel-471a7.firebaseapp.com",
  projectId: "keel-471a7",
  storageBucket: "keel-471a7.firebasestorage.app",
  messagingSenderId: "424557618120",
  appId: "1:424557618120:web:9848710db9b416f6b796fd"
};

// Which sign-in buttons to show. Enable the matching providers in
// Firebase console → Authentication → Sign-in method.
export const authProviders = { google: true, email: true };
