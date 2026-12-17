(function (P) {
  'use strict';
  const {s,T,cardName,kind,me,rows,ready,hotseat,offline,selected,menuItems,currentBook,title,bands}=P;
  const {cards,C}=PulseMatch;
  const ink=0x08151c,night=0x0e222b,slate=0x163441,rim=0x30515e,
    muted=0x91b1b9,white=0xf2fcf9,mint=0x52f4c6,lemon=0xffd169,red=0xff826e,
    cyan=0x76cdfb,violet=0xc59bff,paper=0xf2f1df;
  const {box,line,gradient,art,measure}=H;
  const txt=(str,x,y,size=12,color=white,width=0,align=0,bold=0)=>H.text(String(str),x,y,size,color,width,align,bold);
  const center=(str,x,y,size,color,width=0,bold=0)=>txt(str,x,y,size,color,width,1,bold);
  const right=(str,x,y,size,color,width=0,bold=0)=>txt(str,x,y,size,color,width,2,bold);
  function fit(str,x,y,h,color,w,align=0,bold=0,min=12){
    while(h>min&&measure(str,h,bold)>w)h--;
    return txt(str,x,y,h,color,w,align,bold);
  }
  function wrap(str,x,y,width,n,size=12,c=white,leading=16,bold=0){
    if(!str)return y;
    const parts=String(str).match(/[a-zA-Z0-9_+.%/’'–-]+|./gu)||[];
    let buf='',lines=[];
    for(const ch of parts){
      if(buf&&measure(buf+ch,size,bold)>width){
        lines.push(buf.trimEnd());buf='';
      }
      if(buf||ch!==' ')buf+=ch;
    }
    if(buf)lines.push(buf.trimEnd());
    for(let i=0;i<Math.min(lines.length,n);i++){
      const last=i===n-1&&lines.length>n;
      txt(lines[i]+(last?'…':''),x,y,size,c,width,0,bold);y+=leading;
    }
    return y;
  }
  function frame(x,y,w,h,bg,border,r=5){
    box(x,y,w,h,border,r);box(x+1,y+1,w-2,h-2,bg,Math.max(0,r-1));
  }
  function light(x,y,color,r=2){
    box(x-r*2,y-r*2,4*r+1,4*r+1,color,2*r,44);box(x-r,y-r,2*r+1,2*r+1,color,r);
  }
  function chevron(x,y,dir,color){
    line(x-dir*2,y-4,x+dir*2,y,color,2);line(x+dir*2,y,x-dir*2,y+4,color,2);
  }
  function bolt(x,y,color,scale=1){
    const b=['    ###','   ### ','  ###  ',' ##### ','###### ','   ##  ','  ##   ',' ##    ',' #     '];
    b.forEach((row,i)=>{for(let j=0;j<row.length;j++)if(row[j]==='#')box(x+j*scale,y+i*scale,scale,scale,color);});
  }
  function heart(x,y,c){
    box(x,y,5,5,c,2);box(x+5,y,5,5,c,2);
    for(let i=0;i<5;i++)box(x+i,y+4+i,10-2*i,1,c);
  }
  function waves(x,y,c){
    for(let i=0;i<3;i++){
      line(x+i*4,y-3-i*2,x+2+i*4,y-1-i,c);
      line(x+2+i*4,y-1-i,x+2+i*4,y+1+i,c);
      line(x+2+i*4,y+1+i,x+i*4,y+3+i*2,c);
    }
  }
  function pict(i,x,y,c,bg){
    if(i===0){
      frame(x,y-5,15,11,bg,c,3);
      box(x+3,y-1,2,3,c);box(x+10,y-1,2,3,c);
      line(x+7,y-8,x+7,y-5,c);box(x+6,y-8,3,2,c);box(x-2,y-2,2,5,c);box(x+15,y-2,2,5,c);
    }else if(i===1){
      box(x,y-1,3,3,c,1);waves(x+4,y,c);
    }else if(i===2){
      frame(x,y-7,15,15,bg,c,7);frame(x+3,y-4,9,9,bg,c,4);
      box(x+6,y-1,3,3,c,1);
    }else if(i===3){
      for(const l of [x-1,x+8]){frame(l+1,y-6,6,6,bg,c,3);frame(l,y+1,8,6,bg,c,3);}
    }else if(i===4){
      frame(x+1,y-7,10,13,bg,c,2);frame(x+5,y-5,10,13,bg,c,2);box(x+8,y-2,4,4,c,1);
    }else{
      frame(x,y-7,15,15,bg,c,7);box(x+6,y-4,3,2,c);box(x+7,y,2,4,c);
    }
  }
  function boardMat(){
    gradient(0x102d36,0x08151d);
    for(let i=8;i<320;i+=16)for(let j=8;j<165;j+=16)box(i,j,1,1,0x31505b,0,110);
  }
  function traces(x,y,m=1) {
    for(let i=0;i<4;i++){
      const a=x+i*7*m,b=y-i*5;
      line(a,b,a+24*m,b,0x23606a);
      line(a+24*m,b,a+38*m,b-14,0x23606a);
      line(a+38*m,b-14,a+64*m,b-14,0x23606a);
      box(a+64*m-1,b-15,3,3,i===1?mint:0x30727c,1);
    }
  }
  function head(label,aside='',col=mint) {
    box(0,0,320,23,ink);box(0,22,320,1,rim);box(7,6,3,11,col,1);
    fit(label,16,4,14,white,188,0,1);right(aside,313,5,12,col,124,1);
  }
  function footer(text,col=muted){
    box(0,149,320,21,ink);box(0,149,320,1,rim);
    fit(text,160,153,12,col,313,1);
  }
  function actions(items){
    box(0,144,320,26,ink);box(0,144,320,1,rim);
    items.forEach((label,i)=>{
      if(!label)return;
      const x=48+i*56;
      const color=i===3?lemon:mint;
      const w=measure(label,12);
      frame(x-Math.floor((w+17)/2),150,14,15,slate,rim,3);
      center(4+i,x-Math.floor((w+17)/2)+7,151,12,color,0,1);
      txt(label,x-Math.floor((w+17)/2)+17,151,12,white,40);
    });
  }
  const font={
    P:['111110','110011','110011','111110','110000','110000','110000'],
    U:['110011','110011','110011','110011','110011','110011','011110'],
    L:['110000','110000','110000','110000','110000','110000','111111'],
    S:['011111','110000','110000','011110','000011','000011','111110'],
    E:['111111','110000','110000','111110','110000','110000','111111']
  };
  function logo(x,y,k){
    for(const ch of 'PULSE'){
      for(let j=0;j<7*k;j++){
        const row=font[ch][Math.floor(j/k)];
        for(let i=0;i<6;i++)if(row[i]==='1'){
          const xx=x+i*k+Math.round((7*k-j)*.18);
          box(xx,y+j+2,k,1,0x095a60);
          box(xx,y+j,k,1,j>5*k?0x8dfadd:white);
        }
      }x+=7*k;
    }
  }
  function hero(x,y){
    art('card-back',x-42,y+5,52,70,-20,215);
    art('card-back',x+23,y+6,52,70,18,215);
    frame(x-15,y-1,61,81,0x1b2228,ink,7);
    frame(x-16,y-4,61,81,paper,white,7);
    box(x-12,y+1,53,52,0x1c3c49,4);
    art('art_h050',x-11,y+5,51,44);
    box(x-15,y-3,16,16,lemon,4);center(cards.art_h050.cost,x-7,y-2,12,ink,0,1);
    center(T('零 键','ZERO'),x+14,y+56,12,ink,50,1);
    box(x+2,y+71,25,2,0xe6683c,1);
  }
  function home(){
    boardMat();traces(-21,91);traces(139,136,-1);
    logo(14,11,3);
    line(12,46,26,46,0x388583);line(108,46,122,46,0x388583);
    if(s.player)fit(s.player,67,38,14,mint,78,1,1);
    else center(T('脉 冲 对 决','C L A S H'),67,38,14,mint,0,1);
    hero(53,65);
    const options=menuItems();
    box(143,9,1,131,rim);
    options.forEach(([label],i)=>{
      const y=6+i*23,active=i===s.home;
      const color=active?ink:white,bg=active?mint:night;
      if(active){
        box(151,y,162,22,bg,5);chevron(301,y+11,1,ink);
      }
      pict(i,162,y+10,active?ink:muted,bg);
      txt(label,188,y+3,14,color,106,0,active);
    });
    if(s.resume)footer(T('R 继续上局     OK 选择     N 刷卡     L EN','R Resume    OK Select    N Tap    L 中文'));
    else footer(T('F/X 选择     OK 确认     N 刷卡     L EN','F/X Move    OK Select    N Tap    L 中文'));
  }
  function icon(){
    gradient(0x124057,0x06161e);
    for(let i=0;i<4;i++){
      line(0,48+i*14,48,48+i*14,0x207680,4);line(48,48+i*14,82,80+i*14,0x207680,4);
      line(206,160+i*14,256,160+i*14,0x207680,4);
    }
    art('card-back',13,37,138,186,-16,238);
    art('card-back',105,37,138,186,16,238);
    frame(56,22,144,204,0x145156,white,16);
    frame(60,26,136,196,0x112837,paper,13);
    box(66,32,124,184,0x093033,10);
    for(let i=0;i<4;i++){
      box(72+i*31,40,19,6,mint,2);box(72+i*31,201,19,6,mint,2);
    }
    bolt(79,57,lemon,15);
  }
  function menu(){
    boardMat();
    const pause=s.screen==='pause';
    const name=pause?T('对局菜单','Match menu'):s.screen==='practice'?T('训练模式','Training'):T('同屏双人','Pass & play');
    head(name,pause?title(s.mode):'PULSE');
    const opts=menuItems();
    if(pause){
      const g=s.g;
      art('card-back',22,29,68,94,-8,255);
      center('T '+g.turns_started[g.seat],56,127,12,lemon);
    }
    opts.forEach(([label,,note],i)=>{
      const x=pause?107:10,w=pause?203:300,y=pause?26+i*24:29+i*39,h=pause?23:35;
      const active=i===s.menu;
      if(active)box(x,y,w,h,mint,5);
      else if(!pause)frame(x,y,w,h,night,rim);
      if(!pause){
        txt('0'+(i+1),x+10,y+10,12,active?ink:mint,0,0,1);
        fit(label,x+36,y+9,14,active?ink:white,108,0,1);
        fit(note,x+146,y+10,12,active?ink:muted,150);
      }else txt(label,x+12,y+4,13,active?ink:white,w-36,0,active);
      if(pause&&active)chevron(x+w-13,y+11,1,ink);
    });
    footer(T('F/X 选择      OK 确认      Esc 返回','F/X Move     OK Select     Esc Back'));
  }
  function modal(){
    const d=s.dialog,n=Math.min(4,d.choices.length),h=40+24*n+(d.subtitle?20:0),
      x=35,y=Math.floor((170-h)/2),top=Math.max(0,Math.min(d.choices.length-n,d.index-2));
    box(0,0,320,170,0x02090c,0,190);
    frame(x,y,250,h,night,0x4a7b88,8);
    fit(d.title,160,y+9,15,white,232,1,1);
    if(d.subtitle)center(d.subtitle,160,y+31,12,lemon,232);
    for(let j=0;j<n;j++){
      const i=j+top,active=d.index===i,b=y+h-24*(n-j)-7;
      if(active)box(x+10,b,230,22,mint,5);
      center(d.choices[i][0],160,b+4,13,active?ink:muted,218,active);
    }
  }
  const tint=c=>c.kind==='main'?mint:c.kind==='spell'?violet:lemon;
  const fallback={lian_jie:'art_c001a',hu_zhao:'art_c004i',qian_li:'art_u002a',bu_ji:'repair_protocol',
    gan_rao:'pulse_bolt',hui_chong:'repair_protocol',cm4_stack:'art_h050'};
  function picture(c,x,y,w,h,opacity=255){
    if(c.effect==='supply'){
      box(x,y,w,h,0x433821,4);
      const scale=Math.max(1,Math.floor(Math.min(w/9,h/11)));
      bolt(x+Math.floor((w-7*scale)/2),y+Math.floor((h-9*scale)/2),lemon,scale);
    }else art(fallback[c.template_id]||c.template_id,x,y,w,h,0,opacity,c.kind==='spell');
  }
  function badge(x,y,cost,active=true){
    box(x,y,14,15,active?lemon:0x384850,4);
    center(cost,x+7,y+1,12,active?ink:white,0,1);
  }
  function effect(c,unit){
    if(unit){
      if(unit.frozen)return T('已停机','Frozen');
      if(unit.sick)return T('新入场','Warming up');
      if(unit.attacked)return T('已攻击','Spent');
      if(C.hasGuard(cards,unit))return T('护卫','Guard');
      if(unit.attachments.length)return T('配件 ','Gear ')+unit.attachments.length;
    }
    if(c.kind==='attachment'&&c.atom_bus)return c.atom_bus==='to_chain'?T('转接 Chain','Chain port'):T('增加 Unit','Unit port');
    if(c.kind==='attachment')return c.grants_guard?T('获得护卫','Guard'):c.bypass_guard?T('无视护卫','Bypass'):'+'+c.attack_bonus+T(' 攻击',' ATK');
    const a=c.effect_amount||c.amount||1;
    return ({
      support:T('支援厚壳','Revive'),knob:T('强化队友','Boost ally'),play_draw:T('入场抽 1','Draw 1'),
      play_heal:T('核心 +','Heal +')+(c.effect_amount||3),play_damage:T('入场打 ','Deal ')+a,
      draw_one:T('抽 ','Draw ')+a+T(' 张',''),retrieve_grave:T('取回弃牌','Recover'),
      arm_aiflow:T('下击 +2','Next +2'),seize:T('夺取主控','Take unit'),
      damage:T('单体伤害 ','Deal ')+a,damage_all:T('全体伤害 ','All foes ')+a,
      freeze:T('停机抽牌','Freeze +1'),bounce:T('返回手牌','Bounce'),execute:T('消灭攻≥5','Kill ATK≥5'),
      heal_base:T('核心 +','Heal +')+a,overclock:T('攻击 +3','ATK +3'),supply:T('供电 +1','Power +1'),
      mend:T('修复或强化','Mend')
    })[c.effect]||(c.rush?T('立即攻击','Rush'):c.guard?T('护卫','Guard'):c.upper_host?T('上位机','Host link'):kind(c));
  }
  function status(){
    const g=s.g;
    if(s.radio==='starting')return T('无线模块启动中…','Starting radio…');
    if(s.radio==='error')return T('无线中断 · R 重试','Radio error · R retry');
    if(s.peer?.stalled)return T('未收到回应 · R 重试','No reply · R retry');
    if(s.peer?.pending)return T('等待对方确认…','Sending…');
    if(s.aim)return s.aim.a.op==='attack'?T('选择攻击目标','Choose a target'):T('选择目标','Choose target');
    if(g.seat!==me())return s.last&&s.effect?P.describe(s.last):T('对手回合','Rival turn');
    if(s.mode==='lesson'&&!s.effect){
      const turn=g.turns_started[0],f=selected(),unit=g.units(0).find(u=>u.card_id==='xiao_yin');
      if(turn===1){
        if(unit)return T('按 7 结束回合，等电脑出牌','Press 7 to end your turn');
        return f.id==='xiao_yin'?T('按 OK 部署小印','OK deploys Stamp'):T('按 4 再用 Z/C 选小印','4 then Z/C to pick Stamp');
      }
      if(turn===2 && g.units(1).length&&g.hands[0].includes('pulse_bolt')&&g.supply[0]>=2)
        return f.id==='pulse_bolt'?T('按 OK 瞄准对方主控','OK to target a rival unit'):T('选中手牌「脉冲干扰」','Select Pulse Bolt');
      if(turn===2 && unit&&!unit.attacked){
        if(s.lane!==1)return T('按 5 选择场上主控','5 selects your units');
        return T('按 OK 选择攻击','OK to choose Attack');
      }
      if(turn===2&&!g.supply[0])return T('按 7 结束回合','7 to end your turn');
    }
    if(s.last)return P.describe(s.last);
    return hotseat()?'P'+(me()+1)+T(' 的回合',' to act'):T('你的回合','Your turn');
  }
  function unitRow(seat,y,lane,chosen,targets){
    const g=s.g,side=seat===me(),col=side?mint:red;
    const row=g.units(seat);
    const ticks=s.effect?s.now-s.effect.at:999;
    const selectedBase=!side&&(s.aim?chosen.target.host==='base':s.lane===0&&s.focus[0]===0);
    const hp=g.bases[seat];
    box(1,y,221,39,side?0x0f322f:0x30242a,4);
    const damage=ticks<520?s.effect.damage[seat]:0;
    frame(2,y,39,39,damage?0x803d37:side?0x14463f:0x4b2b32,selectedBase?lemon:col,5);
    if(selectedBase)frame(3,y+1,37,37,0x542738,lemon,4);
    center(hotseat()?'P'+(seat+1):side?T('我方','YOU'):s.peer?T('对手','P2'):T('电脑','CPU'),21,y+2,12,col,36,1);
    heart(6,y+21,col);right(hp,37,y+18,14,white,0,1);
    box(7,y+34,28,2,ink);box(7,y+34,Math.ceil(28*hp/30),2,col);
    if(!row.length){
      for(let i=0;i<7;i++){
        let x=46+25*i;box(x,y+8,20,23,side?0x173c39:0x3f3035,3);
        box(x+7,y+19,7,1,col,0,80);box(x+10,y+16,1,7,col,0,80);
      }
      return;
    }
    const dx=Math.min(37,Math.floor(178/row.length)),w=dx-2;
    const start=44+Math.floor((178-dx*row.length)/2);
    row.forEach((u,i)=>{
      const x=start+i*dx,c=cards[u.card_id],shield=C.hasGuard(cards,u);
      const focused=s.aim?chosen.target.host===u.iid:(lane===s.lane && s.focus[lane]===i+(side?0:1));
      const legal=targets.has(u.iid);
      const active=g.seat===seat&&!u.sick&&!u.attacked&&!u.frozen;
      const flash=ticks<300&&(s.effect.action.target===u.iid||s.effect.action.from===u.iid);
      const stroke=focused?lemon:legal?mint:u.frozen?cyan:shield?violet:active?col:rim;
      frame(x,y,w,39,flash?0x764437:ink,stroke,4);
      if(focused)frame(x+1,y+1,w-2,37,ink,lemon,3);
      picture(c,x+2,y+2,w-4,21,u.sick||u.attacked?156:255);
      if(u.frozen)box(x+1,y+1,w-2,22,cyan,3,100);
      if(shield){
        box(x+w-9,y+1,8,9,violet,2);
        line(x+w-7,y+4,x+w-4,y+4,ink);line(x+w-6,y+4,x+w-6,y+7,ink);
      }
      if(active)light(x+4,y+5,col,2);
      if(u.attachments.length)box(x+2,y+21,Math.min(w-4,5*u.attachments.length),2,lemon);
      const atk=g.strikePreview(seat,u);
      const ay=y+23;
      const damageTaken=u.durability<c.durability;
      const double=atk>=10||u.durability>=10;
      if(double)fit(atk+'/'+u.durability,x+Math.floor(w/2),ay,12,white,w-2,1,1,10);
      else{
        center(atk,x+Math.floor(w*.27),ay,12,lemon,0,1);
        box(x+Math.floor(w/2),ay+2,1,10,rim);
        center(u.durability,x+Math.ceil(w*.73),ay,12,damageTaken?red:mint,0,1);
      }
    });
  }
  function handRow(){
    const g=s.g,hand=g.hands[me()],i=s.focus[2],y=104;
    center(T('手牌','Hand'),22,y+3,12,muted,0,1);
    center((hand.length?i+1:0)+'/'+hand.length,22,y+20,12,white,42);
    if(!hand.length){center(T('没有手牌','No cards in hand'),133,y+13,12,muted);return;}
    const offset=Math.max(0,Math.min(hand.length-5,i-2));
    if(offset)chevron(43,122,-1,mint);
    if(offset+5<hand.length)chevron(219,122,1,mint);
    for(let j=0;j<Math.min(hand.length,5);j++){
      const card=cards[hand[offset+j]],x=48+j*34;
      const active=ready()&&card.cost<=g.supply[me()],focus=s.lane===2&&j+offset===i;
      const y0=y+(focus?-2:0);
      frame(x,y0,31,39,focus?0x163f42:0x142934,focus?lemon:active?tint(card):rim,4);
      if(focus)frame(x+1,y0+1,29,37,0x1a4248,lemon,3);
      picture(card,x+3,y0+10,25,24,active||focus?255:150);
      box(x+6,y0+34,19,2,tint(card),1);badge(x+1,y0+1,card.cost,active||focus);
    }
  }
  function preview(f){
    const x=225,c=cards[f.id],mid=272,g=s.g,u=f.unit;
    const col=c?tint(c):red;
    frame(x,21,94,121,night,rim,5);
    const base=!c;
    const name=base?T('敌方核心','Enemy core'):cardName(f.id);
    fit(name,mid,24,13,white,87,1,1,11);
    if(c){
      picture(c,x+9,41,76,45);
      if(!u)badge(x+4,40,c.cost);
      if(c.kind==='main'){
        const atk=u?g.strikePreview(u.seat,u):c.attack,hp=u?u.durability:c.durability;
        center(T('攻 ','ATK ')+atk+'  '+T('耐 ','HP ')+hp,mid,88,12,white,90,1);
      }else center(kind(c)+'  '+c.cost+T(' 电','P'),mid,88,12,col,88);
      fit(effect(c,u),mid,103,12,muted,89,1);
    }else{
      art('core-frame',x+9,40,76,45);
      center(g.bases[1-me()]+' / 30',mid,88,13,white,88,1);
      center(T('击破即胜','Destroy to win'),mid,103,12,muted,89);
    }
    let text;
    if(s.aim)text=T('OK 确认','OK Hit')+' '+(s.aim.index+1)+'/'+s.aim.options.length;
    else if(s.lane===0)text=base?T('F/X 切换','F/X Rows'):T('OK 详情','OK Info');
    else if(!ready())text=T('等待对手','Waiting');
    else if(s.lane===1)text=T('OK 行动','OK Act');
    else if(c.cost>g.supply[me()]&&!PulseMatch.promotions(g,f.id).length)text=T('供电不足','Low power');
    else text=c.kind==='main'?T('OK 部署','OK Deploy'):c.kind==='attachment'?T('OK 装配','OK Equip'):T('OK 施放','OK Cast');
    box(x+4,120,86,18,s.aim?lemon:0x21504e,4);
    fit(text,mid,122,12,s.aim?ink:mint,83,1,1,11);
  }
  function board(){
    gradient(ink,0x0b1b24);
    const g=s.g,seat=me();
    const turn=Math.max(...g.turns_started);
    box(0,0,320,19,night);
    let start=6;
    if(s.peer){waves(4,9,s.peer.stalled?red:mint);start+=15;}
    txt('T'+String(turn).padStart(2,'0'),start,3,12,lemon,0,0,1);
    start+=30;
    if(s.nfc!=='off'){
      txt('N',start,3,12,s.nfc==='error'?red:s.nfc==='ok'?mint:lemon,0,0,1);start+=14;
    }
    const power=g.supply[seat]+'/'+g.effectiveMax(seat);
    const pw=measure(power,13,true);
    bolt(303-pw,5,lemon);right(power,315,2,13,lemon,0,1);
    const msg=status();
    fit(msg,start+3,3,12,g.seat===seat?mint:red,293-pw-start);
    const f=selected(),targets=new Set(s.aim?s.aim.options.map(t=>t.host):[]);
    unitRow(1-seat,21,0,f,targets);unitRow(seat,62,1,f,targets);
    handRow();preview(f);
    if(s.effect&&!s.aim&&!s.dialog){
      const t=(s.now-s.effect.at)/620;
      for(const hit of s.effect.hits){
        const y=(hit.seat===seat?62:21)+10-Math.round(10*t);
        const color=hit.delta<0?red:mint;
        const label=(hit.delta<0?'':'+')+hit.delta;
        const w=Math.max(20,measure(label,12,true)+5);
        box(hit.x-Math.floor(w/2),y,w,16,ink,4,236);
        center(label,hit.x,y+1,12,color,w,1);
      }
    }
    if(s.aim){
      const source=s.aim.a;
      const label=source.op==='attack'?T('攻击','Attack'):source.op==='play'?cardName(source.card):T('技能','Skill');
      footer(T('Z/C 选目标    OK ','Z/C Aim    OK ')+label+T('    Esc 取消','    Esc Cancel'),lemon);
    }else actions([
      g.hands[seat].length?T('手牌','Hand'):'',
      g.units(seat).length?T('场上','Field'):'',
      f.id?T('详情','Info'):'',
      ready()?T('结束','End'):'',T('菜单','Menu')]);
  }
  function book(){
    boardMat();
    const edit=s.screen==='builder',book=currentBook(),index=s.index,c=book[index];
    const group=s.deckView?T('本副牌组','My deck'):[T('主控','Units'),T('技能','Skills'),T('配件','Gear')][s.category];
    const label=edit?'P'+(s.edit+1)+'  '+s.decks[s.edit].length+'/12  '+group:T('图鉴  /  ','Index  /  ')+group;
    head(label,(s.nfc==='ok'?'NFC   ':'')+(index+1)+' / '+book.length,tint(c));
    frame(8,30,108,109,0x112d37,tint(c),7);
    box(12,34,100,82,ink,5);
    picture(c,14,36,96,78);
    badge(13,35,c.cost);
    center(c.rid||kind(c),62,119,13,tint(c),98,1);
    const inDeck=edit&&s.decks[s.edit].includes(c.template_id);
    fit(cardName(c.template_id),125,31,17,white,184,0,1);
    if(c.kind==='main'){
      txt(T('攻击 ','ATK ')+c.attack,125,55,13,lemon,75,0,1);
      txt(T('耐久 ','HP ')+c.durability,205,55,13,mint,75,0,1);
      if(c.star)right('★'+c.star,307,55,12,lemon);
    }else txt(kind(c)+'  /  '+c.cost+T(' 电',' power'),125,55,13,tint(c),188,0,1);
    wrap(description(c),125,76,184,3,12,white,15);
    if(edit){
      const shortcut=s.editFor==='wire'&&s.band>=5?T('R 重置','R Reset'):T('N 刷卡','N Tap');
      fit((inDeck?T('OK 移除','OK Drop'):T('OK 加入','OK Add'))+'   '+shortcut+T('   B 清空','   B Clear'),125,126,12,inDeck?mint:lemon,186,0,1);
    }
    else if(s.bindings[c.template_id])txt(T('已绑定   B 管理','Bound   B Manage'),125,126,12,mint,188,0,1);
    else if(c.official_product_name_en)fit(c.official_product_name_en,125,126,12,muted,188);
    else txt(T('战术技能','Tactical skill'),125,126,12,muted);
    if(edit)actions([T('返回','Back'),'P'+(2-s.edit),s.deckView?T('卡池','Pool'):T('牌组','Deck'),T('类别','Type'),s.editFor==='wire'?T('选用','Use'):T('开局','Play')]);
    else footer(T('F/X 类别   Z/C 翻牌   OK 详情   B 绑定   N 刷卡','F/X Type   Z/C Card   OK Info   B Bind   N Tap'));
  }
  function description(c){
    if(c.kind==='spell'){
      if(c.effect==='supply')return T('本回合供电 +1，不提高上限。','Gain 1 power this turn only.');
      if(c.effect==='mend')return T('修复 2 点耐久，或本回合攻击 +1。','Heal 2 HP or gain 1 ATK this turn.');
      if(c.template_id==='gan_rao')return T('对一台敌方主控造成 2 点伤害。','Deal 2 damage to an enemy unit.');
      if(c.template_id==='hui_chong')return T('己方核心恢复 4 点生命。','Restore 4 HP to your core.');
      return T(c.role_note,PulseData.en[c.role_note]||effect(c));
    }
    if(c.kind==='attachment'){
      const type=({hat:'Stick',module:'Core',base:'Atom',unit:'Atom',chain:'Chain'})[c.mount_class];
      const boost=[];
      if(c.grants_guard)boost.push(T('获得护卫','Guard'));
      if(c.bypass_guard)boost.push(T('无视护卫','Bypass guards'));
      if(c.attack_bonus)boost.push(T('攻击 +','ATK +')+c.attack_bonus);
      if(c.atom_bus==='to_chain')boost.push(T('可装链节','Enables Chain'));
      if(c.atom_bus==='to_unit')boost.push(T('多一个 Unit 口','Extra Unit port'));
      return (type?type+' · ':'')+boost.join(' / ')+T('。装配后，下回合增加攻击。','. ATK bonus starts next turn.');
    }
    const out=[];
    if(c.rush)out.push(T('速攻，入场即可攻击。','Rush. Can act immediately.'));
    if(c.guard)out.push(T('护卫，敌人须先攻击它。','Guard. Blocks normal attacks.'));
    if(c.upper_host)out.push(T('花 1 电连接 ESP32 主控，攻击 +1。','1 power links an ESP32 ally for +1 ATK.'));
    if(c.effect==='support')out.push(T(c.amount+' 电从弃牌堆召回厚壳工控。','Spend '+c.amount+' power to revive Tough.'));
    if(c.effect==='knob')out.push(T(c.amount+' 电强化队友，本回合攻击 +1。',c.amount+' power for +1 ATK this turn.'));
    if(c.effect==='play_draw')out.push(T('入场时抽 1 张牌。','Draw one card when deployed.'));
    if(c.effect==='play_damage')out.push(T('入场时对敌方主控造成 '+(c.effect_amount||c.amount||1)+' 点伤害。','Deal '+(c.effect_amount||c.amount||1)+' on entry.'));
    if(c.effect==='play_heal')out.push(T('入场时核心恢复 '+(c.effect_amount||3)+' 点生命。','Heal your core for '+(c.effect_amount||3)+' on entry.'));
    if(!out.length)out.push(T('同系主控相邻，耐久 +1。','Adjacent matching units gain 1 HP.'));
    return out.join(' ');
  }
  function info(){
    boardMat();
    const u=s.info.unit,gear=s.page-2;
    const id=gear>=0?u.attachments[gear]:s.info.id,c=cards[id],col=tint(c);
    head(cardName(id),(c.rid?c.rid+'    ':'')+(s.page+1)+' / '+P.detailPages(),col);
    frame(7,29,108,112,0x142f38,col,6);
    picture(c,12,35,98,77);badge(12,33,c.cost);
    center(kind(c)+(c.star?'   '+'★'.repeat(c.star):''),61,119,13,col,100,1);
    if(gear>=0){
      const meta=u.attachment_meta[gear];
      fit(T('宿主  ','On  ')+cardName(u.card_id),124,31,14,lemon,185,0,1);
      wrap(description(c),124,54,188,4,12,white,16);
      fit(meta?.severed?T('已断开','Severed'):!meta?.ready?T('下回合增加攻击','ATK starts next turn'):T('已生效','Active'),124,124,13,meta?.severed?red:mint,184);
    }else if(s.page===0){
      const stats=c.kind==='main'?T('攻 ','ATK ')+(u?s.g.strikePreview(u.seat,u):c.attack)+'    '+T('耐 ','HP ')+(u?u.durability:c.durability):
        T('费用 ','Cost ')+c.cost+T(' 电',' power');
      txt(stats,124,31,14,lemon,185,0,1);
      wrap(description(c),124,54,188,4,12,white,16);
      if(u)fit(effect(c,u),124,124,13,mint,184);
      else fit(c.official_product_name_en||c.official_name||kind(c),124,124,12,muted,186);
    }else{
      let lines=[];
      if(c.kind==='main'){
        const base=({stick:'Hat + Chain',core:'Module + Chain',atom:'Base + Unit'})[c.host_family]||'Chain';
        const series=k=>k.series_key||k.cost_line||'other';
        const partner=PulseMatch.editable.find(k=>k.kind==='main'&&k!==c&&series(k)===series(c));
        if(u){
          const atk=s.g.strikePreview(u.seat,u);
          lines.push(T('攻击 ','ATK ')+atk+'   '+T('耐久 ','HP ')+u.durability+'/'+(c.durability+u.line_durability));
          const badges=[];
          if(C.hasGuard(cards,u))badges.push(T('护卫','Guard'));
          if(C.bypassGuard(cards,u))badges.push(T('穿透','Bypass'));
          if(u.line_durability)badges.push(T('相邻耐久 +1','Line HP +1'));
          if(u.temp_attack)badges.push(T('强化 +','Boost +')+u.temp_attack);
          if(atk!==c.attack&&!badges.length)badges.push(T('攻击加成 +','ATK bonus +')+(atk-c.attack));
          lines.push(badges.length?badges.join(' · '):effect(c,u));
        }else lines.push(c.official_product_name_en||kind(c));
        lines.push(T('接口  ','Ports  ')+base);
        if(c.next_template_id){
          const cost=Math.max(1,cards[c.next_template_id].cost-c.cost);
          lines.push(T('升星  ','Next  ')+cardName(c.next_template_id)+'  '+cost+T(' 电','P'));
        }else if(c.prev_template_id)lines.push(T('上一级  ','From  ')+cardName(c.prev_template_id));
        else if(c.host_family==='atom')lines.push(T('转接座可扩展 Chain','Bridge enables Chain'));
        else if(!partner)lines.push(T('没有下一星级','No further upgrades'));
        if(u?.attachments.length)lines.push(T('配件 '+u.attachments.length+' 件，按 C 查看',u.attachments.length+' gear · C for details'));
        else if(partner)lines.push(T('同系  ','Pair  ')+cardName(partner.template_id)+T('  耐 +1','  HP +1'));
      }else if(c.kind==='attachment'){
        lines.push(c.official_product_name_en||kind(c));
        const mounts={hat:T('Stick 的帽子口','Stick Hat slot'),module:T('Core 的模块口','Core Module slot'),
          chain:T('Chain 口，Atom 需转接座','Chain. Atom needs a bridge.'),unit:T('Atom 的 Unit 口','Atom Unit slot'),base:T('Atom 的底座口','Atom base slot')};
        lines.push(mounts[c.mount_class]||T('装在己方主控上','Mount on an allied unit'));
        const host=PulseMatch.editable.find(k=>k.kind==='main'&&!C.Game.prototype.attachmentRejection.call(
          {cards},{card_id:k.template_id,attachments:[]},c));
        if(host)lines.push(T('可装在  ','Fits  ')+cardName(host.template_id));
        if(c.next_template_id)lines.push(T('升星  ','Upgrade  ')+cardName(c.next_template_id));
        else if(c.prev_template_id)lines.push(T('上一级  ','From  ')+cardName(c.prev_template_id));
      }else {
        const aim=({overclock:T('一台己方主控','One allied unit'),mend:T('一台己方主控','One allied unit'),
          damage_all:T('全部敌方主控','All enemy units'),heal_base:T('己方核心','Your core')})[c.effect]||
          (['damage','seize','execute','bounce','freeze'].includes(c.effect)?T('一台敌方主控','One enemy unit'):T('自动生效','Automatic'));
        lines.push(T('目标  ','Target  ')+aim);
        lines.push(T('技能不受护卫限制。','Skills ignore guards.'));
        lines.push(T('目标不合法时不会扣电或消耗卡牌。','An invalid target never spends a card or power.'));
      }
      let y=31;
      for(const l of lines){
        const available=Math.floor((145-y)/16);
        if(available<1)break;
        if(c.kind==='main'){fit(l,124,y,12,y===31?lemon:white,186,0,y===31,11);y+=22;}
        else y=wrap(l,124,y,186,available,12,y===31?lemon:white,16)+4;
      }
    }
    footer(T('Z/C 翻页      OK 或 Esc 返回','Z/C Page      OK / Esc Back'));
  }
  function wire(){
    boardMat();head(T('无线对战','Wireless duel'),s.band<=4?'Sub-GHz + NFC':'LoRa · SX1262');
    frame(10,29,300,30,slate,rim,6);
    chevron(25,44,-1,mint);chevron(295,44,1,mint);
    center(bands[s.band]+' MHz',160,36,14,white,248,1);
    for(let i=0;i<2;i++){
      const active=s.role===i,x=10+i*154;
      box(x,66,146,27,active?mint:slate,5);
      center(i?T('加入房间','Join room'):T('创建房间','Host game'),x+73,72,14,active?ink:white,136,active);
    }
    const deck=s.wireDeck?T('自选 P','Custom P')+s.wireDeck+' · '+s.decks[s.wireDeck-1].length:T('随机 30 张','Random 30');
    fit('D  '+deck+T('       N  编辑牌组','       N  Edit decks'),160,100,13,white,307,1,1);
    fit(T('关机装板，接好天线，选择当地允许的频率','Power off to fit Cap. Use a permitted band.'),160,123,12,lemon,310,1);
    footer(T('Z/C 频率   F/X 角色   OK 确认   Esc 返回','Z/C Band   F/X Role   OK Select   Esc Back'));
  }
  function roomCode(){
    const join=s.screen==='room';
    boardMat();head(join?T('输入房间号','Room code'):s.role?T('加入房间','Join room'):T('创建房间','Host game'),s.band<5?'CC1101':'LoRa-1262');
    if(s.radio==='error'&&!join){hardwareError(false);return;}
    center(bands[s.band]+' MHz',160,29,12,muted);
    for(let i=0;i<4;i++){
      const x=65+i*49;
      frame(x,50,43,48,slate,join&&s.room.length===i?lemon:mint,5);
      center(s.room[i]||'–',x+21,56,29,s.room[i]?white:muted,0,1);
    }
    if(join){
      center(T('请输入对方屏幕上的四位数字','Type the four digits from the host'),160,113,13,white);
      footer(T('退格 删除    OK 加入    Esc 返回','Backspace Delete    OK Join    Esc Back'));
      return;
    }
    let prompt=s.radio==='starting'?T('启动无线模块','Starting radio'):
      s.peer?.phase==='mismatch'?(s.peer.hostCustom?T('请返回，按 D 选自选牌组','Go back. Press D for custom decks'):T('请返回，按 D 选随机牌组','Go back. Press D for random decks')):
      s.peer?.stalled?T('未收到回应，按 R 重试','No reply. Press R to retry'):
      s.peer?.versionWarning?T('请在两台设备上安装相同版本','Use the same version on both units'):
      s.peer?.phase==='listen'?T('请对方加入这个房间','Enter this code on the other device'):
      T('正在同步牌组','Syncing decks');
    center(prompt,160,107,13,white,309,1);
    const dot=Math.floor(s.now/360)%5;
    for(let i=0;i<5;i++)light(132+i*14,135,i===dot?mint:rim,i===dot?3:2);
    footer(T('Esc 取消配对','Esc Cancel pairing'));
  }
  function hardwareError(nfc){
    const detail=nfc?s.nfcError:s.radioError;
    center(nfc?T('读卡器未就绪','NFC not ready'):T('无线模块未就绪','Radio not ready'),160,35,16,red,305,1);
    center(T('关机后检查扩展板，再开机重试','Power off before checking the Cap.'),160,61,12,white,308);
    wrap(detail,14,86,295,3,12,muted,15);
    footer(T('OK 重试      Esc 返回','OK Retry      Esc Back'));
  }
  function bind(){
    const c=cards[s.bindId];
    boardMat();head(T('本机绑定','Local binding'),'ST25R3916');
    if(s.nfc==='error'){hardwareError(true);return;}
    frame(8,30,108,109,0x112d37,tint(c),7);
    picture(c,14,36,96,78);
    fit(cardName(s.bindId),62,119,13,tint(c),98,1,1);
    fit(s.nfc==='ok'?T('请贴空白 NFC 卡','Tap a blank tag'):T('正在启动…','Starting…'),127,37,15,mint,184,0,1);
    wrap(T('只在这台掌机上记住对应关系。确认后即可用它组牌、出牌。','Use a blank Type 2 tag to build decks and play this card on this device.'),127,65,181,5,12,white,16);
    footer(T('不会写入卡片      Esc 取消','Read only     Esc Cancel'));
  }
  function scan(){
    boardMat();head(T('实体卡识别','Tap a card'),'ST25R3916');
    if(s.nfc==='error'){hardwareError(true);return;}
    art('card-back',26,35,69,94,-9,255);waves(105,81,mint);
    fit(s.nfc==='ok'?T('请贴近读卡器','Ready to scan'):T('正在启动…','Starting…'),134,45,16,mint,180,0,1);
    wrap(T('识别网页版游戏卡和身份卡。空白卡可在图鉴按 B 绑定。','Tap a PULSE tag. For blank tags, press B in Card index.'),134,65,176,4,12,white,15);
    if(s.player)fit(s.player,134,122,12,lemon,176);
    footer(T('只读模式    N 关闭    Esc 返回','Read only     N Off     Esc Back'));
  }
  function help(){
    const pages=[
      [T('把对手的核心降到 0','Bring the rival core to 0'),
       T('双方各有 30 点生命。每回合补满供电，上限加 1，最多 10。打出主控后，等到下个回合再攻击。','Both cores start at 30 HP. Power refills each turn and capacity rises to 10. New units attack next turn.'),
       T('先试「训练模式」里的新手教学。','Try Training for a fixed opening.')],
      [T('选择卡牌与目标','Cards and targets'),
       T('F/X 切换敌方、己方和手牌。Z/C 选牌，OK 打出手牌或让主控行动。选目标后再按 OK。按 Esc 取消。','F/X switches rows. Z/C moves the cursor. OK plays a card or acts with a unit. Pick a target and press OK. Esc cancels.'),
       T('按 P 选部署位置，按 6 查看详情。','P positions a unit. 6 opens details.')],
      [T('看懂战场','Read the board'),
       T('黄字是攻击，绿字是耐久。亮点表示可以攻击。紫色标记代表护卫，普通攻击要先解决护卫。技能可绕过护卫。','Gold is ATK, green is HP. A lit dot means ready. Purple marks a guard. Attack guards first. Skills can bypass them.'),
       T('7 结束回合，8 暂停。长按 Esc 退出。','7 ends a turn. 8 opens menu. Hold Esc to quit.')],
      [T('装配、升星与组牌','Gear, upgrades and decks'),
       T('选中配件，再选择兼容主控。配件的攻击加成下回合生效。手里有高一星的牌时，可补差价升星。','Select gear and a compatible ally. ATK bonuses start next turn. Play the next star to upgrade for the price difference.'),
       T('双人自组牌按选择顺序发牌。R 重置。','Custom decks play in order. R resets both.')],
      [T('用 NFC 出牌','Tap to play'),
       T('装好 Cap CC1101 后按 N。用网页版写好的游戏卡刷卡，必须在手里且供电足够。需要目标时再按 OK 选定。','Fit Cap CC1101 and press N. Tap a PULSE card in your hand. Normal costs apply. Confirm targets with OK. Lift the card between taps.'),
       T('读卡不会写入卡片。再按 N 关闭。','Read only. Press N again to stop.')],
      [T('两台设备开一局','Pair two devices'),
       T('两台设备装同款扩展板并接好天线。选同一频率，一台创建房间，另一台输入四位房间号。信号中断时按 R 重试。','Match Cap type and band. Attach antennas. Host on one device, then enter its four digits on the other. Press R to retry.'),
       T('CC1101 用 Sub-GHz。LoRa 需 1262。','CC1101 uses FSK. LoRa needs SX1262.')],
      [T('带上自己的牌组','Bring your own deck'),
       T('无线对战按 D 切换随机和自选，双方要选同一模式。按 N 编辑，B 清空，再按 N 逐张刷卡。也可用 OK 加入技能，按 8 选用。','D switches random or custom. Match modes. N edits, B clears, N again scans. OK adds skills. 8 uses the deck.'),
       T('每副 8–12 张，不重复，至少 4 张主控。','8–12 unique cards with 4+ units per deck.')],
      [T('绑定空白卡','Bind a blank NFC tag'),
       T('图鉴选中一张牌，按 B，贴近一张空白的 Type 2 卡并确认。主控、配件和技能均可绑定。再按 B 可改绑或解除。','Choose a card in Card index, press B, tap a blank Type 2 tag and confirm. Works for units, gear and skills. B manages it.'),
       T('只在本机生效，不会写入卡片。','Saved on this device. The tag stays blank.')]
    ];
    const [name,body,note]=pages[s.page];
    boardMat();head(T('玩法指南','Field guide'),(s.page+1)+' / '+pages.length);
    txt(name,11,31,15,mint,300,0,1);
    wrap(body,11,55,298,4,12,white,17);
    fit(note,11,128,12,lemon,298);
    footer(T('Z/C 翻页      L 切换语言      Esc 返回','Z/C Pages     L Language     Esc Back'));
  }
  function log(){
    boardMat();const g=s.g,j=me();
    head(T('对战记录','Battle log'),s.mode==='solo'||s.peer?'#'+s.seed:title(s.mode));
    const side=(p)=>g.hands[p].length+'/'+g.decks[p].length+'/'+g.graves[p].length;
    fit(T('手 / 库 / 弃  我 ','Hand/Deck/Out   You ')+side(j)+T('   敌 ','   Foe ')+side(1-j),9,28,12,lemon,302);
    if(!s.logs.length)center(T('等待第一步行动','No moves yet'),160,85,13,muted);
    s.logs.slice(s.logPos,s.logPos+6).forEach((t,i)=>{
      txt(s.logCount-i-s.logPos,9,48+i*16,12,muted);
      txt(P.describe(t),35,48+i*16,12,i===0?mint:white,279);
    });
    footer(T('F/X 滚动     Esc 返回','F/X Scroll     Esc Back'));
  }
  function handoff(){
    gradient(0x10343b,ink);
    art('card-back',26,22,83,119,-9,255);
    const who='P'+(s.g.seat+1);
    center(who,211,31,30,mint,0,1);
    center(T('请交给下一位玩家','Pass the device'),211,76,15,white,196,1);
    center(T('手牌已隐藏','Cards are hidden'),211,103,13,muted,180);
    footer(T('接手后按 OK 查看手牌','Press OK to reveal your hand'),lemon);
  }
  function result(){
    const g=s.g,winner=g.winner;
    const win=winner===me();
    const label=winner==='draw'?T('平局','Draw'):hotseat()?'P'+(winner+1)+T(' 获胜',' wins'):win?T('对决胜利','Victory'):T('核心失守','Defeat');
    const col=winner==='draw'?lemon:win||hotseat()?mint:red;
    gradient(0x13353c,ink);traces(15,40);traces(304,89,-1);
    center(label,160,14,24,col,260,1);
    center(g.bases[0]+'   /   '+g.bases[1],160,49,20,white,0,1);
    center(T('第 ','Turn ')+Math.max(...g.turns_started)+T(' 回合',''),160,78,12,muted);
    const options=menuItems();
    options.forEach(([text],i)=>{
      const x=options.length===1?95:24+i*141,chosen=i===s.menu;
      box(x,106,130,28,chosen?col:slate,6);
      center(text,x+65,113,14,chosen?ink:white,123,1);
    });
    footer(s.peer?.pending?status():T('OK 确认     Esc 返回大厅','OK Select     Esc Home'));
  }
  function draw(){
    const scenes={home,practice:menu,local:menu,pause:menu,board,help,info,log,catalog:book,builder:book,
      wire,room:roomCode,pair:roomCode,scan,bind,handoff,result};
    if(s.screen==='disconnected'){
      boardMat();head(T('无线对战','Wireless'));
      center(s.peer?.fault?T('双方牌局不一致','Out of sync'):T('对方已离开','Opponent left'),160,60,18,red,298,1);
      center(T('请重新创建房间','Create a new room to play again'),160,97,13,white,300);
      footer(T('OK 返回','OK Back'));
    }else scenes[s.screen]();
    if(s.dialog)modal();
    if(s.toast){
      const col=s.toast.good?mint:lemon;
      const w=Math.min(314,Math.max(88,measure(s.toast.text,12,1)+22));
      const y=s.screen==='board'?0:142;
      frame(Math.floor((320-w)/2),y,w,22,ink,col,5);
      center(s.toast.text,160,y+4,12,col,w-12,1);
    }
  }
  P.draw=draw;P.icon=icon;
})(Pulse);
