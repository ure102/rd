// Reemplazar estos valores por los de Firebase Console > Configuración del proyecto.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const firebaseConfig = {
 apiKey: "AIzaSyBlZTMxUBltQhzsXWOLmcUWgPnCv282o4Y",
  authDomain: "tevere-682a7.firebaseapp.com",
  projectId: "tevere-682a7",
  storageBucket: "tevere-682a7.firebasestorage.app",
  messagingSenderId: "283838739999",
  appId: "1:283838739999:web:4bd8bd50774eb499bb072a"
};

export const firebaseConfigured = !Object.values(firebaseConfig).some(v => String(v).startsWith('PEGAR') || String(v).includes('TU-PROYECTO'));
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
