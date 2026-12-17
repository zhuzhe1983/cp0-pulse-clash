// Generate a deterministic UI test script with the unmodified web AI.
const {M}=require('./load.cjs');
const rids=process.argv.slice(3),deck=rids.map(r=>M.byRid[r].template_id);
let g=M.create(deck.length?'custom':'link',Number(process.argv[2]),[deck,deck]);
const start=M.digest(g),moves=[];
while(g.winner==null){
  if(moves.length>=500)throw Error('game did not end');
  const command=M.plan(g);
  const next=M.attempt(g,command);
  if(!next.ok)throw Error(JSON.stringify(command));
  moves.push({seat:g.seat,command,after:M.digest(next.game)});
  g=next.game;
}
console.log(JSON.stringify({start,moves,winner:g.winner}));
