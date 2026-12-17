(function (root) {
  'use strict';
  const M=root.PulseMatch, {C,cards}=M;
  const s={now:0};
  const T=(zh,en)=>s.lang==='zh'?zh:en;
  const cardName=id=>{const c=cards[id]; return c?T(c.name,PulseData.en[c.name]||c.official_product_name_en||c.name):T('核心','Core');};
  const kind=c=>c.kind==='main'?T('主控','Unit'):c.kind==='attachment'?T('配件','Gear'):T('技能','Skill');
  const next=(i,d,n)=>n?(i+d+n)%n:0;
  const clone=v=>JSON.parse(JSON.stringify(v));
  const bands=['','CC1101   433.920','CC1101   868.000','CC1101   915.000','CC1101   315.000','LoRa       869.525','LoRa       915.000'];
  const fresh=()=>{s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng||1;};
  const list=()=>(s.screen==='builder'?M.editable:M.catalog).filter(c=>c.kind===['main','spell','attachment'][s.category]);
  const currentBook=()=>s.deckView?s.decks[s.edit].map(id=>cards[id]):list();
  const soloModes=['solo','lesson','tactics','constructed'];
  const offline=()=>soloModes.includes(s.mode);
  const hotseat=()=>['local','duel','custom'].includes(s.mode);
  const me=()=>hotseat()?s.g.seat:s.peer?s.peer.seat:0;
  const ready=()=>s.g&&s.g.winner==null&&s.g.seat===me()&&(!s.peer||(s.peer.canAct()&&s.radio==='ok'));
  const title=mode=>({
    solo:T('随机人机','Solo match'),lesson:T('教学对局','First match'),tactics:T('技能演练','Skill lab'),
    local:T('固定牌组','Fixed decks'),duel:T('随机双人','Random duel'),custom:T('自组牌局','Deck duel'),
    constructed:T('自组人机','Custom solo'),link:T('无线对战','Wireless'),catalog:T('卡牌图鉴','Card index'),builder:T('组牌练习','Deck lab')
  })[mode]||'PULSE';
  function message(text,good=false,ms=1900){s.toast={text,good,end:s.now+ms};}
  function error(result) {
    const reasons={
      not_in_hand:T('手里没有这张牌','That card is not in your hand'),
      bad_target:T('当前没有合适的目标','No valid target'),
      not_your_turn:T('请等到你的回合','Wait for your turn'),
      desync:T('同步失败，请重新配对','Sync failed. Pair again.'),
      wrong_host:T('没有兼容的主控','No compatible unit'),
      rejected:T('暂时不能这样操作','Action unavailable')
    };
    const text=result.message||C.reasonText(result.code);
    message(reasons[result.code]||T(text,PulseData.en[text]||PulseData.en[C.reasonText(result.code)]||'Action unavailable'));
  }
  function persist(){
    const ok=H.save(JSON.stringify({v:1,lang:s.lang,decks:s.decks,resume:s.resume,
      bindSalt:s.bindSalt,bindings:s.bindings}));
    if(!ok)message(T('未能保存进度','Could not save progress'));
    return ok;
  }
  function init(lang,seed,saved,backend){
    let options={};
    try{const data=JSON.parse(saved);if(data&&data.v===1)options=data;}catch(_){}
    const decks=options.decks;
    const valid=Array.isArray(decks)&&decks.length===2&&decks.every(d=>Array.isArray(d)&&d.length<=12&&
      new Set(d).size===d.length&&d.every(id=>typeof id==='string'&&M.editable.includes(cards[id])));
    const old=options.resume;
    const bindings=Object.create(null);
    if(options.bindSalt&&options.bindings&&typeof options.bindings==='object'){
      for(const c of M.catalog){
        const fp=options.bindings[c.template_id];
        if(typeof fp==='string'&&/^[0-9a-f]{16}$/.test(fp)&&!Object.values(bindings).includes(fp))bindings[c.template_id]=fp;
      }
    }
    Object.assign(s,{
      lang:['zh','en'].includes(options.lang)?options.lang:/^en/i.test(lang)?'en':'zh',
      bindSalt:(options.bindSalt>>>0)||M.hash(['Tag',seed])||1,bindings,bindId:null,keepReader:false,
      rng:(Number(seed)>>>0)||1,backend,screen:'home',home:0,now:0,menu:0,mode:'',g:null,
      seed:0,peer:null,role:0,room:'',band:1,bandIndex:0,radio:'off',nfc:'off',seen:new Map(),
      decks:valid?decks:clone(M.defaults),deckView:false,category:0,index:0,edit:0,editFor:'local',wireDeck:0,matchDecks:null,
      resume:old&&old.rules===M.rulesHash&&soloModes.includes(old.mode)&&Array.isArray(old.actions)&&old.actions.length<600?old:null,
      history:[],aiDue:0,aiCount:0,toast:null,focus:[0,0,0],lane:2,dialog:null,effect:null,
      aim:null,logs:[],last:'',player:'',page:0,scanScreen:'',info:null
    });
  }
  function setScreen(name){s.screen=name;s.menu=0;s.toast=null;s.dialog=null;s.page=0;}
  function dialog(title,choices,initial=0,subtitle=''){
    s.toast=null;s.dialog={title,choices,index:initial,subtitle};
  }
  function confirm(label,action,subtitle='',ok=T('确定','Confirm'),select=0){
    dialog(label,[[ok,action],[T('取消','Cancel'),()=>{}]],select,subtitle);
  }
  function closeLink(){
    if(s.peer&&s.radio==='ok')s.peer.leave();
    s.peer=null;s.radio='off';s.nfc='off';s.seen.clear();H.cap(0,false);
  }
  function home(){
    closeLink();s.g=null;s.aim=null;s.effect=null;s.history=[];s.mode='';s.aiDue=0;
    setScreen('home');
  }
  function focusStart(){
    s.focus=[0,0,0];s.lane=s.g.hands[me()].length?2:s.g.units(me()).length?1:0;
    s.aim=null;
  }
  function start(mode,seed,restored=null,decks=s.decks){
    s.mode=mode;s.seed=(seed>>>0)||1;
    s.matchDecks=mode==='constructed'?clone(decks):undefined;
    s.g=s.peer?s.peer.game:restored||M.create(mode,s.seed,decks);
    s.history=restored?s.resume.actions.slice():[];
    s.logs=[];s.logCount=0;s.last=null;s.effect=null;s.aiCount=0;s.aiDue=0;
    setScreen('board');focusStart();
    if(offline()){
      s.resume={mode,seed:s.seed,rules:M.rulesHash,actions:s.history,decks:s.matchDecks};
      persist();
      if(s.g.seat===1)s.aiDue=s.now+800;
    }
  }
  function newMatch(mode,seed=fresh()){
    const action=()=>start(mode,seed);
    if(soloModes.includes(mode)&&s.resume)
      confirm(T('开始新对局？','Start over?'),action,T('将替换上次的单人进度','Replaces your solo save'),T('新对局','New game'),1);
    else action();
  }
  function resume(){
    const saved=s.resume;
    if(!saved)return;
    try{
      let g=M.create(saved.mode,saved.seed,saved.decks);
      const logs=[];
      for(const a of saved.actions){
        const step=M.attempt(g,a);
        if(!step.ok)throw Error('invalid replay');
        logs.push(logEntry(g,a));
        g=step.game;
      }
      if(g.winner!=null)throw Error('finished');
      start(saved.mode,saved.seed,g,saved.decks);
      s.logCount=logs.length;s.logs=logs.slice(-60).reverse();
    }catch(_){
      s.resume=null;persist();message(T('旧进度不可用，请开新局','Save invalid. Start a new game.'));
    }
  }
  function rows(){
    const seat=me();
    return [[null,...s.g.units(1-seat)],s.g.units(seat),s.g.hands[seat]];
  }
  function selected(){
    if(s.aim){
      const t=s.aim.options[s.aim.index];
      return {id:t.card||null,unit:t.id===t.host&&t.host!=='base'?s.g.find(t.host)[2]:null,target:t};
    }
    const item=rows()[s.lane][s.focus[s.lane]];
    return s.lane===2?{id:item,unit:null}:{id:item?.card_id||null,unit:item||null};
  }
  function boardFocus(){
    const r=rows();
    s.focus=s.focus.map((n,i)=>Math.max(0,Math.min(n,r[i].length-1)));
    if(!r[s.lane].length)s.lane=r[2].length?2:r[1].length?1:0;
  }
  function logEntry(g,a){
    // Keep card ids, not translated strings or old game objects.
    const identify=ref=>{
      if(!ref||ref==='base')return null;
      if(ref[0]==='a'){
        const gear=g.findAttachment(ref);
        return gear[1].attachments[gear[2]];
      }
      return g.find(ref)[2].card_id;
    };
    return {seat:g.seat,op:a.op,card:a.card,from:identify(a.from),target:identify(a.target)};
  }
  function describe(a){
    const side=hotseat()?'P'+(a.seat+1):a.seat===me()?T('我方','You'):T('对手','Rival');
    const who=side+'  ';
    if(a.op==='end')return who+T('结束回合','passed');
    if(a.op==='attack')return who+cardName(a.from)+' → '+cardName(a.target);
    if(a.op==='play')return who+cardName(a.card)+(a.target?' → '+cardName(a.target):'');
    if(a.op==='support')return who+T('召回厚壳工控','revived Tough');
    if(a.op==='promote')return who+T('升星 ','upgrade ')+cardName(cards[a.card].next_template_id);
    if(a.op==='knob')return who+T('强化 ','boost ')+cardName(a.target);
    return who+T('连接 ','link ')+cardName(a.target);
  }
  function changed(before,after,a,remote=false){
    const msg=logEntry(before,a);
    s.logCount++;
    s.g=after;s.aim=null;s.dialog=null;s.toast=null;
    s.logs.unshift(msg);s.logs.length=Math.min(60,s.logs.length);
    s.last=msg;
    const hits=[];
    if(a.op!=='end')for(const seat of [0,1]){
      const row=before.units(seat),survivors=after.units(seat);
      const core=after.bases[seat]-before.bases[seat];
      if(core)hits.push({seat,x:21,delta:core});
      for(let i=0;i<row.length;i++){
        const u=row[i],live=survivors.find(k=>k.iid===u.iid);
        const gone=!live&&after.graves[seat].length>before.graves[seat].length&&
          !['promote','bounce','seize'].includes(a.op==='play'?cards[a.card].effect:a.op);
        if(!live&&!gone)continue;
        const delta=(live?live.durability:0)-u.durability;
        if(!delta)continue;
        // Use the original slots for a whole volley even after some units fall.
        const n=row.length,slot=i;
        const dx=Math.min(37,Math.floor(178/n));
        hits.push({seat,x:43+Math.floor((178-dx*n)/2+(slot+.5)*dx),delta});
      }
    }
    s.effect={at:s.now,action:a,seat:before.seat,hits,damage:before.bases.map((v,i)=>v-after.bases[i])};
    if(offline()){
      s.history.push(a);
      if(after.winner!=null)s.resume=null;
      persist();
    }
    if(after.winner!=null){
      s.aiDue=0;setScreen('result');return;
    }
    if(a.op==='end'){
      s.aiCount=0;focusStart();
      if(hotseat()){setScreen('handoff');s.effect=null;}
      if(after.seat===me())s.last=null;
    }else if(!remote&&a.op==='play'&&cards[a.card].kind==='main'){
      s.lane=after.hands[me()].length?2:1;
      s.focus[1]=Math.max(0,after.units(me()).length-1);
    }
    boardFocus();
    if(offline() && s.g.seat===1)s.aiDue=s.now+800;
  }
  function commit(a,ai=false){
    if(!ai&&!ready())return error({code:'not_your_turn'});
    const g=s.g,r=s.peer?s.peer.play(a):M.attempt(g,a);
    if(!r.ok)return error(r);
    changed(g,r.game,a,ai);
  }
  function aim(a,position=false){
    const choices=M.targets(s.g,a),options=choices.filter(t=>t.ok);
    if(!options.length){
      if(a.op==='play'&&cards[a.card].cost>s.g.supply[me()])return error({code:'not_enough_supply'});
      return error({code:choices[0]?.code||(cards[a.card]?.kind==='attachment'?'wrong_host':'bad_target')});
    }
    s.toast=null;s.aim={a,options,index:0,position};
  }
  function play(id,pos=null){
    if(!ready())return error({code:'not_your_turn'});
    const g=s.g,c=cards[id],a={op:'play',card:id};
    if(pos!=null)a.pos=pos;
    const act=()=>{
      if(c.effect==='mend')dialog(cardName(id),[
        [T('修复耐久','Repair'),()=>aim({...a,mode:'heal'})],[T('本回合攻击 +1','Attack +1'),()=>aim({...a,mode:'temp'})]]);
      else if(M.targetSide(g,c)!=null)aim(a);
      else commit(a);
    };
    const upgrade=M.promotions(g,id);
    if(upgrade.length&&pos==null){
      dialog(cardName(id),[...upgrade.map(old=>[T('升星 ','Upgrade ')+cardName(old)+'  '+g.promoteCost(old,id)+T('电','P'),
        ()=>commit({op:'promote',card:old})]),[T('直接打出','Play normally'),act]]);
    }else act();
  }
  function unitAction(u){
    const c=cards[u.card_id];
    const attack=()=>aim({op:'attack',from:u.iid});
    let options=[];
    if(c.effect==='support')options.push([T('支援厚壳','Revive Tough')+'  '+c.amount+T('电','P'),()=>commit({op:'support'})]);
    if(c.effect==='knob')options.push([T('旋钮强化','Boost ally')+'  '+c.amount+T('电','P'),()=>aim({op:'knob',from:u.iid})]);
    if(c.upper_host)options.push([T('连接主控  1电','Link unit  1P'),()=>aim({op:'link',from:u.iid})]);
    if(options.length)dialog(cardName(u.card_id),[[T('攻击','Attack'),attack],...options],u.sick||u.attacked||u.frozen?1:0);
    else attack();
  }
  function endTurn(){
    if(!ready())return error({code:'not_your_turn'});
    const n=s.g.units(me()).filter(u=>!u.attacked&&!u.frozen&&!u.sick).length;
    const tip=n?T('还有 '+n+' 台主控可以攻击',n+' ready to attack'):T('剩余供电不会保留','Unused power expires');
    confirm(T('结束回合？','End turn?'),()=>commit({op:'end'}),tip,T('结束回合','End turn'));
  }
  function detailPages(){return 2+(s.info?.unit?.attachments?.length||0);}
  function details(id,unit){
    if(!id)return;
    s.info={id,unit,back:s.screen};
    setScreen('info');
  }
  function help(){
    s.helpBack=s.screen;setScreen('help');
  }
  function showBook(edit=false,usage='local'){
    s.editFor=usage;s.category=0;s.index=0;
    s.edit=usage==='wire'&&s.wireDeck?s.wireDeck-1:0;
    s.deckView=false;setScreen(edit?'builder':'catalog');
  }
  function leaveBook(){
    if(s.nfc!=='off')closeLink();
    setScreen(s.editFor==='wire'?'wire':s.editFor==='ai'?'practice':'local');
  }
  function toggleCard(id){
    const d=s.decks[s.edit],i=d.indexOf(id);
    if(i>=0){d.splice(i,1);message(T('移出牌组 ','Removed ')+cardName(id),true,900);}
    else if(d.length>=12){message(T('每副最多 12 张','Maximum 12 cards'));return;}
    else {d.push(id);message(T('加入牌组 ','Added ')+cardName(id),true,900);}
    if(s.deckView&&!d.length)s.deckView=false;
    s.index=Math.min(s.index,Math.max(0,currentBook().length-1));persist();
  }
  function homeItems(){
    return [
      [T('人机对战','Solo match'),()=>newMatch('solo')],
      [T('无线对战','Wireless'),()=>{s.role=0;s.band=1;s.room='';setScreen('wire');}],
      [T('训练模式','Training'),()=>setScreen('practice')],
      [T('同屏双人','Pass & play'),()=>setScreen('local')],
      [T('卡牌图鉴','Card index'),()=>showBook()],
      [T('玩法指南','Field guide'),help]
    ];
  }
  function menuItems(){
    if(s.screen==='practice')return [
      [T('新手教学','Guided match'),()=>newMatch('lesson'),T('从小印和脉冲干扰开始','Learn with fixed decks')],
      [T('技能演练','Skill lab'),()=>newMatch('tactics'),T('满供电，试用八张技能','Eight skills at full power')],
      [T('自组人机','Custom solo'),()=>showBook(true,'ai'),T('你用 P1，电脑用 P2','P1 vs CPU with P2')]];
    if(s.screen==='local')return [
      [T('随机牌组','Random decks'),()=>start('duel',fresh()),T('每人 30 张，轮流操作','30 cards per player')],
      [T('固定牌组','Fixed decks'),()=>start('local',1),T('每人 8 张，适合练习','8 cards per player')],
      [T('自选组牌','Build decks'),()=>showBook(true),T('每人 8 至 12 张，可刷卡','8–12 cards · NFC')]];
    if(s.screen==='pause'){
      const items=[[T('继续对战','Resume'),()=>setScreen('board')],
        [T('对战记录','Battle log'),()=>{s.logPos=0;setScreen('log');}],
        [T('玩法指南','Field guide'),help]];
      if(!s.peer)items.push([T('重玩本局','Replay deal'),()=>confirm(T('重玩本局？','Restart deal?'),()=>start(s.mode,s.seed,null,s.matchDecks),'',T('重玩','Restart'),1)]);
      items.push([s.peer?T('离开对局','Disconnect'):offline()?T('保存并返回','Save & leave'):T('回到大厅','Leave table'),
        ()=>offline()?home():confirm(T('离开对局？','Leave match?'),home,'',T('离开','Leave'),1)]);
      return items;
    }
    if(s.screen==='result'){
      if(s.peer)return [[T('回到大厅','Main menu'),finishLink]];
      return [[T('再来一局','Play again'),()=>start(s.mode,fresh(),null,s.matchDecks)],[T('回到大厅','Main menu'),home]];
    }
    return homeItems();
  }
  function finishLink(){
    if(!s.peer?.pending)return home();
    confirm(T('最后一步尚未确认','Last move unconfirmed'),home,T('离开后，对方可能收不到结果','Rival may miss the result'),T('仍然离开','Leave anyway'),1);
  }
  function beginRadio(){
    s.nfc='off';s.radio='starting';s.radioError='';
    setScreen('pair');s.pairAt=s.now;
    H.cap(s.band,false);
  }
  function consent(){
    confirm(T('开启无线对战？','Enable radio?'),beginRadio,
      bands[s.band]+' MHz',T('天线已接，启用','Antenna ready'),1);
  }
  function leavePair(){
    closeLink();s.room='';setScreen('wire');
  }
  function toggleNfc(){
    if(s.band>=5&&(s.peer||(!s.g&&s.editFor==='wire'&&['builder','info'].includes(s.screen))))return message(T('LoRa 扩展板没有 NFC','No NFC on LoRa Cap'));
    if(!['board','home','catalog','builder','info','scan','bind'].includes(s.screen))return;
    if(s.nfc==='ok'||s.nfc==='starting'){
      s.nfc='off';H.cap(s.peer?s.band:0,false);
      if(s.screen==='info'&&s.info.back==='scan')s.info.back='home';
      if(s.screen==='bind'){s.bindId=null;setScreen('catalog');}
      else if(s.screen==='scan')setScreen(s.scanScreen||'home');
      else message(T('刷卡已关闭','NFC off'),true,1000);
      return;
    }
    if(s.screen==='home'){
      s.scanScreen='home';setScreen('scan');
    }
    s.nfc='starting';s.nfcError='';s.seen.clear();
    H.cap(s.peer?s.band:0,true);
    if(!['scan','bind'].includes(s.screen))message(T('正在启动读卡器…','Starting NFC…'),true);
  }
  // A blank Type 2 game tag can be associated locally without changing it.
  // The fingerprint only indexes a card. It carries no authority in a match.
  function fingerprint(uid){
    let norm;
    try{norm=PCGReaders.normalizeUID(uid);}catch(_){return '';}
    const part=x=>M.hash(x).toString(16).padStart(8,'0');
    return part([s.bindSalt,norm])+part([norm.split('').reverse().join(''),s.bindSalt]);
  }
  function finishBind(){
    if(!s.keepReader)closeLink();
    s.bindId=null;setScreen('catalog');
  }
  function updateBinding(id,fp,old){
    const previous=s.bindings;
    s.bindings=Object.assign(Object.create(null),previous);
    if(old)delete s.bindings[old];
    if(fp)s.bindings[id]=fp;else delete s.bindings[id];
    if(!persist()){s.bindings=previous;return;}
    if(s.screen==='bind')finishBind();
    message((fp?T('已绑定 ','Bound '):T('已解除 ','Unbound '))+cardName(id),true);
  }
  function bindCard(id){
    const begin=()=>{
      s.keepReader=s.nfc==='ok';s.bindId=id;setScreen('bind');
      if(!s.keepReader&&s.nfc!=='starting')toggleNfc();
    };
    if(!s.bindings[id])return begin();
    dialog(cardName(id),[[T('改绑另一张卡','Bind another tag'),begin],
      [T('解除本机绑定','Remove binding'),()=>confirm(T('解除绑定？','Remove binding?'),()=>updateBinding(id),cardName(id),T('解除','Remove'),1)],
      [T('返回','Back'),()=>{}]]);
  }
  function handleTap(uid,hex){
    if(s.nfc!=='ok')return;
    let found=M.readTag(hex);
    const key=uid||found.cardId||found.kind;
    if(s.seen.has(key)&&s.now-s.seen.get(key)<PCGClashNfc.DEBOUNCE_MS)return;
    s.seen.set(key,s.now);
    if(s.seen.size>32)s.seen.delete(s.seen.keys().next().value);
    if(s.screen==='bind'&&s.dialog)return;
    if(s.screen==='bind'||found.kind==='blank'){
      const fp=fingerprint(uid);
      const old=fp&&Object.keys(s.bindings).find(id=>s.bindings[id]===fp);
      if(s.screen==='bind'){
        if(found.kind!=='blank'||!fp)return message(T('请使用可读取的空白 NFC 卡','Use a readable blank NFC tag'));
        const id=s.bindId;
        if(old===id)return message(T('这张卡已绑定','Already bound'),true);
        const note=old?cardName(old)+' → '+cardName(id):cardName(id);
        return confirm(old?T('更换本机绑定？','Replace binding?'):T('绑定这张空白卡？','Bind this blank tag?'),
          ()=>updateBinding(id,fp,old),note,T('绑定','Bind'),old?1:0);
      }
      if(old)found={kind:'ready',templateId:old};
    }
    if(found.kind==='identity'){
      if(s.g||s.dialog)return message(T('对战中不能更换身份','Cannot switch players in battle'));
      s.player=Array.from(String(found.name).replace(/[\x00-\x1f]/g,' ')).slice(0,20).join('');
      return message(T('欢迎，','Hello, ')+s.player,true);
    }
    if(found.kind==='blank')return message(T('空白卡，请在图鉴按 B 绑定','Blank. Bind with B in Card index.'));
    if(found.kind==='failure')return message(T('读卡失败，请移开后重试','Read failed. Lift and retry.'));
    if(found.kind!=='ready')return message(T('未识别到 PULSE 游戏牌','Not a PULSE card'));
    const id=found.templateId;
    if(s.dialog)return message(T('请先关闭菜单','Close the menu first'));
    if(s.g){
      const act=PCGClashNfc.decideTap({canAct:!!ready()&&s.screen==='board'&&!s.aim,
        hand:s.g.hands[me()],needsTarget:M.targetSide(s.g,cards[id])!=null},found);
      if(act.action==='refuse')return error(act);
      s.lane=2;s.focus[2]=s.g.hands[me()].indexOf(id);
      return play(id);
    }
    const category=['main','spell','attachment'].indexOf(cards[id].kind);
    if(s.screen==='builder'){
      s.deckView=false;s.category=category;
      s.index=list().findIndex(c=>c.template_id===id);
      if(s.decks[s.edit].includes(id))return message(T('已在牌组中','Already in this deck'));
      return toggleCard(id);
    }
    if(s.screen==='catalog'){
      s.category=category;
      s.index=list().findIndex(c=>c.template_id===id);
    }
    if(s.screen==='info'){s.info.id=id;s.info.unit=null;s.page=0;}
    else if(['catalog','home','scan'].includes(s.screen))details(id,null);
  }
  function event(type,value,extra){
    if(type==='nfc'&&s.nfc!=='off'&&s.nfc!==value){
      s.nfc=value==='ok'?'ok':'error';s.nfcError=value;
      if(!['scan','bind'].includes(s.screen))message(s.nfc==='ok'?T('NFC 已启用，请贴卡','NFC ready. Tap a card.'):
        T('读卡器不可用，按 N 重试','NFC unavailable. N retries.'),s.nfc==='ok');
    }
    if(type==='tag')handleTap(value,extra);
    if(type==='radio'&&s.radio!=='off'){
      s.radio=value==='ok'?'ok':'error';s.radioError=value;
      if(s.radio==='ok'&&!s.peer){
        s.peer=new PulseLink.Pair(s.role,Number(s.room),fresh(),hex=>H.tx(hex),s.now,s.wireDeck?s.decks[s.wireDeck-1]:null,PulseLink.retryFor(s.band));
      }else if(s.radio==='ok'&&s.peer?.pending)s.peer.retry(s.now);
    }
    if(type==='packet'&&s.peer){
      const result=s.peer.receive(value,s.now);
      if(result==='start'||(result==='move'&&!s.g)){
        start('link',s.peer.seed);
        if(result==='move'&&s.peer.firstMove){
          s.last=logEntry(s.peer.firstMove,s.peer.lastAction);
          s.logs=[s.last];s.logCount=1;s.peer.firstMove=null;
        }
      }else if(result==='move'){
        const back=s.screen;
        changed(s.g,s.peer.game,s.peer.lastAction,true);
        if(['info','pause','help','log'].includes(back)&&s.g.winner==null){
          s.screen=back;
          if(back==='info'&&s.info.unit){
            const id=s.info.unit.iid;
            s.info.unit=s.g.units(0).concat(s.g.units(1)).find(u=>u.iid===id)||null;
            if(s.page>=detailPages())s.page=0;
          }
        }
      }else if(result==='mismatch'&&!s.role){
        message(T('对方选择了不同的牌组模式','Guest used another deck mode'));
      }else if(['left','fault'].includes(result)&&s.g?.winner==null){
        setScreen('disconnected');
      }
    }
  }
  function bookKey(k){
    const edit=s.screen==='builder';
    const book=currentBook(),item=book[s.index];
    if(k==='left'||k==='right')s.index=next(s.index,k==='left'?-1:1,book.length);
    else if(k==='up'||k==='down'||k==='7'){
      s.deckView=false;s.index=0;s.category=next(s.category,k==='up'?-1:1,3);
    }else if(k==='space'||(!edit&&k==='ok')){if(item)details(item.template_id,null);}
    else if(!edit&&k==='b'&&item)bindCard(item.template_id);
    else if(edit&&k==='ok'&&item)toggleCard(item.template_id);
    else if(edit&&k==='5'){s.edit=1-s.edit;s.deckView=false;s.index=0;}
    else if(edit&&k==='6'){
      if(!s.deckView&&!s.decks[s.edit].length)return message(T('牌组为空','Empty deck'));
      s.deckView=!s.deckView;s.index=0;
    }else if(edit&&k==='8'){
      if(s.editFor==='wire'&&M.deckOK(s.decks[s.edit])){
        s.wireDeck=s.edit+1;leaveBook();
      }else if(s.editFor!=='wire'&&s.decks.every(M.deckOK)){
        if(s.editFor==='ai')newMatch('constructed',1);else start('custom',1);
      }else message(T('每副 8–12 张，至少 4 张主控','8–12 cards with 4+ units each'));
    }else if(edit&&k==='b')confirm(T('清空这副牌？','Clear this deck?'),()=>{
      s.decks[s.edit]=[];s.index=0;s.deckView=false;persist();
    },'P'+(s.edit+1),T('清空','Clear'),1);
    else if(edit&&k==='r')confirm(T('恢复预设牌组？','Reset both decks?'),()=>{
      s.decks=clone(M.defaults);s.index=0;persist();
    },'',T('重置','Reset'),1);
    else if(k==='4')back();
  }
  function boardKey(k){
    const g=s.g;
    if(s.aim){
      if(['left','right','up','down'].includes(k))s.aim.index=next(s.aim.index,['left','up'].includes(k)?-1:1,s.aim.options.length);
      else if(k==='ok'){
        const action={...s.aim.a,target:s.aim.options[s.aim.index].id};
        if(!s.aim.position)return commit(action);
        const u=g.find(action.target)[2];
        if(!u.attachments.length)return commit(action);
        const choices=u.attachments.map((id,pos)=>[T('放在左侧 · ','Before ')+cardName(id),()=>commit({...action,pos})]);
        choices.push([T('放在最右侧','Far right'),()=>commit(action)]);
        dialog(T('配件顺序','Gear order'),choices,choices.length-1);
      }
      else if(k==='4')s.aim=null;
      else if(k==='6'||k==='8'||k==='i'){const {id,unit}=selected();if(id)details(id,unit);}
      return;
    }
    const r=rows(),f=selected();
    if(k==='up'||k==='down'){
      do{s.lane=next(s.lane,k==='up'?-1:1,3);}while(!r[s.lane].length);
    }else if(k==='left'||k==='right'){
      s.focus[s.lane]=next(s.focus[s.lane],k==='left'?-1:1,r[s.lane].length);
    }else if(k==='4'&&r[2].length)s.lane=2;
    else if(k==='5'&&r[1].length)s.lane=1;
    else if(k==='6'||k==='i'){if(f.id)details(f.id,f.unit);else setScreen('pause');}
    else if(k==='8'||k==='m')setScreen('pause');
    else if(k==='7'||k==='space')endTurn();
    else if(k==='p'&&s.lane===2&&ready()&&cards[f.id]?.kind==='attachment'){
      aim({op:'play',card:f.id},true);
    }else if(k==='p'&&s.lane===2&&ready()&&cards[f.id]?.kind==='main'){
      const choices=g.units(me()).map(u=>[T('放在左侧 · ','Before ')+cardName(u.card_id),()=>play(f.id,g.boards[me()].indexOf(u))]);
      choices.push([T('放在最右侧','Far right'),()=>play(f.id)]);
      dialog(T('部署位置','Position'),choices,choices.length-1);
    }else if(k==='ok'){
      if(s.lane===0){if(f.id)details(f.id,f.unit);else message(T('先选己方主控，再攻击核心','Select your unit to attack'));}
      else if(!ready())error({code:'not_your_turn'});
      else if(s.lane===2&&f.id)play(f.id);
      else if(s.lane===1&&f.unit)unitAction(f.unit);
    }
  }
  function back(){
    if(s.dialog){s.dialog=null;return;}
    switch(s.screen){
      case 'home':confirm(T('退出游戏？','Quit PULSE?'),()=>H.exit(),T('也可以长按 Esc 退出','Hold Esc to quit'),T('退出','Quit'),1);break;
      case 'help':setScreen(s.helpBack);break;
      case 'info':setScreen(s.info.back);break;
      case 'builder':if(s.deckView){s.deckView=false;s.index=0;}else leaveBook();break;
      case 'bind':finishBind();break;
      case 'room':setScreen('wire');break;
      case 'pair':case 'disconnected':leavePair();s.g=null;break;
      case 'pause':setScreen('board');break;
      case 'log':setScreen('pause');break;
      case 'board':if(s.aim)s.aim=null;else setScreen('pause');break;
      case 'handoff':confirm(T('离开双人对局？','Leave match?'),home,'',T('离开','Leave'),1);break;
      case 'result':finishLink();break;
      default:home();
    }
  }
  function key(k){
    const controls={f:'up',x:'down',z:'left',c:'right',enter:'ok'};
    k=controls[k]||k;
    if(s.toast)s.toast=null;
    if(k==='back'&&s.screen==='room'&&s.room){s.room=s.room.slice(0,-1);return;}
    if(k==='back'||k==='esc'){back();return;}
    const delta=(k==='left'||k==='up')?-1:(k==='right'||k==='down')?1:0;
    if(s.dialog){
      const d=s.dialog;
      if(delta)d.index=next(d.index,delta,d.choices.length);
      else if(k==='ok'){s.dialog=null;d.choices[d.index][1]();}
      return;
    }
    if(k==='l'&&s.screen!=='room'){
      s.lang=s.lang==='zh'?'en':'zh';persist();return;
    }
    if(k==='n'&&s.screen==='wire'){showBook(true,'wire');return;}
    if(k==='n'){toggleNfc();return;}
    if(k==='h'&&['home','board','pause','catalog'].includes(s.screen)){help();return;}
    if(s.peer&&s.radio==='error'&&k==='r'){
      s.radio='starting';H.cap(s.band,s.nfc==='ok'||s.nfc==='starting');return;
    }
    if(s.peer?.stalled&&k==='r'){s.peer.retry(s.now);return;}
    switch(s.screen){
      case 'home':{
        if(k==='r'&&s.resume){resume();break;}
        const entries=homeItems();
        if(delta)s.home=next(s.home,delta,entries.length);
        else if(k==='ok')entries[s.home][1]();
        break;
      }
      case 'practice':case 'local':case 'pause':case 'result':{
        const entries=menuItems();
        if(delta)s.menu=next(s.menu,delta,entries.length);
        else if(k==='ok')entries[s.menu][1]();
        break;
      }
      case 'wire':
        if(k==='left'||k==='right')s.band=next(s.band-1,delta,6)+1;
        if(k==='up'||k==='down')s.role=1-s.role;
        if(k==='d')s.wireDeck=next(s.wireDeck,1,3);
        if(k==='ok'){
          if(s.wireDeck&&!M.deckOK(s.decks[s.wireDeck-1]))return message(T('按 N 补齐这副牌再开始','N to finish building your deck'));
          if(s.role===0){s.room=String(1000+fresh()%9000);consent();}
          else {s.room='';setScreen('room');}
        }break;
      case 'room':
        if(/^[0-9]$/.test(k)&&s.room.length<4&&!(k==='0'&&!s.room))s.room+=k;
        if(k==='ok'&&s.room.length===4)consent();break;
      case 'pair':if((k==='r'||k==='ok')&&s.radio==='error')beginRadio();break;
      case 'disconnected':if(k==='ok'){leavePair();s.g=null;}break;
      case 'bind':case 'scan':if(k==='ok'&&s.nfc==='error')toggleNfc();break;
      case 'catalog':case 'builder':bookKey(k);break;
      case 'info':if(k==='ok'||k==='space')back();else if(delta)s.page=next(s.page,delta,detailPages());break;
      case 'help':if(delta||k==='ok')s.page=next(s.page,delta||1,8);break;
      case 'board':boardKey(k);break;
      case 'handoff':if(k==='ok'){setScreen('board');focusStart();s.last=null;}break;
      case 'log':s.logPos=Math.max(0,Math.min(Math.max(0,s.logs.length-6),s.logPos+delta));break;
    }
  }
  function tick(value){
    const then=s.now;s.now=Number(value);
    let dirty=false;
    if(s.peer&&s.radio==='ok'&&s.peer.tick(s.now))dirty=true;
    if(s.toast&&s.now>=s.toast.end){s.toast=null;dirty=true;}
    if(s.effect&&s.now-s.effect.at>=620){s.effect=null;dirty=true;}
    if(s.aiDue&&s.screen==='board'&&!s.dialog&&s.g?.seat===1&&s.now>=s.aiDue){
      s.aiDue=0;
      const a=s.aiCount++<16?M.plan(s.g):{op:'end'};
      commit(a,true);dirty=true;
    }
    const animation=s.effect&&s.screen==='board'?50:
      (s.screen==='pair'||s.screen==='scan')?360:0;
    return dirty||!!(animation&&Math.floor(s.now/animation)!==Math.floor(then/animation));
  }
  function state(){
    const g=s.g;
    return JSON.stringify({screen:s.screen,page:s.page,logCount:s.logCount,mode:s.mode,lang:s.lang,home:s.home,menu:s.menu,
      dialog:s.dialog?.title,index:s.dialog?.index,toast:s.toast?.text,seed:s.seed,nfc:s.nfc,radio:s.radio,room:s.room,band:s.band,wireDeck:s.wireDeck,bound:Object.keys(s.bindings),edit:s.edit,editFor:s.editFor,player:s.player,
      phase:s.peer?.phase,stalled:!!s.peer?.stalled,seq:s.peer?.seq,waiting:!!s.peer?.pending,seat:g?.seat,me:g?me():undefined,
      ready:!!ready(),hash:g?M.digest(g):null,winner:g?.winner,bases:g?.bases,supply:g?.supply,turns:g?.turns_started,
      lane:s.lane,focus:s.focus,card:s.screen==='board'?selected().id:['builder','catalog'].includes(s.screen)?currentBook()[s.index]?.template_id:s.info?.id,
      hand:g&&s.screen!=='handoff'?g.hands[me()]:undefined,units:g?.boards.map(row=>row.map(u=>[u.iid,u.card_id,u.durability])),
      aim:s.aim?.options.map(t=>t.id),target:s.aim?.options[s.aim.index].id,deckSizes:s.decks.map(d=>d.length),resume:!!s.resume});
  }
  root.Pulse={init,key,tick,state,event,shutdown:closeLink,s,T,detailPages,describe,cardName,kind,me,rows,ready,hotseat,offline,selected,menuItems,currentBook,title,bands};
})(globalThis);
