// Discrete-event, half-duplex model for the two device profiles. Includes
// re-arming the RX path, serialized NFC reads, random loss and ACK races.
const assert=require('node:assert/strict');
const {M,L}=require('./load.cjs');

function trial(seed,loRa,stats) {
  let x=seed+123,now=0,seq=0,checked=-1;
  const rand=()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296);
  // 2.4 kbit/s FSK with preamble, length, sync and CRC, or SF7/125 kHz.
  const rf=loRa?88:150,tx=loRa?94:370,guard=loRa?120:300,reply=loRa?90:320;
  const ends=[0,1].map(()=>({ready:0,hearing:0,queue:[],frame:null,act:0,scan:0,fifo:null,sent:0}));
  const inFlight=[];
  function send(i){
    return hex=>{
      const q=ends[i].queue;
      if(q.length<6&&!q.includes(hex))q.push(hex);
    };
  }
  const room=seed%9000+1000;
  const wait=L.retryFor(loRa?5:1);
  const pair=[new L.Pair(0,room,249824+seed,send(0),0,null,wait),new L.Pair(1,room,30255+seed,send(1),0,null,wait)];
  for(;now<1400000;now+=10){
    for(const p of pair){
      p.tick(now);
      if(p.stalled){stats.stalls++;p.retry(now);}
    }
    for(let j=inFlight.length-1;j>=0;j--){
      const frame=inFlight[j];
      if(frame.end>now)continue;
      inFlight.splice(j,1);
      const other=ends[frame.dest];
      if(frame.start<other.hearing||other.fifo){stats.collisions++;continue;}
      if(rand()<.1){stats.lost++;continue;}
      other.fifo=frame;
    }
    for(const [i,p] of pair.entries()){
      const e=ends[i];
      if(e.hearing>now||e.scan>now)continue;
      if(e.fifo){
        const incoming=e.fifo;e.fifo=null;
        e.ready=now+reply;
        const r=p.receive(incoming.hex,now);
        assert.notEqual(r,'fault','Out of sync');
        if(r==='duplicate')stats.duplicates++;
      }
      if(e.queue.length && now>=e.ready){
        const hex=e.queue.shift();
        inFlight.push({start:now,end:now+rf,dest:1-i,hex});
        e.hearing=now+tx;e.ready=e.hearing+guard;e.sent++;stats.frames++;
      }else if(!loRa&&rand()<.04)e.scan=now+20+Math.round(rand()*100);
    }
    const [a,b]=pair;
    if(a.game&&b.game&&a.seq===b.seq){
      if(checked!==a.seq){assert.equal(M.digest(a.game),M.digest(b.game));checked=a.seq;}
      if(a.game.winner!=null&&!a.pending&&!b.pending){
        stats.matches++;
        stats.moves+=seq;
        stats.maxPackets=Math.max(...ends.map(e=>e.sent),stats.maxPackets);
        stats.maxDuration=Math.max(stats.maxDuration,now);
        return;
      }
    }
    // Repeatedly act as soon as ACKs allow, including before a peer can
    // re-arm RX after sending its last datagram.
    for(const [i,p] of pair.entries())if(p.canAct()&&now>=ends[i].act){
      assert.ok(p.play(M.plan(p.game)).ok);
      ends[i].act=now+20+Math.floor(rand()*100);
      assert.ok(++seq<500);
    }
  }
  throw Error('Timeout '+JSON.stringify([seed,loRa,pair.map(p=>[p.phase,p.seq,p.pending?.type]),ends]));
}
const n=+(process.argv[2]||8);
for(const loRa of [false,true]){
  const stats={profile:loRa?'SX1262':'CC1101 + NFC',matches:0,moves:0,frames:0,collisions:0,lost:0,duplicates:0,stalls:0,maxPackets:0,maxDuration:0};
  for(let i=1;i<=n;i++)trial(i,loRa,stats);
  console.log(JSON.stringify(stats));
}
