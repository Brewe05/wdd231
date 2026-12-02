// Firebase web-app settings. These values are meant to be public (they are not secrets);
// what protects your data is firestore.rules plus the admin login.
// To go back to the other modes (server.js / static), set the apiKey to ''.
export const firebaseConfig = {
  apiKey: 'AIzaSyCVvi3YP2EaTQpX-4MpaBVZeVjbnaqfdf0',
  authDomain: 'brwedding-a983e.firebaseapp.com',
  projectId: 'brwedding-a983e',
  storageBucket: 'brwedding-a983e.firebasestorage.app',
  messagingSenderId: '105805237562',
  appId: '1:105805237562:web:70e8ea273a0a4ff76ad403'
};

export const FIREBASE_ENABLED = !!firebaseConfig.apiKey;
export const FIREBASE_SDK = '10.14.1'; // loaded from Google's CDN
