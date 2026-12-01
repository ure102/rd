import { login, auth, getProfile, signOut } from './auth.js';
import { $, showMessage } from './common.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

const msg = $('#message');
let redirecting = false;
onAuthStateChanged(auth, async user => {
  if (!user || redirecting) return;
  try {
    const profile = await getProfile(user.uid);
    if (!profile || profile.status !== 'active') { await signOut(auth); return; }
    redirecting = true;
    location.href = profile.role === 'master' ? 'master.html' : 'panel-hijo.html';
  } catch (error) { showMessage(msg, error.message || 'No se pudo verificar tu perfil.', 'error'); }
});
$('#loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const profile = await login($('#email').value.trim(), $('#password').value);
    redirecting = true;
    location.href = profile.role === 'master' ? 'master.html' : 'panel-hijo.html';
  } catch (error) { showMessage(msg, error.message, 'error'); }
});
