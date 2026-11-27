const config = window.PORTFOLIO_LINKS || {};
let configured = 0;
for (const key of ['application', 'repository']) {
  try {
    const url = new URL(config[key]);
    if (url.protocol !== 'https:' || url.username || url.password) continue;
    const link = document.getElementById(key);
    link.href = url.href;
    link.hidden = false;
    configured++;
  } catch { /* Keep unavailable destinations hidden. */ }
}
const note = document.getElementById('publication-note');
if (configured === 2) note.hidden = true;
else if (configured === 1) note.textContent = 'Um link de publicação ainda não está configurado.';
