const S=require('./shade.js'), fs=require('fs');
const [part, parts, outf] = [+process.argv[2], +process.argv[3], process.argv[4]];
const B=S.decodeBuildings(JSON.parse(fs.readFileSync(process.env.SUN_DATA + '/buildings.json')));
const T=S.decodeTrees(JSON.parse(fs.readFileSync(process.env.SUN_DATA + '/trees.json')));
const out={}; const code={'Full sun':'S','Part shade':'P','Full shade':'H'};
T.forEach((t,i)=>{ if(i%parts!==part) return; const r=S.analyze(t.x,t.y,B,T,{trunk:true});
  let c=code[r.rating.label]; if(c==='P' && r.open<3) c='D';
  out[t.id]=[c, +r.open.toFixed(1), +r.filt.toFixed(1), +r.bsun.toFixed(1)]; });
fs.writeFileSync(outf, JSON.stringify(out));
