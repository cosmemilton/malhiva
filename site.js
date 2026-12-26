const root = document.documentElement;
const toggle = document.querySelector('#theme');
function theme(value, persist = false) {
  root.dataset.theme = value;
  toggle.querySelector('span').textContent = value === 'dark' ? '☀' : '☾';
  toggle.setAttribute('aria-label', value === 'dark' ? 'Usar tema claro' : 'Usar tema escuro');
  document.querySelector('meta[name="theme-color"]').content = value === 'dark' ? '#091123' : '#fafaff';
  document.querySelectorAll('[data-light]').forEach(el => {
    const next = el.dataset[value];
    if(el.getAttribute('src') !== next) el.setAttribute('src', next);
  });
  if(persist) try { localStorage.setItem('malhiva-site-theme', value); } catch {}
}
let saved;
try { saved = localStorage.getItem('malhiva-site-theme'); } catch {}
const prefersDark = matchMedia('(prefers-color-scheme: dark)');
theme(saved === 'dark' || saved === 'light' ? saved : prefersDark.matches ? 'dark' : 'light');
toggle.addEventListener('click', () => theme(root.dataset.theme === 'dark' ? 'light' : 'dark', true));
const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
function show(tab, focus = false) {
  for (const el of tabs) {
    const active = el === tab;
    el.setAttribute('aria-selected', String(active));
    el.tabIndex = active ? 0 : -1;
    document.getElementById(el.getAttribute('aria-controls')).hidden = !active;
  }
  if(focus) tab.focus();
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => show(tab));
  tab.addEventListener('keydown', event => {
    const targets = {ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1};
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    show(tabs[targets[event.key]], true);
  });
});
const nav = Array.from(document.querySelectorAll('.top nav a'));
function mark(id) {
  nav.forEach(a => a.hash === id ? a.setAttribute('aria-current','location') : a.removeAttribute('aria-current'));
}
window.addEventListener('hashchange', () => mark(location.hash || '#inicio'));
mark(location.hash || '#inicio');
// Release assets are discovered from the official public repository. On network
// errors, rate limits or before the first release, links still open Releases.
async function loadDownloads() {
  try {
    const response = await fetch('https://api.github.com/repos/cosmemilton/malhiva/releases/latest', { headers: { Accept: 'application/vnd.github+json' } });
    if (!response.ok) return;
    const release = await response.json();
    if (!Array.isArray(release.assets)) return;
    const patterns = { win: /-win-x64\.exe$/i, AppImage: /\.AppImage$/i, deb: /\.deb$/i };
    document.querySelectorAll('[data-download]').forEach(link => {
      const asset = release.assets.find(item => patterns[link.dataset.download]?.test(item.name));
      if (asset?.browser_download_url?.startsWith('https://github.com/cosmemilton/malhiva/releases/download/')) link.href = asset.browser_download_url;
    });
  } catch { /* Keep the Releases links. */ }
}
void loadDownloads();