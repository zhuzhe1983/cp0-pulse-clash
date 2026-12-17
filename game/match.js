// Keep the web rules, data and scanner byte-identical. This layer knows only
// the handheld's scenarios, compact actions, and serializable match state.
(function (root) {
  'use strict';
  const C = root.PCGClash, D = root.PulseData;
  const pack = C.loadPack(D.clash_playtest, D.capabilities);
  const rules = {...pack.rules, ...D.clash_balance.rules};
  const cards = pack.cards, byRid = Object.create(null);
  const battery = 'bei_yong_dian_chi';
  for (const c of [...D.clash_roster_96.cards,...D.clash_services.cards,...D.clash_services.design_hosts,
                   {...cards[pack.tokenId],template_id:battery,name:'备用电池'},...D.clash_tactics.cards]) {
    cards[c.template_id] = c;
  }
  for (const [id, patch] of Object.entries(D.clash_balance.card_overrides)) {
    if (cards[id]) cards[id] = {...cards[id],...patch};
  }
  const roster = D.clash_roster_96.cards.map(c=>cards[c.template_id]);
  const tactics = D.clash_tactics.cards.map(c=>cards[c.template_id]);
  for (const c of roster) byRid[c.rid] = c;
  const pool = C.simCatalog(roster,Object.keys(byRid)).included;
  pool.push(...tactics.filter(c=>c.simulated_pool));
  const catalog = [...roster.filter(c=>c.kind==='main'),...tactics,...roster.filter(c=>c.kind==='attachment')];
  const idList = Object.keys(cards).sort();
  const editable = [...catalog,...idList.filter(id=>id!==pack.tokenId && id!==battery && !catalog.includes(cards[id])).map(id=>cards[id])];
  const lesson = [
    ['xiao_yin','pulse_bolt','dian_zhen','arc_wave','art_h024','cache_read','emergency_stop','hou_ke'],
    ['art_h039b','art_h028','repair_protocol','dian_zhen','factory_reset','xuan_niu','overclock','art_h012']
  ];
  const defaults = [
    ['art_h039a','xiao_yin','art_h038a','hou_ke','dian_zhen','art_h027a','xuan_niu','art_h003','art_h025','lian_jie'],
    ['art_h005','art_h007','qiao_jian','art_h032','art_h036','art_h036a','art_c004c','art_c004d','gan_rao','hu_zhao']
  ];
  function deckOK(ids) {
    return Array.isArray(ids) && ids.length>=8 && ids.length<=12 && new Set(ids).size===ids.length &&
      ids.every(id=>typeof id==='string' && editable.includes(cards[id])) &&
      ids.filter(id=>cards[id].kind==='main').length>=4;
  }
  // A zero-length list requests a shared random deal. Other lists contain
  // catalogue indices only. Never send tag UIDs, player names or NDEF text.
  function encodeDeck(deck) {
    if(deck==null)return [0];
    if(!deckOK(deck)||idList.length>254)throw Error('bad deck');
    return [deck.length,...deck.map(id=>1+idList.indexOf(id))];
  }
  function decodeDeck(bytes) {
    const [n,...data]=bytes;
    if(n>12||n>data.length||data.slice(n).some(x=>x))return undefined;
    if(!n)return null;
    const deck=data.slice(0,n).map(x=>idList[x-1]);
    return deckOK(deck)?deck:undefined;
  }
  function create(mode,seed,decks) {
    if (mode==='tactics') {
      const g = C.Game.empty(cards,rules,pack.capabilities);
      g.supply=[10,10]; g.max_supply=[10,10]; g.bases=[22,30];
      g.hands=[tactics.slice(4).map(c=>c.template_id),[]];
      g.decks=Array.from({length:2},()=>['xiao_yin','dian_zhen','art_h024']);
      g.spawn(0,'art_h024'); g.spawn(0,'dian_zhen');
      g.spawn(1,'art_h028'); g.spawn(1,'art_h039b'); g.spawn(1,'art_h015');
      return g;
    }
    const random = ['solo','link','duel'].includes(mode);
    const custom=mode==='custom'||mode==='constructed';
    if (custom && (!Array.isArray(decks) || decks.length!==2 || !decks.every(deckOK)))
      throw new Error('bad decks');
    const [a,b] = random ? C.buildSimDecks(pool,seed).decks : custom ? decks : lesson;
    const g = new C.Game(cards,a,b,rules,random ? battery : pack.tokenId,pack.capabilities);
    g.start_turn();
    return g;
  }
  function state(g) {
    // Logs use language-specific prose and must never affect radio sync.
    const {cards,rules,capabilities,log,...data} = g;
    return data;
  }
  function clone(g) {
    const other = C.Game.empty(cards,rules,pack.capabilities);
    return Object.assign(other, JSON.parse(JSON.stringify(state(g))),{log:g.log.slice(-36)});
  }
  function hash(value) {
    const s = JSON.stringify(value);
    let h = 2166136261;
    for (let i=0;i<s.length;i++) h=Math.imul(h^s.charCodeAt(i),16777619);
    return h>>>0;
  }
  const digest = g=>hash(state(g));
  const rulesHash = hash([D.clash_balance, idList.map(id=>cards[id]),D.capabilities,rules,'pulse-zero/2']);
  function targetSide(g,c) {
    if (c.kind==='attachment' || ['overclock','mend'].includes(c.effect)) return g.seat;
    if (c.effect==='play_damage' && !g.units(1-g.seat).length) return null;
    if (['play_damage','damage','seize','execute','freeze','bounce'].includes(c.effect)) return 1-g.seat;
    return null;
  }
  // Actions have a closed vocabulary on both keyboard and radio paths.
  // Validate ancillary fields too: no implicit base, no slot fallback.
  function apply(g,a) {
    const seat=g.seat;
    g.requireMain(seat);
    function need(ok) { if (!ok) throw new C.ClashError('没有合法目标','bad_target'); }
    const target = a.target ?? null, pos = a.pos ?? null, mode = a.mode ?? null;
    const id=a.card;
    switch(a.op) {
      case 'play': {
        need(Object.hasOwn(cards,id));
        const card=cards[id], side=targetSide(g,card);
        need(side==null ? target==null : g.units(side).some(u=>u.iid===target));
        need(card.effect==='mend' ? ['heal','temp'].includes(mode) : mode==null);
        need(pos==null || (card.kind!=='spell' && Number.isInteger(pos) && pos>=0));
        g.play(seat,id,target,mode,pos);
        break;
      }
      case 'attack': {
        need(g.units(seat).some(u=>u.iid===a.from));
        need(target==='base'||g.units(1-seat).some(u=>u.iid===target ||
          (u.attachment_meta||[]).some(m=>m.iid===target&&!m.severed)));
        g.attack(seat,a.from,target); break;
      }
      case 'support': g.support(seat); break;
      case 'knob': g.knob(seat,a.from,target); break;
      case 'link': g.upperLink(seat,a.from,target); break;
      case 'promote': need(Object.hasOwn(cards,id)); g.promote(seat,id); break;
      case 'end': C.finishTurn(g); break;
      default: need(false);
    }
    if (g.log.length>48) g.log.splice(0,g.log.length-48);
  }
  // Commit only on success, including the peer's expected state hash.
  function attempt(g,a,expected) {
    const trial=clone(g);
    try {
      apply(trial,a);
      if (expected!=null && digest(trial)!==expected) return {ok:false,code:'desync'};
      return {ok:true,game:trial};
    } catch (error) {
      if (!(error instanceof C.ClashError)) throw error;
      return {ok:false,code:error.code,message:error.message};
    }
  }
  function targets(g,action) {
    const side = action.op==='attack' ? 1-g.seat :
      action.op==='play' ? targetSide(g,cards[action.card]) : g.seat;
    if (side==null) return [];
    const all=g.units(side).map(u=>({seat:side,id:u.iid,host:u.iid,card:u.card_id}));
    if (action.op==='attack') {
      all.unshift({seat:side,id:'base',host:'base'});
      for (const u of g.units(side)) (u.attachment_meta||[]).forEach((m,i)=>{
        if (!m.severed && u.attachments[i]) all.push({seat:side,id:m.iid,host:u.iid,card:u.attachments[i]});
      });
    }
    return all.map(t=>{
      const result=attempt(g,{...action,target:t.id});
      return {...t,ok:result.ok,code:result.code};
    });
  }
  function promotions(g,id) {
    const available=[];
    for (const u of g.units(g.seat)) for (const current of [u.card_id,...u.attachments]) {
      if(cards[current].next_template_id===id && !available.includes(current)) available.push(current);
    }
    return available;
  }
  const ops = ['play','attack','support','knob','link','promote','end'];
  function encodeAction(a) {
    const number = id => id ? parseInt(id.slice(1),10) : 0;
    const target = !a.target?0:a.target==='base'?1:a.target.startsWith('u')?2:3;
    const from = number(a.from), to = target>1 ? number(a.target) : 0;
    if (from>255 || to>255 || idList.length>254 || (a.pos!=null && a.pos>=255)) throw new Error('Action out of range');
    return [ops.indexOf(a.op)+1,idList.indexOf(a.card)+1,from,target,to,(a.pos??-1)+1,
      a.mode==='heal'?1:a.mode==='temp'?2:0];
  }
  function decodeAction(b) {
    if(b.length!==7 || !ops[b[0]-1] || b[1]>idList.length || b[3]>3 || b[6]>2) return null;
    const a={op:ops[b[0]-1]};
    if(b[1]) a.card=idList[b[1]-1];
    if(b[2]) a.from='u'+b[2];
    if(b[3]) a.target=b[3]===1?'base':(b[3]===2?'u':'a')+b[4];
    if(b[5]) a.pos=b[5]-1;
    if(b[6]) a.mode=b[6]===1?'heal':'temp';
    if (['play','promote'].includes(a.op)!==!!a.card ||
        ['attack','knob','link'].includes(a.op)!==!!a.from ||
        (a.from && !a.target) || (!a.from && a.op!=='play' && a.target) ||
        (a.op!=='play'&&(a.pos!=null || a.mode)) ||
        (b[3]<2)!==!b[4] || (b[3]===3 && a.op!=='attack')) return null;
    return a;
  }
  function readTag(hex) {
    if(hex==='blank')return {kind:'blank'};
    if(hex==='error')return {kind:'failure'};
    return root.PCGClashNfc.classifyBridge({tag:{ndef_hex:hex}},rid=>Object.hasOwn(byRid,rid)?byRid[rid]:null);
  }
  function plan(g) {
    const failed=new Set();
    for(let i=0;i<16;i++) {
      const a=C.planAi(C.aiView(g,g.seat),failed);
      if(!a)break;
      const cmd={op:a.type};
      if(a.type==='play')cmd.card=a.card;
      if(a.target)cmd.target=a.target;
      if(a.mode)cmd.mode=a.mode;
      if(a.iid)cmd.from=a.iid;
      if(a.type==='knob') {
        const hosts=g.units(g.seat).filter(unit=>unit.card_id===a.card);
        if(hosts.length!==1){failed.add(a.key);continue;}
        cmd.from=hosts[0].iid;
      }
      if(attempt(g,cmd).ok)return cmd;
      failed.add(a.key);
    }
    return {op:'end'};
  }
  root.PulseMatch={plan,C,cards,roster,tactics,catalog,pool,defaults,lesson,rules,byRid,deckOK,encodeDeck,decodeDeck,editable,create,state,clone,hash,
    digest,rulesHash,attempt,targetSide,targets,promotions,encodeAction,decodeAction,readTag};
})(globalThis);
