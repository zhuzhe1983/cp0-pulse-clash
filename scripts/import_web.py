#!/usr/bin/env python3
"""Import an immutable PULSE web snapshot without running its site generator."""
import hashlib
import json
import subprocess
import sys
from pathlib import Path

here = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1] if len(sys.argv) > 1 else here.parents[2]/'pulse_card_game_web').resolve()
web, art = here/'game/web', here/'assets/art'
web.mkdir(exist_ok=True, parents=True)
art.mkdir(exist_ok=True, parents=True)
revision = subprocess.check_output(['git','-C',source,'rev-parse','HEAD'], text=True).strip()
manifest = {'repository':'pulse_card_game_web', 'commit':revision, 'files':{}}

def take(path, dst=None):
    data = (source/path).read_bytes()
    manifest['files'][str(path)] = hashlib.sha256(data).hexdigest()
    if dst:
        dst.write_bytes(data)
    return data

for name in ('src/clash/engine.js','src/clash/nfc.js','src/readers.js'):
    take(name, web/Path(name).name)
config = {}
for name in ('capabilities','clash_playtest','clash_roster_96','clash_services','clash_tactics','clash_balance'):
    config[name] = json.loads(take('content/clash/'+name+'.json'))
config['en'] = json.loads(take('shared/locales/en.json'))
cards = json.loads(take('wiki/data/cards.json'))['cards']
by_rid = {c['rid']:c for c in cards}
for card in config['clash_roster_96']['cards']:
    asset = by_rid[card['rid']]['assets']['web']['char_webp']
    data = take('wiki/'+asset['path'],art/(card['template_id']+'.webp'))
    assert hashlib.sha256(data).hexdigest() == asset['sha256']
for key in [c['template_id'] for c in config['clash_tactics']['cards']] + ['card-back','tabletop','core-frame']:
    take('src/clash/scene/raster-v1/'+key+'.webp',art/(key+'.webp'))
assert len(cards)==96 and len(config['clash_tactics']['cards'])==12
(web/'data.js').write_text('globalThis.PulseData='+json.dumps(config, ensure_ascii=False, separators=(',',':'))+';\n')
(here/'docs/web-source.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print('Imported 96 device cards, 12 tactics and web rules from', revision)
