/* 챗봇 서버가 읽을 자료(assets/chat.json)를 index.html 에서 뽑음. 글이나 인터랙션을 고친 뒤 실행: node tools/build-chat.js */
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'..');
const L=fs.readFileSync(path.join(root,'index.html'),'utf8').split('\n');
const val=n=>{const i=L.findIndex(l=>l.startsWith('const '+n+'='));if(i<0)throw Error(n+' 없음');
 let e=i;while(!/;\s*$/.test(L[e]))e++;return (0,eval)('('+L.slice(i,e+1).join('\n').replace('const '+n+'=','').replace(/;\s*$/,'')+')')};
const MO=val('MO'),posts=[...val('ART'),...val('BRUNCH')];
const out={rule:val('CHAT_RULE'),motion:Object.entries(MO).map(([k,v])=>k+': '+v[0]),
 posts:posts.map(a=>({id:a.id,t:a.t+' '+a.tags.join(' '),l:a.id+': '+a.t+' ('+a.tags.join(',')+')',x:[a.sum,...a.secs.map(x=>(x.h||'')+'\n'+x.b),a.end||''].join('\n').replace(/!\[[^\n]*/g,'').replace(/https?:\/\/\S+/g,'').replace(/==|\*\*/g,'')}))};
fs.writeFileSync(path.join(root,'assets/chat.json'),JSON.stringify(out));
console.log('인터랙션 '+out.motion.length+', 글 '+out.posts.length);
