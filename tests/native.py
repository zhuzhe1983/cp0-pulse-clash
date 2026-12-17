#!/usr/bin/env python3
"""Run two compiled PULSE executables through their normal menu & card controls.

Only the radio and NFC device boundaries use stdin/stdout fixtures. The second
executable may be the installed ARM64 build on a real CardputerZero over SSH.
No state, GPIO, NFC reader, radio or framebuffer is accessed in --bridge mode.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
CUSTOM=['H038','H027','H003','H024','H010','H011','H025','H015']
MIME='application/vnd.pulse.card+json'

def record(data,mime=MIME,extra=False):
    payload=json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()
    media=mime.encode()
    message=bytes([0x92 if extra else 0xd2,len(media),len(payload)])+media+payload
    if extra: message+=bytes([0x51,1,2,ord('U'),4,ord('x')])
    return message.hex()

def card(rid,star=None):
    body={'v':1,'cardId':rid}
    if star is not None: body['star']=star
    return record(body,extra=True)

class Console:
    def __init__(self,exe,lang='zh',seed=79,remote=None,save_dir=None,diagnostics=False):
        prefix=[]
        env=os.environ.copy()
        env.pop('PULSE_SAVE_DIR',None)
        if save_dir: env['PULSE_SAVE_DIR']=str(save_dir)
        if diagnostics: env['PULSE_DIAGNOSTICS']='1'
        if remote:
            if remote.startswith('-'): raise ValueError('expected user@device')
            prefix=(['sshpass','-e'] if env.get('SSHPASS') else [])+[
                'ssh','-T','-o','ConnectTimeout=8','-o','ServerAliveInterval=10',remote]
            exe='/usr/share/APPLaunch/bin/pulse-clash'
        self.tx=[]
        self.count=0
        self.proc=subprocess.Popen(prefix+[str(exe),'--lang',lang,'--seed',str(seed),'--bridge'],
            cwd=ROOT,env=env,text=True,encoding='utf-8',stdin=subprocess.PIPE,stdout=subprocess.PIPE,bufsize=1)
        self.s=self.read()

    def read(self):
        while True:
            line=self.proc.stdout.readline().strip()
            if not line: raise ValueError('game closed unexpectedly')
            if line.startswith('TX '):
                assert len(line)==79,line
                self.tx.append(line[3:])
            else: return json.loads(line)

    def key(self,cmd):
        self.proc.stdin.write(cmd+'\n')
        self.proc.stdin.flush()
        self.count+=1
        self.s=self.read()
        return self.s

    def keys(self,*commands):
        for cmd in commands: self.key(cmd)
        return self.s

    def packet(self,kind):
        assert self.tx,(kind,self.s)
        data=self.tx.pop(0)
        assert int(data[8:10],16)==kind,(kind,data)
        return data

    def __enter__(self): return self
    def __exit__(self,t,v,b):
        self.proc.stdin.close()
        try:
            rc=self.proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            self.proc.wait()
            raise
        finally: self.proc.stdout.close()
        if t is None: assert rc==0,rc

def setup(console,band,custom):
    p=console
    p.keys('x','ok',*(['c']*(band-1)))
    assert p.s['screen']=='wire' and p.s['band']==band
    if custom:
        p.keys('n','b','f','ok','n')
        assert p.s['nfc']=='ok' and p.s['deckSizes']==[0,10]
        for i,rid in enumerate(CUSTOM):
            cmd='tag TEST'+str(i)+' '+card(rid)
            p.keys(cmd,cmd)
            assert p.s['deckSizes']==[i+1,10],p.s
        p.key('8')
        assert p.s['screen']=='wire' and p.s['wireDeck']==1 and p.s['nfc']=='off'

def sync(host,guest,band,custom):
    for p in (host,guest): setup(p,band,custom)
    host.keys('ok','f','ok')
    assert host.s['phase']=='listen'
    room=host.s['room']
    guest.keys('x','ok','0','1','back',*room,'ok','f','ok')
    assert guest.s['room']==room and guest.s['phase']=='join'
    # Drop the first JOIN. Verify no retransmission occurs before its timeout.
    join=guest.packet(1)
    guest.key('wait 1100')
    assert not guest.tx
    guest.key('wait 200')
    assert guest.packet(1)==join
    host.key('packet '+join)
    guest.key('packet '+host.packet(2))
    host.key('packet '+guest.packet(3))
    guest.key('packet '+host.packet(4))
    assert host.s['hash']==guest.s['hash'] and host.s['ready'] and not guest.s['ready']
    assert host.s['screen']==guest.s['screen']=='board'
    if custom:
        for p in (host,guest): assert p.key('n')['nfc']=='ok'
        g=guest.key('tag EARLY '+card('H038',1))
        assert g['hash']==host.s['hash'] and not guest.tx
    if band>=5:
        assert host.key('n')['nfc']=='off' and 'NFC' in host.s['toast']

def choose(p,a,tap=False):
    op=a['op']
    before=p.s['seq']
    if op=='end':
        p.keys('7','ok')
    elif op=='play':
        if tap:
            p.key('tag STAMP '+card('H038',1))
        else:
            p.key('4')
            index=p.s['hand'].index(a['card'])
            p.keys(*['c']*((index-p.s['focus'][2])%len(p.s['hand'])),'ok')
            if p.s.get('dialog') and 'mode' not in a: p.keys('z','ok')
            if p.s.get('dialog') and 'mode' in a:
                if a['mode']=='temp': p.key('x')
                p.key('ok')
    else:
        p.key('5')
        own=p.s['units'][p.s['me']]
        if op=='support': index=next(i for i,u in enumerate(own) if u[1] in ('xiao_yin','art_h038a'))
        else: index=[u[0] for u in own].index(a['from'])
        p.keys(*['c']*((index-p.s['focus'][1])%len(own)),'ok')
        if p.s.get('dialog'):
            if p.s['index']!=int(op!='attack'): p.key('x')
            p.key('ok')
    if p.s.get('aim'):
        index=p.s['aim'].index(a['target'])
        p.keys(*['c']*index,'ok')
    assert p.s['seq']==before+1 and p.s['waiting'],(a,p.s)

def play(exe,remote,band,custom):
    with Console(exe,'zh',31) as host,Console(exe,'en',737,remote) as guest:
        sync(host,guest,band,custom)
        meta=json.loads(subprocess.check_output(['node','tests/plan.cjs',str(host.s['seed']),
                          *(CUSTOM if custom else [])],cwd=ROOT))
        assert meta['start']==host.s['hash']
        retries=0
        for i,event in enumerate(meta['moves']):
            a,b=(host,guest) if event['seat']==0 else (guest,host)
            assert a.s['ready'] and not b.s['ready']
            choose(a,event['command'],custom and i==0)
            move=a.packet(5)
            assert a.s['hash']==event['after'],(i,event,a.s)
            if i%8==2:
                bad=move[:41]+('a' if move[41]!='a' else 'b')+move[42:]
                old=b.s['hash']
                b.key('packet '+bad)
                assert b.s['hash']==old and not b.tx
            b.key('packet '+move)
            ack=b.packet(6)
            if i%8==0 or i==len(meta['moves'])-1:
                retries+=1
                a.key('wait 2100')
                assert move==a.packet(5)
                b.key('packet '+move)
                assert b.packet(6)==ack
            a.key('packet '+ack)
            assert a.s['hash']==b.s['hash']==event['after']
            assert not a.s['waiting'] and not a.tx and not b.tx
        assert host.s['winner']==guest.s['winner']==meta['winner']
        assert host.s['screen']==guest.s['screen']=='result'
        host.key('ok')
        guest.key('packet '+host.packet(7))
        assert guest.s['screen']=='result'
        guest.key('ok')
        assert host.s['screen']==guest.s['screen']=='home'
        print(json.dumps(dict(band=band,custom=custom,moves=len(meta['moves']),retries=retries,
             winner=meta['winner'],keys_and_events=host.count+guest.count,hash=meta['moves'][-1]['after'])),flush=True)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--exe',default='dist/pulse-clash-desktop')
    ap.add_argument('--remote',help='Optional user@device for the guest executable')
    args=ap.parse_args()
    for band,custom in [(1,True),(5,False),(2,False)]: play(args.exe,args.remote,band,custom)

if __name__=='__main__': main()
