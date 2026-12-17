// Check the port against direct calls to the web game, card by card.
const assert=require('node:assert/strict');
const {M,L}=require('./load.cjs');
const {C,cards}=M;
function board(){
  const g=C.Game.empty(cards,M.rules,PulseData.capabilities);
  g.supply=[10,10];g.max_supply=[10,10];g.bases=[20,30];
  g.decks=[['xiao_yin','art_h024'],['xiao_yin','art_h024']];
  g.graves[0]=['hou_ke'];
  return g;
}
function compare(g,a,expected){
  const before=M.digest(g);
  assert.deepEqual(M.decodeAction(M.encodeAction(a)),a);
  const result=M.attempt(g,a);
  assert.equal(result.ok,true,JSON.stringify({a,code:result.code}));
  assert.equal(M.digest(g),before,'modified source state');
  const reference=M.clone(g);
  expected(reference);
  assert.deepEqual(M.state(result.game),M.state(reference));
  const mismatch=M.attempt(g,a,M.digest(reference)^123);
  assert.equal(mismatch.ok,false);
  assert.equal(M.digest(g),before);
  return result.game;
}
let upgrades=0;
const effects=new Set();
for(const c of Object.values(cards)){
  const g=board();
  const id=c.template_id;
  g.hands[0]=[id];
  if(c.effect)effects.add(c.effect);
  const foe=g.spawn(1,'art_h015');
  const host=c.kind==='attachment'?M.roster.find(k=>k.kind==='main'&&
    !g.attachmentRejection({card_id:k.template_id,attachments:[]},c)).template_id:'xiao_yin';
  const ally=g.spawn(0,host);
  const a={op:'play',card:id};
  const side=M.targetSide(g,c);
  if(side!=null)a.target=side?foe.iid:ally.iid;
  if(c.effect==='mend')a.mode='heal';
  if(c.kind!=='spell')a.pos=0;
  const after=compare(g,a,r=>r.play(0,id,a.target??null,a.mode??null,a.pos??null));
  if(c.next_template_id){
    after.hands[0]=[c.next_template_id];after.supply[0]=10;
    compare(after,{op:'promote',card:id},r=>r.promote(0,id));upgrades++;
  }
}
assert.equal(upgrades,9);
assert.deepEqual([...effects].sort(),[...C.IMPLEMENTED_EFFECTS].sort());
{
  const g=board();
  const u=g.spawn(0,'art_h003'),foe=g.spawn(1,'dian_zhen');
  const attack={op:'attack',from:u.iid,target:'base'};
  assert.equal(M.attempt(g,attack).code,'guard_blocks');
  compare(g,{...attack,target:foe.iid},r=>r.attack(0,u.iid,foe.iid));
  const knob=g.spawn(0,'xuan_niu');
  compare(g,{op:'knob',from:knob.iid,target:u.iid},r=>r.knob(0,knob.iid,u.iid));
  const upper=g.spawn(0,'art_h050');
  compare(g,{op:'link',from:upper.iid,target:u.iid},r=>r.upperLink(0,upper.iid,u.iid));
  g.spawn(0,'xiao_yin');
  compare(g,{op:'support'},r=>r.support(0));
  compare(g,{op:'end'},r=>C.finishTurn(r));
  const mounted=M.clone(g);
  mounted.seat=1;mounted.hands[1]=['art_c004c'];
  mounted.play(1,'art_c004c',foe.iid);
  mounted.seat=0;
  const target=mounted.units(1)[0].attachment_meta[0].iid;
  compare(mounted,{op:'attack',from:u.iid,target},r=>r.attack(0,u.iid,target));
}
for(const seed of [1,2,42,39214567,4294967295]){
  const g=M.create('solo',seed);
  const built=C.buildSimDecks(M.pool,seed);
  for(const side of [0,1]){
    const deck=[...g.hands[side].slice(0,side?4:3),...g.decks[side]];
    assert.deepEqual(deck,built.decks[side]);
    assert.deepEqual(['main','spell','attachment'].map(k=>deck.filter(id=>cards[id].kind===k).length),[16,10,4]);
  }
}
for(const d of [...M.defaults,...M.lesson])assert.deepEqual(M.decodeDeck(M.encodeDeck(d)),d);
for(const d of [[],M.defaults[0].slice(0,6),[...M.defaults[0],M.defaults[0][0]],
  [...M.defaults[0],'bei_yong_dian_chi'],[...M.defaults[0],'missing'],M.tactics.map(c=>c.template_id)])
  assert.throws(()=>M.encodeDeck(d));
for(const data of [[1,1],[0,3],[20],Array(12).fill(9),[8,1,2,3,4,5,6,7,255]])assert.equal(M.decodeDeck(data),undefined);
function pair(a,b){
  const q=[[],[]];
  const host=new L.Pair(0,1999,91,x=>q[1].push(x),0,a);
  const guest=new L.Pair(1,1999,92,x=>q[0].push(x),0,b);
  const pass=(dest,t)=>[host,guest][dest].receive(q[dest].shift(),t);
  return {host,guest,q,pass};
}
{
  const {host,guest,pass}=pair(null,M.defaults[1]);
  assert.equal(pass(0,1),'mismatch');
  assert.equal(pass(1,2),'mismatch');
  assert.equal(host.phase,'listen');assert.equal(guest.phase,'mismatch');assert.equal(guest.hostCustom,false);
}
{
  const {host,guest,pass,q}=pair(M.defaults[0],M.defaults[1]);
  assert.equal(pass(0,10),'offer');assert.equal(pass(1,20),'ready');assert.equal(pass(0,30),'start');
  q[1].shift(); // loss of START; the first state-checked move also finishes sync
  assert.ok(host.play({op:'play',card:'xiao_yin'}).ok);
  assert.equal(pass(1,100),'move');assert.equal(pass(0,110),'ack');
  assert.equal(M.digest(host.game),M.digest(guest.game));
  const snapshot=M.digest(guest.game);
  assert.ok(host.play({op:'end'}).ok);
  const next=L.unpack(q[1].shift());
  assert.equal(guest.receive(L.pack({...next,seq:77}),120),'');
  assert.equal(guest.receive(L.pack({...next,after:0}),130),'fault');
  assert.equal(M.digest(guest.game),snapshot);
  assert.equal(pass(0,140),'fault');
}
console.log('117 card plays, 18 effects, 9 upgrades, active skills, attacks, deals and pairing safeguards passed.');
