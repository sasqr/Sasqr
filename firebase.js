// firebase.js — здесь живёт ВСЯ работа с Firebase.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, deleteUser,
  reauthenticateWithCredential, EmailAuthProvider
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getFirestore, doc, collection, setDoc, getDoc, getDocs, addDoc,
  deleteDoc, onSnapshot, query, where, orderBy, limit
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

// ---- Конфиг вашего проекта ----
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyC_hIe8AKz3ZkWTOwRfhFxvqogxR6YIMzM",
  authDomain: "sasqr-messenger.firebaseapp.com",
  projectId: "sasqr-messenger",
  storageBucket: "sasqr-messenger.firebasestorage.app",
  messagingSenderId: "247223945101",
  appId: "1:247223945101:web:f92ed7b891788065831fc4"
};

const app  = initializeApp(FIREBASE_CONFIG);
export const auth = getAuth(app);
export const db   = getFirestore(app);

// ---- Обёртки над Firestore ----
export const F = {
  doc: (...a) => doc(db, ...a),
  collection: (...a) => collection(db, ...a),
  setDoc, getDoc, getDocs, addDoc, deleteDoc, onSnapshot,
  query, where, orderBy, limit
};

// ---- Обёртки над Auth ----
export const Au = {
  auth,
  createUser: (email, pw) => createUserWithEmailAndPassword(auth, email, pw),
  signIn:      (email, pw) => signInWithEmailAndPassword(auth, email, pw),
  signOut:     ()          => signOut(auth),
  onAuth:      cb          => onAuthStateChanged(auth, cb),
  deleteUser:  u           => deleteUser(u),
  reauth:      (u, cred)   => reauthenticateWithCredential(u, cred),
  EmailAuthProvider
};