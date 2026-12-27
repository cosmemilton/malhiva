"""Malhiva's root-installed, nonprivileged static release synchronizer."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import urlopen
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import hashlib
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import threading

REMOTE='https://github.com/cosmemilton/malhiva.git'
HOME=Path('/var/www/malhiva/ci')
SITE='malhiva.com.br'
SUFFIXES={'.html','.css','.js','.svg','.png','.ico','.webp','.jpg','.jpeg','.gif','.woff','.woff2','.ttf','.txt','.md','.json','.wasm','.xml'}
MAX_FILE=16*1024*1024
MAX_TOTAL=64*1024*1024
LANDING_HEADINGS={
    '/':'Docker Compose.Sem intimidar.',
    '/recursos/':'Infraestrutura que você pode ver.',
    '/tutoriais/':'Aprenda construindo.',
    '/comandos/':'Docker no dia a dia.',
    '/downloads/':'Use como preferir.',
}

def require(ok,msg):
    if not ok:
        raise ValueError(msg)

def safe_static(name):
    require(len(name)<=260 and re.fullmatch(r'[A-Za-z0-9_/-][A-Za-z0-9_.\-/]*',name),f'Invalid static pathname: {name!r}')
    require(all(p and not p.startswith('.') and not p.endswith('.') for p in name.split('/')),f'Unsafe static pathname: {name!r}')
    require(Path(name).suffix.lower() in SUFFIXES,f'Non-static pathname: {name!r}')

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs=[]
        self.headings=[]
        self.in_h1=False
    def handle_starttag(self,tag,attrs):
        if tag=='h1':
            self.in_h1=True
            self.headings.append('')
        rel=set((dict(attrs).get('rel') or '').lower().split())
        for name,val in attrs:
            if val and (name in {'src','data-light','data-dark'} or (tag=='link' and name=='href' and rel & {'stylesheet','icon','preload','modulepreload','manifest','apple-touch-icon'})):
                self.refs.append(val)

    def handle_endtag(self,tag):
        if tag=='h1':
            self.in_h1=False

    def handle_data(self,data):
        if self.in_h1:
            self.headings[-1]+=data

def validate(root):
    root=Path(root)
    seen=set()
    total=0
    for entry in root.rglob('*'):
        mode=entry.lstat().st_mode
        require(not stat.S_ISLNK(mode) and (stat.S_ISREG(mode) or stat.S_ISDIR(mode)),f'Special file: {entry}')
        if not stat.S_ISREG(mode):
            continue
        name=entry.relative_to(root).as_posix()
        safe_static(name)
        require(name.casefold() not in seen,'Duplicate static pathname')
        seen.add(name.casefold())
        size=entry.stat().st_size
        total+=size
        require(size<=MAX_FILE and total<=MAX_TOTAL and len(seen)<=2000,'Static files exceed limits')
    confirmed={path for path in ("/robots.txt", "/sitemap.xml") if (root/path.lstrip("/")).is_file()}
    for page in (*LANDING_HEADINGS,'/editor/'):
        entry=root/(page.strip('/')+'/index.html').lstrip('/')
        require(entry.is_file() and entry.stat().st_size>0,f'No HTML for {page}')
        links=Links()
        links.feed(entry.read_text(encoding='utf-8'))
        if page in LANDING_HEADINGS:
            require(links.headings==[LANDING_HEADINGS[page]],f'Unexpected heading for {page}')
        scripts=[]
        for ref in links.refs:
            dest=urlsplit(urljoin(f'https://{SITE}{page}',ref))
            if dest.hostname!=SITE or not dest.path:
                continue
            name=dest.path.lstrip('/')
            safe_static(name)
            file=root/name
            require(file.is_file() and file.stat().st_size>0,f'Missing asset: {name}')
            confirmed.add('/'+name)
            if file.suffix=='.js':
                scripts.append(name)
        require(scripts,f'No JavaScript entry found: {page}')
        if page=='/editor/':
            require(all(n.startswith('editor/assets/') for n in scripts),'Editor JS must use /editor/assets/')
        confirmed.add(page)
        confirmed.update('/'+n for n in scripts)
    return sorted(confirmed)

def check_http(root):
    paths=validate(root)
    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self,*args):
            pass
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root))) as server:
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            for path in paths:
                with urlopen(f'http://127.0.0.1:{server.server_port}{path}',timeout=5) as r:
                    local=root/(path.lstrip('/')+('index.html' if path.endswith('/') else ''))
                    require(r.status==200 and r.read(MAX_FILE+1)==local.read_bytes(),f'HTTP check failed for {path}')
        finally:
            server.shutdown()
            thread.join()
    return paths

def sync():
    def git(*args):
        env=dict(os.environ,GIT_CONFIG_NOSYSTEM='1',GIT_CONFIG_GLOBAL='/dev/null',GIT_TERMINAL_PROMPT='0')
        return subprocess.check_output(['git','--git-dir',str(HOME/'git'),'-c','core.hooksPath=/dev/null',
                                        *args],env=env,timeout=90)
    if not (HOME/'git'/'HEAD').is_file():
        git('init','--bare','--quiet')
    git('fetch','--no-tags','--depth=1',REMOTE,'refs/heads/web-release')
    rev=git('rev-parse','FETCH_HEAD^{commit}').strip().decode('ascii')
    require(re.fullmatch(r'[a-f0-9]{40}',rev),'Unexpected Git object ID')
    destination=HOME/'releases'/rev
    live=HOME/'current'
    if live.is_symlink() and live.readlink()==destination.relative_to(HOME):
        return
    with tempfile.TemporaryDirectory(dir=HOME/'releases',prefix='.check-') as name:
        staging=Path(name)
        total=0
        tree=git('ls-tree','-rz','--long',rev).split(b'\0')
        require(len(tree)<=2001,'Release has too many files')
        for entry in tree[:-1]:
            header,name=entry.split(b'\t',1)
            mode,kind,obj,length=header.split()
            require(mode==b'100644' and kind==b'blob','Release contains non-data Git objects')
            label=name.decode('ascii')
            safe_static(label)
            size=int(length)
            total+=size
            require(0<=size<=MAX_FILE and total<=MAX_TOTAL,'Release size exceeds limits')
            file=staging/label
            file.parent.mkdir(parents=True,exist_ok=True)
            with file.open('xb') as f:
                data=git('cat-file','blob',obj.decode('ascii'))
                require(len(data)==size,'Unexpected artifact length')
                f.write(data)
        paths=check_http(staging)
        if not destination.exists():
            staging.chmod(0o755)
            os.rename(staging,destination)
        else:
            require(check_http(destination)==paths,'Existing release invalid')
    if '--stage' in sys.argv:
        print(f'Validated {rev}, not activated.')
        return
    previous=live.readlink() if live.is_symlink() else None
    require(previous is not None,'Seed the current link with the previous live release before enabling pull.')
    def swap(target):
        with tempfile.TemporaryDirectory(dir=HOME,prefix='.switch-') as d:
            temp=Path(d)/'current'
            temp.symlink_to(target)
            os.replace(temp,live)
    def body(path):
        return subprocess.check_output(['curl','--noproxy','*','-fsS','--resolve',f'{SITE}:443:127.0.0.1',
                                        '--max-time','8',f'https://{SITE}{path}'],timeout=10)
    try:
        swap(destination.relative_to(HOME))
        for path in paths:
            local=destination/(path.lstrip('/')+('index.html' if path.endswith('/') else ''))
            require(hashlib.sha256(body(path)).digest()==hashlib.sha256(local.read_bytes()).digest(),
                    f'Nginx returned unexpected bytes for {path}')
    except Exception:
        swap(previous)
        raise
    print(f'Activated static release {rev}.')
    # Keep the just-tested release, current target and previous target. Garbage collection is
    # deliberately separate so this process never removes a release during activation.

if __name__=='__main__':
    if len(sys.argv)==3 and sys.argv[1]=='--check':
        print('Checks passed:',', '.join(check_http(Path(sys.argv[2]))))
    elif sys.argv[1:] in ([],['--stage']):
        sync()
    else:
        raise SystemExit('Unknown argument')
