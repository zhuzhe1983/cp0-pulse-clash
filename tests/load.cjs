const path=require('node:path');
for(const f of ['utf8','web/data','web/engine','web/readers','web/nfc','match','link'])
  require(path.resolve(__dirname,'../game/'+f+'.js'));
module.exports={M:PulseMatch,L:PulseLink};
