import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signOut, updateProfile,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection, query, where, getDocs, onSnapshot, orderBy, limit
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDD7c2teMIfb9ccbxmgODIJcSDQTVRgyBI",
  authDomain: "f-education-139c4.firebaseapp.com",
  projectId: "f-education-139c4",
  storageBucket: "f-education-139c4.firebasestorage.app",
  messagingSenderId: "850184686466",
  appId: "1:850184686466:web:9ccb988f4741c1346e9d9b",
  measurementId: "G-H7X7287KJ7"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Analytics bersifat opsional (tidak boleh membuat halaman error)
import("https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js")
  .then(m => m.getAnalytics(app))
  .catch(() => {});

export {
  onAuthStateChanged, signOut, updateProfile,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup,
  doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection, query, where, getDocs, onSnapshot, orderBy, limit
};
