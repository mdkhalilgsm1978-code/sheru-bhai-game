/* ============================================================================
   SHERU BHAI — Firebase web configuration
   ----------------------------------------------------------------------------
   Leave this as `null` to run the game in LOCAL MODE:
     • Everything works offline on this device.
     • The leaderboard shows only your own real records (no fake players).

   To enable the GLOBAL leaderboard, follow FIREBASE_SETUP.md, then replace
   `null` below with your Firebase web app config, like this:

     window.SHERU_FIREBASE_CONFIG = {
       apiKey: "AIza...",
       authDomain: "your-project.firebaseapp.com",
       projectId: "your-project",
       storageBucket: "your-project.appspot.com",
       messagingSenderId: "123456789012",
       appId: "1:123456789012:web:abcdef0123456789"
     };

   Note: a Firebase web apiKey is an identifier, not a secret password.
   Your data is protected by firestore.rules + the submitScore Cloud Function,
   not by hiding this config.
   ============================================================================ */
window.SHERU_FIREBASE_CONFIG = {
  apiKey: "AIzaSyAYtIyTr0v3p20AJZcAfsuUY5C5PSshlH8",
  authDomain: "sheru-bhai-9d1e8.firebaseapp.com",
  projectId: "sheru-bhai-9d1e8",
  storageBucket: "sheru-bhai-9d1e8.firebasestorage.app",
  messagingSenderId: "315415024069",
  appId: "1:315415024069:web:effe3b3ab76a0c28307bac"
};
