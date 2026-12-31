/* 콘텐츠 정적 페이지 생성기
   index.html 을 고친 뒤 실행: node tools/build-content.js   (playwright 필요)
   content/index.html, content/<슬러그>/index.html, sitemap.xml 과
   인터랙션 페이지 motion/<이름>/, 영어 페이지 en/, en/motion/<이름>/ 을 만든다.
   index.html 말고는 모두 CSS·JS·아이콘을 assets/ 로 빼서 같이 쓴다. */
const fs=require('fs'),path=require('path'),http=require('http'),{chromium}=require('playwright');
const DIR=path.resolve(__dirname,'..'),SITE='https://eunji-design.github.io/zizi-designlab/',BASE='/zizi-designlab/',NAME='zizi Design Lab';
const src=fs.readFileSync(path.join(DIR,'index.html'),'utf8');
const esc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const plain=t=>t.replace(/\*\*|==/g,'').replace(/\s+/g,' ').trim();
/* 검색 결과 설명: 160자 안에서 문장 단위로 자름 */
const desc=t=>{let o='';for(const x of plain(t).match(/[^.?!]+[.?!]+["”]?\s*|.+$/g))if((o+x).trim().length<=160||!o)o+=x;else break;return o.trim()};
const sub=(s,a,b)=>{const n=typeof a=='string'?s.split(a).length-1:(s.match(new RegExp(a.source,a.flags+'g'))||[]).length;if(n!=1)throw Error(n+' matches: '+a);return s.replace(a,()=>b)};
const meta=(s,k,v)=>sub(s,new RegExp('<meta (?:name|property)="'+k+'" content="[^"]*">'),'<meta '+(/^(og|article):/.test(k)?'property':'name')+'="'+k+'" content="'+esc(v)+'">');
const ALT_RE=/<link rel="alternate" hreflang="ko"[^\n]*\n/;
const alt=(ko,en)=>'<link rel="alternate" hreflang="ko" href="'+ko+'"><link rel="alternate" hreflang="en" href="'+en+'"><link rel="alternate" hreflang="x-default" href="'+en+'">\n';
const page=(o)=>{let s=src;
 s=sub(s,ALT_RE,o.alt||''); /* 글은 한국어만 있음 */
 s=sub(s,/<title>[^<]*<\/title>/,'<title>'+esc(o.title)+'</title>');
 for(const k of['description','og:description','twitter:description'])s=meta(s,k,o.desc);
 for(const k of['og:title','twitter:title'])s=meta(s,k,o.og||o.title);
 s=meta(s,'keywords',o.keywords);s=meta(s,'og:url',o.url);
 s=sub(s,/<link rel="canonical" href="[^"]*">/,'<link rel="canonical" href="'+o.url+'">');
 if(o.img){s=meta(s,'og:type','article');for(const k of['og:image','twitter:image'])s=meta(s,k,o.img.url);s=meta(s,'og:image:width',o.img.w);s=meta(s,'og:image:height',o.img.h);s=meta(s,'og:image:alt',o.img.alt)}
 else if(o.head)s=meta(s,'og:type','article');
 s=sub(s,/<script type="application\/ld\+json">.*?<\/script>/,(o.head||'')+'<script type="application/ld+json">'+JSON.stringify(o.ld).replace(/</g,'\\u003c')+'</script>');
 s=sub(s,/<h1 class="sr">(.*?)<\/h1>/,'<p class="sr">'+NAME+'</p>');
 s=sub(s,'id="tabI" href="./"','id="tabI" href="'+BASE+'"');s=sub(s,'id="tabC" href="content/"','id="tabC" href="'+BASE+'content/"');s=sub(s,'id="tabP" href="prompt/"','id="tabP" href="'+BASE+'prompt/"');s=sub(s,'<a href="content/" class="aback"','<a href="'+BASE+'content/" class="aback"');
 return s};
/* 영어 페이지의 화면 문구 */
const ENHTML=[['aria-label="zizi 메인으로"','aria-label="zizi home"'],['aria-label="라이트·다크 모드 전환"','aria-label="Switch light and dark mode"'],['id="sch" aria-label="검색"','id="sch" aria-label="Search"'],
 ['aria-label="메뉴"','aria-label="Menu"'],['>인터랙션</a>','>Interactions</a>'],['>콘텐츠</a>',' hreflang="ko">Articles (Korean)</a>'],['id="chips" role="group" aria-label="종류"','id="chips" role="group" aria-label="Type"'],
 ['>프롬프트</a>','>Prompts</a>'],['id="smain" aria-label="검색"','id="smain" aria-label="Search"'],
 [/전체 보기<\/a>\s*(?=<\/header>)/,'View all</a>\n  '],['aria-label="JSON 스펙"','aria-label="JSON spec"'],
 ['파란 배경의 motion 값만 구현에 쓰고, 나머지는 참고용이에요. <br class="mbr">코드를 누르면 바로 고칠 수 있고, 고친 그대로 복사돼요.','Use the motion values on the blue background to build it. The rest is for reference. Click the code to edit it, then copy it as edited.'],
 ['움직임만 담긴 코드예요. <br class="mbr">클래스 이름을 원하는 요소에 붙여서 쓰세요.','Motion only. Add the class names to your own elements.'],
 ['반복은 줄이고, <br class="mbr">사용자 문제 해결에 집중하기 위한 디자인 실험실','Less repetition, <br class="mbr">more focus on solving user problems'],
 ['aria-label="이메일 주소 복사"','aria-label="Copy email address"'],['@gmail.com</button></div>','@gmail.com</button><i aria-hidden="true"></i><a class="m" id="lang" href="./" hreflang="ko" lang="ko">한국어</a></div>'],['<span>복사 완료</span>','<span>Copied</span>']];
/* 공용 파일을 쓰는 가벼운 페이지. 주소 뒤에 내용으로 만든 버전을 붙여, 배포 직후 새 화면에 저장된 옛 CSS·JS 가 섞이지 않게 함 */
const ver=t=>require('crypto').createHash('sha256').update(t).digest('hex').slice(0,8);
const slim=(s,o)=>{const css=src.match(/<style>\n?([\s\S]*?)<\/style>/),js=src.match(/<script>\n(\{[\s\S]*?)<\/script>\n<\/body>/);
 s=sub(s,css[0],'<link rel="stylesheet" href="'+BASE+'assets/app.css?v='+ver(css[1])+'">');s=sub(s,js[0],'<script src="'+BASE+'assets/app.js?v='+ver(js[1])+'"></script>\n</body>');
 for(const[f,r]of ICONS)s=sub(s,r,'href="'+BASE+'assets/'+f+'"');
 if(o.en){s=sub(s,'<html lang="ko">','<html lang="en">');s=meta(s,'og:locale','en_US');s=meta(s,'og:image:alt','zizi logo character with the word zizi');s=sub(s,/<meta name="claude:search"[^>]*>\n/,'');for(const[a,b]of ENHTML)s=sub(s,a,b);s=sub(s,'id="tabI" href="'+BASE+'"','id="tabI" href="'+BASE+'en/"')}
 s=sub(s,'<a href="./" class="solo-back"','<a href="'+BASE+(o.en?'en/':'')+'" class="solo-back"');if(o.en)s=sub(s,'id="lang" href="./"','id="lang" href="'+o.other+'"');
 return[s,css[1],js[1]]};
const ICONS=[['icon.svg',/href="data:image\/svg\+xml;base64,[^"]*"/],['icon-32.png',/(?<=sizes="32x32" )href="data:image\/png;base64,[^"]*"/],['apple-touch-icon.png',/(?<=rel="apple-touch-icon" )href="data:image\/png;base64,[^"]*"/]];
const read=f=>{try{return fs.readFileSync(path.join(DIR,f),'utf8')}catch(e){return ''}};
const fill=(s,open,html)=>sub(s,open,open.replace(/(<\/\w+>)$/,m=>html+m));
const write=(f,t)=>{f=path.join(DIR,f);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,t)};
(async()=>{
 const srv=http.createServer((q,r)=>{const u=decodeURI(q.url.split('?')[0]).replace(BASE,'/');
  /* 아직 만들지 않은 content/ 주소도 원본 index.html 로 그린다 */
  const f=/^\/((content|prompt)\/.*)?$/.test(u)?'index.html':u;fs.readFile(path.join(DIR,f),(e,b)=>{r.writeHead(e?404:200,{'content-type':/\.jpg$/.test(f)?'image/jpeg':/\.png$/.test(f)?'image/png':'text/html'});r.end(b||'')})}).listen(0,'127.0.0.1');
 await new Promise(r=>srv.on('listening',r));
 const at='http://127.0.0.1:'+srv.address().port+BASE,b=await chromium.launch(),p=await b.newPage();
 await p.route(u=>!u.href.startsWith(at),r=>r.abort());
 await p.addInitScript(()=>{window.zzStatic=true}); /* 목록 날짜를 'N일 전' 대신 날짜로 */
 const html=(...ids)=>p.evaluate(x=>x.map(i=>document.getElementById(i).innerHTML.replace(/class="cth ld"/g,'class="cth"').replace(/(<img [^>]*?) class="ld"/g,'$1')),ids);
 const i=src.indexOf('const ART=[')+10;
 let d=0,q=false,j=i;for(;;j++){const c=src[j];if(q){if(c=='\\')j++;else if(c=='"')q=false}else if(c=='"')q=true;else if(c=='[')d++;else if(c==']'&&!--d)break}
 /* 뉴스 글 + 은지 브런치 글(BRUNCH, 태그 '회고') */
 const BR=JSON.parse(src.match(/^const BRUNCH=(\[.*\]);$/m)[1]),ART=JSON.parse(src.slice(i,j+1)).concat(BR);
 for(const a of BR)if(!a.s||!a.sum||!a.st||!a.kw?.length||a.img&&!a.alt||a.secs.some(x=>x.b.includes('![|')))throw Error('브런치 글의 주소(s), 요약(sum), 검색 제목에 붙일 주제(st), 키워드(kw), 사진 설명(alt)을 채워야 함: '+a.id+' '+a.t);
 if(new Set(ART.map(a=>a.s)).size!=ART.length)throw Error('글 주소(s)가 겹침');
 for(const a of ART)if(a.img&&!fs.existsSync(path.join(DIR,a.img.replace('img/','img/t/'))))throw Error('목록용 작은 사진이 없음 (짧은 변 282px): '+a.img.replace('img/','img/t/'));
 fs.rmSync(path.join(DIR,'content'),{recursive:true,force:true});
 const org={'@type':'Organization',name:NAME,url:SITE,logo:{'@type':'ImageObject',url:SITE+'og-image.png'}};
 const crumb=(...x)=>({'@type':'BreadcrumbList',itemListElement:x.map(([name,item],n)=>({'@type':'ListItem',position:n+1,name,item}))});
 for(const a of ART){const url=SITE+'content/'+a.s+'/';
  await p.goto(at+'content/'+a.s+'/',{waitUntil:'load'});
  const[tit,tags,ed,date,min,body,rel]=await html('atit','atags','aed','adate','amin','abody','arelL');
  const[w,h]=!a.img?[]:await p.evaluate(async()=>{const v=document.getElementById('acv');await v.decode();return[v.naturalWidth,v.naturalHeight]});
  const br=a.id[0]=='b',img=a.img&&{url:SITE+a.img,w,h,alt:a.alt},ds=desc(a.sum),kw=[...a.tags,...(a.kw||[])];
  let s=page({title:a.t+(a.st?' - '+a.st:'')+' · '+NAME,og:a.t,desc:ds,url,keywords:kw.join(', '),img,
   head:'<meta property="article:published_time" content="'+a.d+'">\n'+kw.map(t=>'<meta property="article:tag" content="'+esc(t)+'">\n').join('')+(a.img?'<link rel="preload" as="image" href="'+BASE+a.img+'" fetchpriority="high">\n':''),
   ld:{'@context':'https://schema.org','@graph':[{'@type':'BlogPosting',headline:a.t,description:ds,url,mainEntityOfPage:url,inLanguage:'ko-KR',datePublished:a.d,keywords:kw,articleSection:a.tags[0],author:br?{'@type':'Person',name:'믕디',url:'https://brunch.co.kr/@keg775'}:org,publisher:org,
    image:!a.img?SITE+'og-image.png':{'@type':'ImageObject',url:img.url,width:w,height:h,caption:a.alt,...(a.by?{creditText:a.by[0]+' / Pixabay',license:'https://pixabay.com/service/license-summary/',acquireLicensePage:a.by[1]}:a.ai?{creditText:a.ai+' (AI 생성 이미지)'}:{})}},
    crumb([NAME,SITE],['콘텐츠',SITE+'content/'],[a.t,url])]}});
  if(br)s=meta(s,'author','믕디');
  s=sub(s,'<body>','<body class="is-art'+(a.lt?' is-lt':'')+'">');if(a.img)s=sub(s,'<header class="ahero">','<header class="ahero img">');
  if(a.img)s=sub(s,/<img class="acv"[^>]*>/,'<img class="acv" id="acv" src="'+BASE+a.img+'" alt="'+esc(a.alt)+'" width="'+w+'" height="'+h+'" style="object-position:50% 50%">');
  s=fill(s,'<div class="atags" id="atags"></div>',tags);s=fill(s,'<h1 id="atit"></h1>',tit);
  s=sub(s,'<time id="adate"></time>','<time id="adate" datetime="'+a.d+'">'+date+'</time>');s=fill(s,'<span id="aed"></span>',ed);s=fill(s,'<span id="amin"></span>',min);
  s=fill(s,'<article class="abody" id="abody"></article>',body);
  if(rel){s=sub(s,'aria-labelledby="arelT" hidden>','aria-labelledby="arelT">');s=fill(s,'<ul class="citems" id="arelL"></ul>',rel)}
  write('content/'+a.s+'/index.html',slim(s,{other:BASE+'en/'})[0])}
 await p.goto(at+'content/',{waitUntil:'load'});
 const[tit,cnt,rec,items,popT,popL,pgn]=await html('ctit','ccnt','crecL','citems','cpopT','cpopL','cpgn'),L=SITE+'content/';
 let s=page({title:'디자인·IT 콘텐츠 · '+NAME,desc:'UX/UI, AI, 디자인 시스템, 채용까지 디자이너와 기획자가 알아 두면 좋은 디자인·IT 소식을 쉽게 요약하고 실무에 적용하는 방법과 함께 정리했어요.',url:L,keywords:[...new Set(ART.flatMap(a=>a.tags))].join(', '),
  ld:{'@context':'https://schema.org','@graph':[{'@type':'CollectionPage',name:'디자인·IT 콘텐츠',url:L,inLanguage:'ko-KR',primaryImageOfPage:{'@type':'ImageObject',url:SITE+'zizi-thumbnail.png',width:1200,height:1200},mainEntity:{'@type':'ItemList',numberOfItems:ART.length,itemListElement:ART.map((a,n)=>({'@type':'ListItem',position:n+1,name:a.t,url:L+a.s+'/'}))}},crumb([NAME,SITE],['콘텐츠',L])]}});
 s=sub(s,'<body>','<body class="is-cnt">');
 for(const[id,h]of[['ctit',tit],['ccnt',cnt],['crecL',rec],['citems',items],['cpopT',popT],['cpopL',popL],['cpgn',pgn]]){const r=new RegExp('(<(\\w+)[^>]*\\bid="'+id+'"[^>]*>)(</\\2>)'),k=s.match(r);if(!k)throw Error('no empty #'+id);s=s.replace(r,()=>k[1]+h+k[3])}
 s=sub(s,'aria-label="페이지" hidden>','aria-label="페이지">');
 write('content/index.html',slim(s,{other:BASE+'en/'})[0]);
 const day=new Date(Date.now()+324e5).toISOString().slice(0,10),u=(l,d)=>'  <url><loc>'+l+'</loc><lastmod>'+(d||day)+'</lastmod></url>\n';
 /* ---------- 인터랙션 페이지와 영어 페이지 ---------- */
 const old={};for(const m of read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)/g))old[m[1]]=m[2];
 const before={};for(const d of['motion','en','prompt']){const w=x=>{for(const f of fs.existsSync(path.join(DIR,x))?fs.readdirSync(path.join(DIR,x),{withFileTypes:true}):[])f.isDirectory()?w(x+'/'+f.name):before[x+'/'+f.name]=read(x+'/'+f.name)};w(d);fs.rmSync(path.join(DIR,d),{recursive:true,force:true})}
 let map='',n=0,A;
 /* 내용이 그대로인 페이지는 사이트맵 날짜도 그대로 둔다 */
 const put=(f,url,t)=>{write(f+'index.html',t);n++;map+=u(url,before[f+'index.html']==t?old[url]:day)};
 const load=async en=>{await p.goto('about:blank');await p.route('**/__en/',async r=>r.fulfill({contentType:'text/html',body:src.replace('<html lang="ko">','<html lang="en">')}));
  await p.goto(at+(en?'__en/':''),{waitUntil:'load'});return p.evaluate(()=>zzMotion())};
 for(const en of[false,true]){const M=(await load(en)).filter(m=>{if(!m.mo&&en)console.warn('영어 소개(MO)가 없어 영어 페이지를 만들지 않음: '+m.n);return m.mo||!en}),
   P=en?'en/':'',LC=en?'en-US':'ko-KR',H=SITE+P;
  if(en){const t='UI Animation & Micro-interaction Examples with CSS · '+NAME,d='Browse '+M.length+' free UI animation and micro-interaction examples: loaders, buttons, text effects, tabs, modals and more. Play with each demo, then copy the CSS or JSON.';
   let[s]=slim(page({title:t,desc:d,url:H,keywords:'UI animation examples, micro-interactions, CSS animation, loading animation, button animation, text animation',alt:alt(SITE,H),
    ld:{'@context':'https://schema.org','@graph':[{'@type':'WebSite',name:NAME,alternateName:'zizi',url:SITE},{'@type':'CollectionPage',name:t,description:d,url:H,inLanguage:LC,mainEntity:{'@type':'ItemList',numberOfItems:M.length,itemListElement:M.map((m,i)=>({'@type':'ListItem',position:i+1,name:m.label+': '+m.mo[1],url:H+'motion/'+m.s+'/'}))}}]}}),{en,other:BASE});
   s=sub(s,'<p class="sr">'+NAME+'</p>','<h1 class="sr">UI Animation &amp; Micro-interaction Examples with CSS</h1>');
   s=fill(s,'<div class="grid" id="grid"></div>',M.map(m=>'<article class="card"><h3><a href="'+BASE+'en/motion/'+m.s+'/">'+esc(m.label)+'</a></h3><p>'+esc(m.text)+'</p></article>').join(''));
   put('en/',H,s)}
  for(const m of M){const url=H+'motion/'+m.s+'/',f=P+'motion/'+m.s+'/',oth=(en?'':'en/')+(en||m.mo?'motion/'+m.s+'/':'');
   const free=m.text+' Free '+m.mo?.[1].toLowerCase().replace(/\b(ai|3d)\b/g,x=>x.toUpperCase())+' example: try the live demo and copy the CSS or JSON.',
    d=en?(free.length>165?m.text+' Try the live demo and copy the CSS or JSON.':free):desc(m.alt+'. 데모를 직접 만져 보고 CSS와 JSON으로 복사하세요.');
   const[s0,css,js]=slim(page({title:m.title,desc:d,url,keywords:[m.label,...(m.mo?[m.mo[1],...(en?[]:[m.mo[0]])]:[]),en?'CSS animation':'CSS 애니메이션'].join(', '),alt:m.mo?alt(SITE+'motion/'+m.s+'/',SITE+'en/motion/'+m.s+'/'):'',
    ld:{'@context':'https://schema.org','@graph':[{'@type':'TechArticle',headline:m.title.replace(' · '+NAME,''),description:d,url,mainEntityOfPage:url,inLanguage:LC,image:SITE+'og-image.png',author:org,publisher:org},crumb([NAME,H],[m.label,url])]}}),{en,other:BASE+oth});
   A=[css,js];let s=s0;
   s=sub(s,'<body>','<body class="is-solo">');s=sub(s,'<h2 class="solo-t" id="soloT"></h2>','<h1 class="solo-t" id="soloT">'+esc(m.label)+'</h1>');
   s=sub(s,'<p class="solo-c" id="soloI" hidden></p>','<p class="solo-c" id="soloI">'+esc(m.text)+'</p>');
   /* 스크립트가 데모를 그리기 전까지 카드 자리를 잡아 둠 */
   s=fill(s,'<div class="grid" id="grid"></div>','<article class="card on"><div class="thumb"><p class="sr">'+esc(en?m.text:m.alt)+'</p></div></article>');
   s=sub(s,'<section class="solo" id="solo" hidden','<section class="solo" id="solo"');s=fill(s,'<pre id="soloJ"></pre>',m.json);s=fill(s,'<pre id="soloC"></pre>',m.css);
   put(f,url,s)}}
 /* ---------- 프롬프트 목록과 상세(한국어만) ---------- */
 {await p.goto('about:blank');await p.goto(at+'prompt/',{waitUntil:'load'});const Q=await p.evaluate(()=>zzPrompt()),PL=SITE+'prompt/',MAIN='<main class="wrap" id="pmain"></main>',
   pick=x=>p.evaluate(x=>{const m=document.getElementById('pmain'),d=document.getElementById('pdet');if(x)return d.outerHTML;d.remove();return m.innerHTML},x);
  const ds='데이터 확인, 뉴스 모으기, 글 옮기기, AI 챗봇 제작까지 반복되는 일을 AI에게 맡기는 프롬프트를 모았어요. 내 정보만 바꿔서 복사하거나 다운로드해 쓰세요.';
  let s=slim(page({title:Q.title,desc:ds,url:PL,keywords:['AI 프롬프트','업무 자동화 프롬프트','프롬프트 모음',...Q.all.flatMap(q=>q.kw)].join(', '),
   ld:{'@context':'https://schema.org','@graph':[{'@type':'CollectionPage',name:'AI 자동화 프롬프트 모음',description:ds,url:PL,inLanguage:'ko-KR',mainEntity:{'@type':'ItemList',numberOfItems:Q.all.length,itemListElement:Q.all.map((q,i)=>({'@type':'ListItem',position:i+1,name:q.t,url:PL+q.f+'/'}))}},crumb([NAME,SITE],['프롬프트',PL])]}}),{other:BASE+'en/'})[0];
  s=sub(s,'<body>','<body class="is-prm">');put('prompt/',PL,fill(s,MAIN,await pick(0)));
  for(const q of Q.all){const url=PL+q.f+'/';await p.goto(at+'prompt/'+q.f+'/',{waitUntil:'load'});
   let s=slim(page({title:q.title,og:q.t,desc:desc(q.a),url,keywords:['AI 프롬프트',...q.kw].join(', '),head:' ',
    ld:{'@context':'https://schema.org','@graph':[{'@type':'TechArticle',headline:q.t+' - AI 자동화 프롬프트',description:desc(q.a),url,mainEntityOfPage:url,inLanguage:'ko-KR',keywords:q.kw,image:SITE+'og-image.png',author:org,publisher:org},crumb([NAME,SITE],['프롬프트',PL],[q.t,url])]}}),{other:BASE+'en/'})[0];
   s=sub(s,'<body>','<body class="is-prm is-pd">');put('prompt/'+q.f+'/',url,fill(s,MAIN,await pick(1)))}}
 write('assets/app.css',A[0]);write('assets/app.js',A[1]);
 for(const[f,r]of ICONS)fs.writeFileSync(path.join(DIR,'assets',f),Buffer.from(src.match(r)[0].match(/base64,([^"]*)/)[1],'base64'));
 write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+u(SITE)+u(L)+ART.map(a=>u(L+a.s+'/')).join('')+map+'</urlset>\n');
 await b.close();srv.close();console.log('built',ART.length+1+n,'pages');require('./build-chat.js')})().catch(e=>{console.error(e);process.exit(1)});
