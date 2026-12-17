#!/usr/bin/env python3
"""Build the ARM64 APPLaunch package. The host never needs root."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import stat
import subprocess
import tempfile

repo = Path(__file__).resolve().parents[1]
os.chdir(repo)
parser = argparse.ArgumentParser()
parser.add_argument('--no-build', action='store_true')
parser.add_argument('--version', help='Debian version override for local pre-release tests')
args = parser.parse_args()
if not args.no_build:
    subprocess.run(['scripts/build.sh','arm64'],check=True)
exe = Path('dist/pulse-clash-arm64')
elf = exe.read_bytes()[:20]
assert elf[:6] == b'\x7fELF\x02\x01' and elf[18:20] == b'\xb7\0', 'expected aarch64 ELF'
control = Path('packaging/control').read_text()
fields = dict(line.split(': ',1) for line in control.splitlines() if not line.startswith(' '))
name, version, arch = fields['Package'],fields['Version'],fields['Architecture']
assert name == 'pulse-clash' and arch == 'arm64'
if args.version:
    subprocess.run(['dpkg','--validate-version',args.version],check=True)
    control = control.replace('Version: '+version+'\n','Version: '+args.version+'\n')
    version = args.version
icon = Path('share/images/pulse-clash.png')
assert icon.read_bytes()[16:24] == b'\0\0\1\0'*2
desktop = Path('applications/pulse-clash.desktop')
for item in ('Name=PULSE','Exec=bin/pulse-clash','Terminal=false','Icon='+str(icon),'Type=Application'):
    assert item in desktop.read_text().splitlines(),item
output = Path('dist') / f'{name}_{version}_{arch}.deb'
assets = sorted(Path('assets/art').glob('*.webp'))
assert len(assets)==111
js = sorted(Path('game').rglob('*.js'))
assert len(js)==9
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
with tempfile.TemporaryDirectory(prefix='stage-',dir=repo/'build') as tmp:
    root = Path(tmp)
    app = root/'usr/share/APPLaunch'
    docs = root/'usr/share/doc'/name
    meta = root/'DEBIAN'
    meta.mkdir()
    def install(src,dest,mode=0o644):
        dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(src,dest)
        dest.chmod(mode)
    install(exe,app/'bin'/name,0o755)
    for f in (desktop,icon): install(f,app/f)
    for f in assets+js: install(f,app/'share'/name/f)
    for f in sorted(Path('licenses').glob('*')): install(f,docs/f.name)
    install('docs/web-source.json',docs/'web-source.json')
    files = [f for f in sorted((root/'usr').rglob('*')) if f.is_file()]
    size = sum((f.stat().st_size+1023)//1024 for f in files)
    (meta/'control').write_text(control.replace('Description: ',f'Installed-Size: {size}\nDescription: ',1))
    (meta/'md5sums').write_text(''.join(f'{hashlib.md5(f.read_bytes()).hexdigest()}  {f.relative_to(root)}\n' for f in files))
    # Default to the timestamp of the imported PULSE game revision.
    epoch = int(os.getenv('SOURCE_DATE_EPOCH','1794649986'))
    for f in [root,*root.rglob('*')]:
        if f.is_dir(): f.chmod(0o755)
        elif not f.stat().st_mode & stat.S_IXUSR: f.chmod(0o644)
        os.utime(f,(epoch,epoch))
    subprocess.run(['dpkg-deb','-Zxz','--root-owner-group','--build',root,output],
                   check=True,env={**os.environ,'COPYFILE_DISABLE':'1','SOURCE_DATE_EPOCH':str(epoch)})
    with tempfile.TemporaryDirectory(dir=repo/'build') as verify:
        subprocess.run(['dpkg-deb','-x',output,verify],check=True)
        for f in files: assert sha(f)==sha(Path(verify)/f.relative_to(root)),f
        assert os.access(Path(verify)/'usr/share/APPLaunch/bin'/name,os.X_OK)
print(f'Verified {len(files)} package files')
print(sha(output),output)
print(sha(exe),exe)
