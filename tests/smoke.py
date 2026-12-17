#!/usr/bin/env python3
"""Exercise the native renderer, saves, menus and PULSE Web NFC messages."""
import argparse
from pathlib import Path
import tempfile
import subprocess
import json
from native import Console,ROOT,record,card

def roster():
    js="""const {M}=require('./tests/load.cjs');console.log(JSON.stringify({
        tags:M.roster.map(c=>[c.rid,c.star,c.template_id]),
        catalog:M.catalog.map(c=>c.template_id),editable:M.editable.map(c=>c.template_id)}));"""
    return json.loads(subprocess.check_output(['node','-e',js],cwd=ROOT))

def cards(p,data):
    assert p.key('n')['screen']=='scan'
    assert p.s['nfc']=='ok'
    for i,h in enumerate(['blank','error','other','d2','d00000',card('H038',4),card('H024',1),card('X999'),
        record({'v':2,'cardId':'H038'}),record({'v':1,'cardId':'H038'},'application/json')]):
        assert p.key(f'tag BAD{i} '+h)['screen']=='scan' and p.s['toast']
    player={'v':1,'game':'pcg','type':'player','id':'f154c1c3-fe85-461a-9723-789fb96e285e','skin':'02','name':'体验者'}
    player_tag=record(player,'application/vnd.pcg.identity+json')
    assert p.key('tag USER '+player_tag)['player']==player['name']
    for rid,star,template in data['tags']:
        event='tag '+rid+' '+card(rid,star)
        assert p.key(event)['screen']=='info' and p.s['card']==template,(rid,p.s)
        p.key('esc')
        assert p.key(event)['screen']=='scan' # same UID within debounce interval
    p.key('wait 1600')
    assert p.key(event)['screen']=='info'
    p.keys('esc','n')
    assert p.s['screen']=='home' and p.s['nfc']=='off'
    assert p.key('tag STAMP '+card('H038'))['screen']=='home'
    p.keys('x','x','ok','ok','n')
    old=p.s['hash']
    for i,h in enumerate([card('H027'),card('H024'),player_tag,'blank','error']):
        assert p.key(f'tag OFF{i} '+h)['hash']==old and p.s['toast']
    deployed=p.key('tag STAMP '+card('H038',1))
    assert deployed['supply'][0]==0 and deployed['units'][0][0][1]=='xiao_yin'
    assert p.key('tag STAMP '+card('H038',1))['hash']==deployed['hash']
    p.keys('7','ok')
    old=p.s['hash']
    assert p.key('tag NOTNOW '+card('H027'))['hash']==old and p.s['toast']
    p.key('wait 5500')
    assert p.s['ready']
    p.keys('4','ok')
    assert p.s['aim']
    old=p.s['hash']
    p.key('tag AIM '+card('H027'))
    assert p.s['aim'] and p.s['hash']==old
    p.keys('esc','5','6','c','esc','4','ok','ok')
    assert not p.s['units'][1]
    p.keys('5','ok','ok','ok')
    assert p.s['bases'][1]==28
    p.keys('8','x','ok')
    assert p.s['screen']=='log'
    p.keys('esc','f','ok')
    assert p.s['screen']=='home' and p.s['resume'] and p.s['nfc']=='off'

def menus(p,data):
    p.key('h')
    for i in range(8):
        assert p.s['screen']=='help' and p.s['page']==i
        p.key('c')
    p.keys('esc','x','ok')
    for i in range(1,7):
        assert p.s['band']==i
        p.keys('d','d','d','ok','esc','x','ok','3','0','7','1','ok','esc','esc','x','c')
    p.keys('esc','f','f','f','ok')
    assert p.s['screen']=='catalog',p.s
    for mode in ('catalog','editable'):
        ids=set()
        for _ in range(3):
            first=p.s['card']
            while True:
                name=p.s['card']
                assert name not in ids,name
                ids.add(name)
                p.keys('space','c','esc','c')
                if p.s['card']==first: break
            p.key('x')
        assert ids==set(data[mode]),(mode,ids.symmetric_difference(set(data[mode])))
        if mode=='catalog':
            p.keys('esc','f','ok','x','x','ok')
            assert p.s['screen']=='builder'
    p.keys('6','b','f','ok','8')
    assert p.s['screen']=='builder' and p.s['deckSizes']==[0,10] and p.s['toast']
    p.keys('r','f','ok','8')
    assert p.s['screen']=='board' and p.s['mode']=='custom'
    p.keys('7','ok')
    assert p.s['screen']=='handoff' and 'hand' not in p.s
    p.key('ok')
    assert p.s['ready'] and p.s['me']==1 and p.s['hand']
    p.keys('esc','f','ok','f','ok')
    assert p.s['screen']=='home'
    p.keys('f','ok','x','ok','ok')
    assert p.s['mode']=='tactics' and len(p.s['aim'])==3
    p.keys('c','ok','8','x','x','ok','esc','esc')
    assert p.s['screen']=='board'

def binding(exe):
    uid='04AB1256789ADD'
    blank='tag '+uid+' blank'
    def choose(p): p.keys('f','f','ok','x','c','c','c','c')
    with tempfile.TemporaryDirectory() as d:
        with Console(exe,save_dir=d,diagnostics=True) as p:
            choose(p)
            assert p.s['card']=='pulse_bolt'
            p.key('b')
            assert p.s['screen']=='bind' and p.s['nfc']=='ok'
            for event in ['tag A1002001 '+card('H038',1),'tag A1002002 error','tag NOT_A_UID blank']:
                p.key(event)
                assert not p.s.get('dialog') and not p.s['bound']
            p.key(blank)
            assert p.s.get('dialog')
            p.key('esc')
            assert not p.s['bound']
            p.keys('wait 1600',blank,'ok')
            assert p.s['bound']==['pulse_bolt'] and p.s['screen']=='catalog' and p.s['nfc']=='off'
            assert uid.lower() not in (Path(d)/'state.json').read_text().lower()
        with Console(exe,save_dir=d,diagnostics=True) as p:
            assert p.s['bound']==['pulse_bolt']
            # Native PULSE messages always take precedence over local blank bindings.
            p.keys('n','tag '+uid+' '+card('H038',1))
            assert p.s['card']=='xiao_yin'
            p.keys('n','esc')
            assert p.s['screen']=='home' and p.s['nfc']=='off'
            p.keys('x','x','ok','ok','ok','7','ok','wait 5000','n',blank)
            assert p.s['aim'] and p.s['supply'][0]==2
            p.key('ok')
            assert not p.s['units'][1] and p.s['supply'][0]==0
        with Console(exe,save_dir=d) as p:
            p.keys('x','ok','n','b','f','ok','n',blank)
            assert p.s['deckSizes'][0]==1 and p.s['card']=='pulse_bolt'
            p.keys('wait 1600',blank)
            assert p.s['deckSizes'][0]==1
        with Console(exe,save_dir=d) as p:
            choose(p)
            p.keys('c','b',blank)
            assert p.s['dialog'] and p.s['index']==1 and p.s['bound']==['pulse_bolt']
            p.keys('f','ok')
            assert p.s['bound']==['arc_wave']
            p.keys('b','x','ok','f','ok')
            assert not p.s['bound']
        with Console(exe,save_dir=d) as p:
            p.keys('n',blank)
            assert p.s['screen']=='scan' and p.s.get('toast')
    print('Blank tag binding, priority, deck, targeting, replacement and removal passed.')

def saves(exe):
    with tempfile.TemporaryDirectory() as d:
        f=Path(d)/'state.json'
        with Console(exe,save_dir=d) as p:
            p.keys('x','x','ok','x','x','ok','8','ok','7','ok','wait 6300')
            assert p.s['ready'] and p.s['mode']=='constructed'
            digest=p.s['hash']
            p.keys('esc','f','ok','ok','x','x','ok','b','f','ok','esc','esc','l')
            assert p.s['deckSizes'][0]==0 and p.s['lang']=='en'
        with Console(exe,save_dir=d) as p:
            assert p.s['resume'] and p.s['lang']=='en'
            assert p.key('r')['hash']==digest and p.s['mode']=='constructed'
            p.keys('8','f','ok','ok','ok')
            assert p.s['screen']=='home' and p.s['resume']
        snapshot=json.loads(f.read_text())
        snapshot['resume']['actions'][0]={'op':'play','card':'does-not-exist'}
        f.write_text(json.dumps(snapshot))
        with Console(exe,save_dir=d) as p:
            p.key('r')
            assert not p.s['resume'] and p.s['screen']=='home'
        f.write_text('{"v":1,"decks":')
        with Console(exe,save_dir=d) as p:
            assert not p.s['resume'] and p.s['deckSizes']==[10,10]

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--exe',default='dist/pulse-clash-desktop')
    ap.add_argument('--remote')
    args=ap.parse_args()
    data=roster()
    for lang in ['zh','en']:
        with Console(args.exe,lang,remote=args.remote,diagnostics=True) as p:
            cards(p,data)
            print(lang,'96 NFC cards, player, invalid tags, debounce, costs, turns and targeting passed.',flush=True)
        with Console(args.exe,lang,remote=args.remote,diagnostics=True) as p:
            menus(p,data)
            print(lang,'108 illustrated cards, 115 deck entries, controls and hotseat passed.',flush=True)
    if not args.remote:
        binding(args.exe)
        saves(args.exe)
        print('Save, independent deck snapshot, corrupted replay and truncated settings passed.')
if __name__=='__main__': main()
