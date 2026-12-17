// PLS1: a tiny stop-and-wait transport. The same packets go over both Caps.
// This is a casual game protocol. The room number is for routing, not secrecy.
(function(root){
  'use strict';
  const M=root.PulseMatch;
  const JOIN=1, OFFER=2, READY=3, START=4, MOVE=5, ACK=6, LEAVE=7, REJECT=8, MODE=9;
  const LEN=38;
  const retryFor=band=>band>=5?900:2000;
  function crc(bytes) {
    let n=65535;
    for(let i=0;i<LEN-2;i++){
      n^=bytes[i]<<8;
      for(let j=0;j<8;j++) n=(n&32768)?(n<<1)^0x1021:n<<1;
    }
    return n&65535;
  }
  function pack(packet) {
    const b=new Uint8Array(LEN), v=new DataView(b.buffer);
    b.set([80,76,83,1,packet.type,packet.seat]);
    v.setUint16(6,packet.room);
    v.setUint32(8,packet.host); v.setUint32(12,packet.guest);
    v.setUint16(16,packet.seq||0);
    if(packet.type===JOIN||packet.type===OFFER)b.set(M.encodeDeck(packet.deck),18);
    else {
      v.setUint32(18,packet.before||0); v.setUint32(22,packet.after||0);
      if(packet.action)b.set(M.encodeAction(packet.action),26);
    }
    b[33]=M.rulesHash>>>16 & 255;
    v.setUint16(34,M.rulesHash&65535);
    v.setUint16(36,crc(b));
    return Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
  }
  function unpack(hex) {
    if(typeof hex!=='string'||hex.length!==2*LEN||!/^[0-9a-f]+$/i.test(hex))return null;
    const b=Uint8Array.from(hex.match(/../g),s=>parseInt(s,16)), v=new DataView(b.buffer);
    if(v.getUint32(0)!==0x504c5301||v.getUint16(36)!==crc(b)||!b[4]||b[4]>MODE||b[5]>1)return null;
    const p={type:b[4],seat:b[5],room:v.getUint16(6),host:v.getUint32(8),guest:v.getUint32(12),
      seq:v.getUint16(16),before:v.getUint32(18),after:v.getUint32(22),
      compatible:((b[33]<<16)+v.getUint16(34))===(M.rulesHash&0xffffff)};
    if(p.type===JOIN||p.type===OFFER){
      p.deck=M.decodeDeck(Array.from(b.slice(18,33)));
      if(p.deck===undefined&&p.compatible)return null;
      p.before=p.after=0;
    }else if(p.type===MOVE){
      p.action=M.decodeAction(Array.from(b.slice(26,33)));
      if(!p.action)return null;
    }else if(b.slice(26,33).some(x=>x))return null;
    return p;
  }
  class Pair {
    constructor(seat,room,nonce,send,now=0,deck=null,moveRetryMs=retryFor(1)) {
      if(deck!==null&&!M.deckOK(deck))throw Error('Invalid local deck');
      this.deck=deck?.slice()||null;
      this.moveRetryMs=moveRetryMs;
      if(![0,1].includes(seat)||!Number.isInteger(room)||room<1000||room>9999||!(nonce>>>0))throw Error('Invalid pairing');
      this.seat=seat; this.room=room; this.send=send;
      this.host=seat===0?nonce>>>0:0;
      this.guest=seat===1?nonce>>>0:0;
      this.phase=seat===0?'listen':'join';
      this.now=now; this.seq=0; this.game=null; this.pending=null;
      this.stalled=false; this.retryCount=0; this.received=0;
      this.last=null; this.ack=null; this.lastTx=-10000; this.lastRx=now;
      this.seed=0; this.fault=''; this.versionWarning=false;
      if(seat===1)this.reliable(JOIN);
    }
    frame(type,fields={}) {
      return pack({type,seat:this.seat,room:this.room,host:this.host,guest:this.guest,deck:this.deck,...fields});
    }
    transmit(hex) {
      this.lastTx=this.now;
      this.send(hex);
    }
    reliable(type,fields={}) {
      const hex=this.frame(type,fields);
      // A CC1101 move may queue behind START or ACK while the peer rearms.
      const wait=type===MOVE?this.moveRetryMs:1250;
      this.pending={hex,type,tries:1,due:this.now+wait};
      this.stalled=false;
      this.transmit(hex);
    }
    clear() {this.pending=null;this.stalled=false;}
    tick(now) {
      this.now=now;
      const q=this.pending;
      if(!q||this.stalled||now<q.due)return false;
      if(q.tries>=9){this.stalled=true;return true;}
      q.tries++;
      this.retryCount++;
      q.due=now+Math.max(q.type===MOVE?this.moveRetryMs:0,1100+180*q.tries)+(this.seat?210:0);
      this.transmit(q.hex);
      return true;
    }
    retry(now) {
      if (!this.pending) return false;
      this.stalled=false; this.pending.tries=0; this.pending.due=now;
      return this.tick(now);
    }
    prepare(remote) {
      this.seed=M.hash(['PULSE',this.room,this.host,this.guest])||1;
      this.game=this.deck?M.create('custom',this.seed,this.seat?[remote,this.deck]:[this.deck,remote]):
        M.create('link',this.seed);
      this.initial=M.digest(this.game);
    }
    canAct() {
      return this.phase==='live' && !this.pending && this.game.winner==null && this.game.seat===this.seat;
    }
    play(a) {
      if(!this.canAct())return {ok:false,code:'not_your_turn'};
      const wire=M.encodeAction(a), action=M.decodeAction(wire);
      if(!action)return {ok:false,code:'bad_target'};
      const result=M.attempt(this.game,action);
      if(!result.ok)return result;
      const before=M.digest(this.game),after=M.digest(result.game);
      this.seq++;
      this.game=result.game;
      this.reliable(MOVE,{seq:this.seq,before,after,action});
      return result;
    }
    fail(reason,notify=true) {
      if(notify)this.transmit(this.frame(REJECT,{seq:this.seq}));
      this.clear();this.phase='fault';this.fault=reason;
      return 'fault';
    }
    leave() {
      if(this.host && this.guest && this.phase!=='left' && this.phase!=='fault')
        this.transmit(this.frame(LEAVE,{seq:this.seq}));
      this.clear();this.phase='left';
    }
    receive(hex,now) {
      this.now=now;
      const p=unpack(hex);
      if(!p||p.room!==this.room||p.seat===this.seat||['left','fault'].includes(this.phase))return '';
      if(!p.compatible){
        if(this.phase==='listen'||this.phase==='join'){this.versionWarning=true;return 'version';}
        return '';
      }
      if(p.type===JOIN && !this.seat && p.guest && !p.host && p.before===0 && p.seq===0){
        if(this.phase==='listen'){
          if(!!this.deck!==!!p.deck){
            this.transmit(this.frame(MODE,{guest:p.guest,before:this.deck?1:0}));
            return 'mismatch';
          }
          this.guest=p.guest;this.prepare(p.deck);this.phase='offer';
          this.reliable(OFFER);return 'offer';
        }
        if(this.phase==='offer' && p.guest===this.guest && now-this.lastTx>500)this.retry(now);
        return '';
      }
      if(p.type===MODE && this.seat && this.phase==='join' && p.host && p.guest===this.guest && !p.seq){
        this.clear();this.phase='mismatch';this.hostCustom=!!p.before;return 'mismatch';
      }
      if(p.type===OFFER && this.seat && this.phase==='join' && p.host && p.guest===this.guest && !p.seq){
        if(!!this.deck!==!!p.deck)return this.fail('desync',false);
        this.host=p.host;this.prepare(p.deck);
        this.phase='ready';this.reliable(READY,{before:this.initial});return 'ready';
      }
      if(!p.host||!p.guest||p.host!==this.host||p.guest!==this.guest||!this.game)return '';
      this.lastRx=now;this.received++;
      if(p.type===LEAVE){this.clear();this.phase='left';return 'left';}
      if(p.type===REJECT)return this.fail('desync',false);
      if(p.type===OFFER && this.phase==='ready' && now-this.lastTx>450){this.retry(now);return '';}
      if(p.type===READY && !this.seat && this.phase==='offer' && p.before!==this.initial)return this.fail('desync');
      if(p.type===READY && !this.seat && p.before===this.initial && !p.seq) {
        if(this.phase==='offer'){
          this.phase='live';this.clear();this.transmit(this.frame(START,{before:this.initial}));
          return 'start';
        }
        if(this.phase==='live' && this.seq<=1)this.transmit(this.frame(START,{before:this.initial}));
        return '';
      }
      if(p.type===START && this.seat && this.phase==='ready' && p.before===this.initial && !p.seq){
        this.phase='live';this.clear();return 'start';
      }
      if(p.type===ACK && this.phase==='live' && this.pending?.type===MOVE && p.seq===this.seq &&
         p.after===M.digest(this.game)){
        this.clear();return 'ack';
      }
      if(p.type!==MOVE || !['live','ready'].includes(this.phase))return '';
      // Re-ACK only the exact last accepted datagram, including after a win.
      if(hex===this.last){this.transmit(this.ack);return 'duplicate';}
      if(p.seq!==this.seq+1 || p.seat!==this.game.seat || this.game.winner!=null)return '';
      if(p.before!==M.digest(this.game))return this.fail('desync');
      const trial=M.attempt(this.game,p.action,p.after);
      if(!trial.ok)return this.fail('desync');
      // The peer's next legal move also proves the preceding MOVE/START arrived.
      if(this.phase==='ready')this.firstMove=this.game;
      this.clear(); this.phase='live';this.game=trial.game;this.seq=p.seq;
      this.last=hex;this.lastAction=p.action;
      this.ack=this.frame(ACK,{seq:p.seq,after:p.after});
      this.transmit(this.ack);
      return 'move';
    }
  }
  root.PulseLink={Pair,pack,unpack,retryFor};
})(globalThis);
