import { auth, db } from './firebase.js';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { doc, getDoc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

export async function login(email,password){const cred=await signInWithEmailAndPassword(auth,email,password);const snap=await getDoc(doc(db,'users',cred.user.uid));if(!snap.exists()){await signOut(auth);throw new Error('La cuenta no tiene un perfil habilitado.');}const profile=snap.data();if(profile.status!=='active'){await signOut(auth);throw new Error('Tu cuenta todavía no está habilitada.');}return profile;}
export async function registerReseller({name,email,password,phone,slug}){const cred=await createUserWithEmailAndPassword(auth,email,password);await setDoc(doc(db,'users',cred.user.uid),{name,email,phone,role:'reseller',status:'pending',createdAt:serverTimestamp()});await setDoc(doc(db,'resellerPublic',cred.user.uid),{name,slug,whatsapp:phone,active:false,createdAt:serverTimestamp()});return cred.user;}
export async function getProfile(uid){const snap=await getDoc(doc(db,'users',uid));return snap.exists()?snap.data():null;}
export {auth,signOut,onAuthStateChanged};
