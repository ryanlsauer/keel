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
  apiKey: 'PASTE_YOUR_API_KEY',
  authDomain: 'your-project.firebaseapp.com',
  projectId: 'your-project',
  storageBucket: 'your-project.appspot.com',
  messagingSenderId: '000000000000',
  appId: '1:000000000000:web:0000000000000000',
};

// Which sign-in buttons to show. Enable the matching providers in
// Firebase console → Authentication → Sign-in method.
export const authProviders = { google: true, email: true };
