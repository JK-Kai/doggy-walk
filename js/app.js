// Mobile menu toggle. Nothing else happens in phase 1.
const toggle = document.getElementById('menu-toggle');
const header = document.querySelector('.site-header');

function setOpen(open) {
  if (!toggle) return;
  toggle.setAttribute('aria-expanded', String(open));
  if (header) header.classList.toggle('menu-open', open);
}

if (toggle) {
  toggle.addEventListener('click', () => {
    setOpen(toggle.getAttribute('aria-expanded') !== 'true');
  });
  document.querySelectorAll('#site-nav a').forEach((a) => {
    a.addEventListener('click', () => setOpen(false));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });
}
