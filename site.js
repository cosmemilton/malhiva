// Preserve links to sections of the former landing page.
const legacyRoutes = {'#recursos':'/recursos/','#tutorial':'/tutoriais/','#dicas':'/comandos/','#downloads':'/downloads/'};
if(location.pathname==='/' && legacyRoutes[location.hash]) location.replace(legacyRoutes[location.hash]);
const root = document.documentElement;
const themeButton = document.querySelector('#theme');
const icons = {
  moon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.9 13.4A9 9 0 1 1 10.6 3.1a7 7 0 0 0 10.3 10.3Z"/></svg>',
  sun: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>'
};
function setTheme(theme, save=false) {
  root.dataset.theme=theme;
  themeButton.innerHTML=icons[theme==='dark'?'sun':'moon'];
  themeButton.setAttribute('aria-label',theme==='dark'?'Usar tema claro':'Usar tema escuro');
  document.querySelector('meta[name=theme-color]').content=theme==='dark'?'#14151b':'#f9f9fc';
  document.querySelectorAll('[data-light]').forEach(img=>{img.src=img.dataset[theme]});
  if(save) try{localStorage.setItem('malhiva-site-theme',theme)}catch{}
}
let saved;try{saved=localStorage.getItem('malhiva-site-theme')}catch{}
setTheme(saved==='dark'||saved==='light'?saved:matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');
themeButton.addEventListener('click',()=>setTheme(root.dataset.theme==='light'?'dark':'light',true));
document.querySelectorAll('[data-copy]').forEach(button=>button.addEventListener('click',async()=>{
  try{
    await navigator.clipboard.writeText(button.closest('.command-block').querySelector('code').textContent.trim());
    button.textContent='Copiado!';clearTimeout(button.copyTimer);button.copyTimer=setTimeout(()=>{button.textContent='Copiar'},2000)
  }catch{button.textContent='Selecione o comando'}
}));
async function loadDownloads(){
  if(!document.querySelector('[data-download]'))return;
  try{
    const response=await fetch('https://api.github.com/repos/cosmemilton/malhiva/releases/latest',{headers:{Accept:'application/vnd.github+json'}});
    if(!response.ok)return;
    const release=await response.json();
    if(!Array.isArray(release.assets))return;
    if(/^v[0-9]+\.[0-9]+\.[0-9]+$/.test(release.tag_name))document.querySelector('#release-version').textContent='Versão '+release.tag_name.slice(1);
    const patterns={win:/-win-x64\.exe$/i,AppImage:/\.AppImage$/i,deb:/\.deb$/i,sha:/^SHA256SUMS(?:\.txt)?$/i};
    document.querySelectorAll('[data-download]').forEach(link=>{
      const asset=release.assets.find(a=>patterns[link.dataset.download]?.test(a.name));
      if(asset?.browser_download_url?.startsWith('https://github.com/cosmemilton/malhiva/releases/download/'))link.href=asset.browser_download_url
    });
  }catch{}
}
void loadDownloads();
