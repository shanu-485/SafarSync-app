// src/lib/firebase.ts
// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// Your web app's Firebase configuration
// IMPORTANT: This is a public configuration and is safe to expose on the client-side.
// Security is handled by Firebase Security Rules on the backend.
const firebaseConfig = {
  "projectId": "studio-9937278601-33f6b",
  "appId": "1:218575974893:web:fe988998acd0144ebfb7e4",
  "storageBucket": "studio-9937278601-33f6b.firebasestorage.app",
  "apiKey": "AIzaSyDH7wFAcduYFdhru5cWlkH5ykwkn1eljCw",
  "authDomain": "studio-9937278601-33f6b.firebaseapp.com",
  "measurementId": "",
  "messagingSenderId": "218575974893"
};

// Initialize Firebase
// We check if an app is already initialized to prevent errors during hot-reloading in development.
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// Export the Firebase services that you'll use in your application.
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

export { app, auth, db, storage };
