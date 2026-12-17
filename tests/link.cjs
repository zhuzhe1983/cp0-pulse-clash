const assert=require('node:assert/strict');
const {M,L}=require('./load.cjs');
const {C}=M;
const results={matches:0,custom:0,moves:0,duplicates:0,dropped:0,corrupted:0,retried:0,bytes:0,wins:[0,0],draws:0};
function match(seed, noisy){
  let x=seed+41,now=0;
  const rand=()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296);
  const queue=[],room=1000+seed%9000;
  function send(dest){return hex=>{
    assert.equal(hex.length,76);results.bytes+=38;assert.ok(L.unpack(hex));
    if(noisy && rand()<.19){results.dropped++;return;}
    if(noisy && rand()<.055){hex=hex.slice(0,-1)+(hex.endsWith('f')?'0':'f');results.corrupted++;}
    queue.push({dest,hex,due:now+110+rand()*90});
    if(noisy && rand()<.3)queue.push({dest,hex,due:now+500+rand()*3400});
  };}
  const decks=seed%3===0?M.defaults.map((d,p)=>d.slice(0,8+((seed+p)%3))):[null,null];
  if(decks[0])results.custom++;
  const peers=[new L.Pair(0,room,7125+seed,send(1),0,decks[0]),new L.Pair(1,room,554121+seed,send(0),0,decks[1])];
  let count=0;
  for(;now<1200000;now+=50) {
    for(const p of peers){p.tick(now);if(p.stalled)p.retry(now);}
    for(let j=queue.length-1;j>=0;j--)if(queue[j].due<=now){
      const [m]=queue.splice(j,1);
      const r=peers[m.dest].receive(m.hex,now);
      if(r==='duplicate')results.duplicates++;
    }
    const [a,b]=peers;
    for(const p of peers)assert.notEqual(p.phase,'fault','divergence at '+seed+' '+count);
    if(a.game && b.game && a.seq===b.seq) {
      assert.equal(M.digest(a.game),M.digest(b.game));
      if(a.game.winner!=null&&!a.pending&&!b.pending){
        assert.deepEqual(M.state(a.game),M.state(b.game)); results.matches++;results.retried+=a.retryCount+b.retryCount;
        if(a.game.winner==='draw')results.draws++;else results.wins[a.game.winner]++;
        return;
      }
    }
    // Deliberately allow the next player to act before the previous ACK arrives.
    if(now%350===0)for(const p of peers)if(p.canAct()){
      const step=M.plan(p.game);
      const r=p.play(step);
      assert.equal(r.ok,true,JSON.stringify([r.code,step]));
      assert.equal(p.canAct(),false);
      results.moves++;assert.ok(++count<500);
    }
  }
  throw Error('timeout '+seed+' '+peers.map(p=>[p.phase,p.seq,p.pending?.type,p.game?.seat]));
}
for (const bad of ['','aa','00'.repeat(38),'zz'.repeat(38),null,123,'f'.repeat(5000)])assert.equal(L.unpack(bad),null);
const h=new L.Pair(0,1234,123,()=>{}), packets=[];
const j=new L.Pair(1,9999,222,s=>packets.push(s));
assert.equal(h.receive(packets[0],1),'');assert.equal(h.game,null);
for(let i=0;i<11;i++) j.tick(i*4500);
assert.ok(j.stalled);assert.ok(j.retry(50000));assert.equal(j.stalled,false);
const n=+(process.argv[2]||20);
for(let i=1;i<=n;i++)match(i,i!==1);
console.log('Two-endpoint simulation:',JSON.stringify(results));
