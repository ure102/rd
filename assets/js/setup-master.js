import { auth, db } from './firebase.js';
import { createUserWithEmailAndPassword } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { doc, getDoc, writeBatch, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { $, showMessage } from './common.js';

const state = $('#setupState'), form = $('#setupForm'), button = $('#setupButton'), message = $('#message');
let alreadyConfigured = false;

async function checkSetup() {
  const snap = await getDoc(doc(db, 'system', 'bootstrap'));
  if (snap.exists()) {
    alreadyConfigured = true;
    state.textContent = 'La plataforma ya tiene un administrador principal. El alta inicial está cerrada.';
    form.classList.add('hidden');
  } else {
    state.textContent = 'Todavía no existe un administrador principal. Podés crear el primero.';
    form.classList.remove('hidden');
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (alreadyConfigured) return;
  const name = $('#name').value.trim(), email = $('#email').value.trim().toLowerCase();
  const password = $('#password').value, password2 = $('#password2').value;
  if (password.length < 8) return showMessage(message, 'La contraseña debe tener al menos 8 caracteres.', 'error');
  if (password !== password2) return showMessage(message, 'Las contraseñas no coinciden.', 'error');
  button.disabled = true; button.textContent = 'Creando administrador…';
  try {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    const uid = credential.user.uid, batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), { name, email, role: 'master', status: 'active', createdAt: serverTimestamp() });
    batch.set(doc(db, 'system', 'bootstrap'), { masterUid: uid, createdAt: serverTimestamp() });
    await batch.commit();
    showMessage(message, 'Administrador creado correctamente. Redirigiendo al Master…', 'success');
    setTimeout(() => location.href = 'master.html', 900);
  } catch (error) {
    console.error(error);
    let detail = error.message || 'Error desconocido.';
    if (error.code === 'permission-denied') detail = 'Firestore rechazó la operación. Publicá las nuevas reglas de firestore.rules. Si Authentication ya creó el usuario, eliminá esa cuenta incompleta desde Authentication antes de repetir.';
    if (error.code === 'auth/email-already-in-use') detail = 'Ese correo ya existe en Authentication. Si quedó de un intento incompleto, eliminá esa cuenta desde Firebase Authentication antes de repetir.';
    showMessage(message, detail, 'error');
  } finally { button.disabled = false; button.textContent = 'Crear Master Admin'; }
});
checkSetup().catch(error => { console.error(error); state.textContent = 'No se pudo comprobar la configuración. Revisá la conexión y las reglas de Firestore.'; showMessage(message, error.message, 'error'); });
