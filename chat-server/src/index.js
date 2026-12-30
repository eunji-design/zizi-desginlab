/* zizi 챗봇 서버 (Cloudflare Worker, 무료 플랜).
   POST /      대화 → 답을 글자 그대로 흘려보냄
   POST /mail  문의 메일 → Resend 로 발송
   연결: AI(Workers AI), KV(하루 사용 횟수). 비밀 값 3개는 .dev.vars.example 참고 */
const MODEL='@cf/google/gemma-4-26b-a4b-it',ORIGIN='https://eunji-design.github.io',DATA=ORIGIN+'/zizi-designlab/assets/chat.json';
const DAY_CHAT=20,DAY_MAIL=3;
const H={'access-control-allow-origin':ORIGIN,'access-control-allow-headers':'content-type','access-control-allow-methods':'POST','vary':'origin'};
const say=(s,t='')=>new Response(t,{status:s,headers:H});

export const chatPick=(q,docs,n)=>{const G=t=>{const o=new Set();(t.toLowerCase().match(/[0-9a-z]+|[가-힣]+/g)||[]).forEach(w=>{if(/[a-z0-9]/.test(w))o.add(w);else for(let i=0;i<w.length-1;i++)o.add(w.slice(i,i+2))});return o};
 const Q=[...G(q)],S=docs.map(d=>[G(d.t),G(d.x)]),I=Q.map(g=>Math.log((docs.length+1)/(S.filter(s=>s[1].has(g)).length+1)));
 return docs.map((d,k)=>[d,Q.reduce((v,g,i)=>v+I[i]*(S[k][0].has(g)?2.5:S[k][1].has(g)?1:0),0)]).filter(x=>x[1]>3).sort((a,b)=>b[1]-a[1]).slice(0,n).map(x=>x[0])};

/* 구글 시트에서 '켬'인 줄만 읽음. 5분마다 새로 읽으므로 시트를 고치면 곧 반영됨. 못 읽으면 시트 없이 답함 */
export const csv=t=>{const R=[[]];let c='',q=false;for(let i=0;i<t.length;i++){const h=t[i];if(q){if(h=='"'){if(t[i+1]=='"'){c+='"';i++}else q=false}else c+=h}else if(h=='"')q=true;else if(h==','){R[R.length-1].push(c);c=''}else if(h=='\n'){R[R.length-1].push(c);c='';R.push([])}else if(h!='\r')c+=h}R[R.length-1].push(c);return R};
export const chatSheet=(s,q)=>{const F=s.refs.map(x=>({t:x[0]+' '+x[1],x:x[2],n:x[0],u:x[3]}));return (s.rules.length?'\n\n[말투와 규칙]\n'+s.rules.map(x=>'- '+x[0]+': '+x[1]).join('\n'):'')+(s.faq.length?'\n\n[자주 묻는 질문]\n'+s.faq.map(x=>'질문: '+x[0]+'\n답: '+x[1]).join('\n'):'')+chatPick(q,F,2).map(x=>'\n\n[참고 자료] '+x.n+'\n'+x.x.slice(0,1500)).join('')};
const tab=async(env,n)=>{try{const r=await fetch('https://docs.google.com/spreadsheets/d/'+env.SHEET_ID+'/gviz/tq?tqx=out:csv&headers=1&sheet='+encodeURIComponent(n),{cf:{cacheTtl:300,cacheEverything:true}});
 if(!r.ok||!/csv/.test(r.headers.get('content-type')||''))return[];return csv(await r.text()).slice(1).map(x=>x.map(y=>y.trim())).filter(x=>x[0]=='켬')}catch(e){return[]}};
const sheet=async env=>{const [a,b,c]=await Promise.all(['말투와 규칙','자주 묻는 질문','참고 자료'].map(n=>tab(env,n)));
 return{rules:a.filter(x=>x[2]).map(x=>[x[1],x[2]]),faq:b.filter(x=>x[1]&&x[2]).map(x=>[x[1],x[2]]),refs:c.filter(x=>x[4]).map(x=>[x[2]||x[1],x[3]||'',x[4],x[1]])}};

/* 한 사람이 하루에 쓴 횟수. 주소(IP)는 그대로 두지 않고 알아볼 수 없게 바꿔서 하루만 보관 */
const over=async(req,env,kind,max)=>{const ip=req.headers.get('cf-connecting-ip')||'',day=new Date().toISOString().slice(0,10);
 const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(env.RESEND_KEY+day+ip)),k=kind+':'+[...new Uint8Array(h)].slice(0,12).map(b=>b.toString(16).padStart(2,'0')).join('');
 const n=+(await env.KV.get(k)||0);if(n>=max)return true;await env.KV.put(k,String(n+1),{expirationTtl:86400});return false};

const chat=async(req,env)=>{
 let ms;try{ms=(await req.json()).messages}catch(e){return say(400)}
 if(!Array.isArray(ms)||!ms.length||ms.length>8||ms.some(m=>!m||!/^(user|assistant)$/.test(m.role)||typeof m.content!='string'||m.content.length>1500)||ms[ms.length-1].role!='user'||ms.some(m=>m.role=='user'&&m.content.length>200))return say(400);
 if(await over(req,env,'c',DAY_CHAT))return say(429);
 const r=await fetch(DATA,{cf:{cacheTtl:600,cacheEverything:true}});if(!r.ok)return say(503);const d=await r.json();
 const q=ms.filter(m=>m.role=='user').slice(-2).map(m=>m.content).join(' ');
 const system=d.rule+chatSheet(await sheet(env),q)+'\n\n[인터랙션]\n'+d.motion.join('\n')+'\n\n[글]\n'+d.posts.map(p=>p.l).join('\n')+chatPick(q,d.posts,2).map(p=>'\n\n[관련 글 내용] '+p.id+'\n'+p.x.slice(0,1800)).join('');
 let s;try{s=await env.AI.run(MODEL,{messages:[{role:'system',content:system},...ms.map(m=>({role:m.role,content:m.content}))],stream:true,max_completion_tokens:500,temperature:.4,chat_template_kwargs:{enable_thinking:false}})}
 catch(e){return say(/neuron|alloc|limit|429|4006/i.test(String(e&&e.message))?429:503)}
 let buf='';const dc=new TextDecoder(),en=new TextEncoder();
 const line=(l,c)=>{if(!l.startsWith('data:'))return;const v=l.slice(5).trim();if(!v||v=='[DONE]')return;try{const j=JSON.parse(v),t=j.choices?.[0]?.delta?.content??j.response;if(t)c.enqueue(en.encode(t))}catch(e){}};
 return new Response(s.pipeThrough(new TransformStream({transform(b,c){buf+=dc.decode(b,{stream:true});const a=buf.split('\n');buf=a.pop();a.forEach(l=>line(l,c))},flush(c){line(buf,c)}})),{headers:{...H,'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}})};

const KIND={외주:'외주 문의',협업:'협업 제안',단순:'단순 문의'},F={외주:[['작업 내용','work'],['희망 일정','when'],['예산','cost']],협업:[['소속이나 하는 일','team'],['제안 내용','work']],단순:[['문의 내용','work']]};
const mail=async(req,env)=>{
 let v;try{v=await req.json()}catch(e){return say(400)}
 const g=(k,n)=>typeof v[k]=='string'?v[k].trim().slice(0,n):'',name=g('name',80).replace(/[\r\n]+/g,' '),from=g('mail',80),work=g('work',1000);
 if(!Object.hasOwn(KIND,v.kind)||!name||!work||!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(from))return say(400);
 if(await over(req,env,'m',DAY_MAIL))return say(429);
 const text='안녕하세요, '+name+'입니다.\nzizi를 보고 '+KIND[v.kind]+'로 연락드려요.\n\n'+F[v.kind].map(([l,k])=>[l,k=='work'?work:g(k,80)]).filter(x=>x[1]).map(x=>x.join('\n')).join('\n\n')+'\n\n답장은 '+from+'로 부탁드려요.\n감사합니다.';
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:'Bearer '+env.RESEND_KEY,'content-type':'application/json'},body:JSON.stringify({from:'zizi <onboarding@resend.dev>',to:[env.MAIL_TO],reply_to:from,subject:'[zizi '+KIND[v.kind]+'] '+name,text})});
 return say(r.ok?200:502)};

export default{async fetch(req,env){
 if(req.method=='OPTIONS')return say(204,null);
 if(req.method!='POST')return say(405);
 if(req.headers.get('origin')!=ORIGIN)return say(403);
 const p=new URL(req.url).pathname.replace(/\/+$/,'');
 return p==''?chat(req,env):p=='/mail'?mail(req,env):say(404)}};
