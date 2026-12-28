/* 콘텐츠 정적 페이지 생성기
   index.html 을 고친 뒤 실행: node tools/build-content.js   (playwright 필요)
   content/index.html, content/<슬러그>/index.html, sitemap.xml 을 만든다. */
const fs=require('fs'),path=require('path'),http=require('http'),{chromium}=require('playwright');
const DIR=path.resolve(__dirname,'..'),SITE='https://eunji-design.github.io/zizi-desginlab/',BASE='/zizi-desginlab/',NAME='zizi Design Lab';
const src=fs.readFileSync(path.join(DIR,'index.html'),'utf8');
const esc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const plain=t=>t.replace(/\*\*|==/g,'').replace(/\s+/g,' ').trim();
/* 검색 결과 설명: 160자 안에서 문장 단위로 자름 */
const desc=t=>{let o='';for(const x of plain(t).match(/[^.?!]+[.?!]+["”]?\s*|.+$/g))if((o+x).trim().length<=160||!o)o+=x;else break;return o.trim()};
const sub=(s,a,b)=>{const n=typeof a=='string'?s.split(a).length-1:(s.match(new RegExp(a.source,a.flags+'g'))||[]).length;if(n!=1)throw Error(n+' matches: '+a);return s.replace(a,()=>b)};
const meta=(s,k,v)=>sub(s,new RegExp('<meta (?:name|property)="'+k+'" content="[^"]*">'),'<meta '+(/^(og|article):/.test(k)?'property':'name')+'="'+k+'" content="'+esc(v)+'">');
const page=(o)=>{let s=src;
 s=sub(s,/<title>[^<]*<\/title>/,'<title>'+esc(o.title)+'</title>');
 for(const k of['description','og:description','twitter:description'])s=meta(s,k,o.desc);
 for(const k of['og:title','twitter:title'])s=meta(s,k,o.og||o.title);
 s=meta(s,'keywords',o.keywords);s=meta(s,'og:url',o.url);
 s=sub(s,/<link rel="canonical" href="[^"]*">/,'<link rel="canonical" href="'+o.url+'">');
 if(o.img){s=meta(s,'og:type','article');for(const k of['og:image','twitter:image'])s=meta(s,k,o.img.url);s=meta(s,'og:image:width',o.img.w);s=meta(s,'og:image:height',o.img.h);s=meta(s,'og:image:alt',o.img.alt)}
 s=sub(s,/<script type="application\/ld\+json">.*?<\/script>/,(o.head||'')+'<script type="application/ld+json">'+JSON.stringify(o.ld).replace(/</g,'\\u003c')+'</script>');
 s=sub(s,/<h1 class="sr">(.*?)<\/h1>/,'<p class="sr">'+NAME+'</p>');
 s=sub(s,'id="tabI" href="./"','id="tabI" href="'+BASE+'"');s=sub(s,'id="tabC" href="content/"','id="tabC" href="'+BASE+'content/"');s=sub(s,'<a href="content/" class="aback"','<a href="'+BASE+'content/" class="aback"');
 return s};
const fill=(s,open,html)=>sub(s,open,open.replace(/(<\/\w+>)$/,m=>html+m));
const write=(f,t)=>{f=path.join(DIR,f);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,t)};
(async()=>{
 const srv=http.createServer((q,r)=>{const u=decodeURI(q.url.split('?')[0]).replace(BASE,'/');
  /* 아직 만들지 않은 content/ 주소도 원본 index.html 로 그린다 */
  const f=/^\/(content\/.*)?$/.test(u)?'index.html':u;fs.readFile(path.join(DIR,f),(e,b)=>{r.writeHead(e?404:200,{'content-type':/\.jpg$/.test(f)?'image/jpeg':/\.png$/.test(f)?'image/png':'text/html'});r.end(b||'')})}).listen(0,'127.0.0.1');
 await new Promise(r=>srv.on('listening',r));
 const at='http://127.0.0.1:'+srv.address().port+BASE,b=await chromium.launch(),p=await b.newPage();
 await p.route(u=>!u.href.startsWith(at),r=>r.abort());
 await p.addInitScript(()=>{window.zzStatic=true}); /* 목록 날짜를 'N일 전' 대신 날짜로 */
 const html=(...ids)=>p.evaluate(x=>x.map(i=>document.getElementById(i).innerHTML),ids);
 const i=src.indexOf('const ART=[')+10;
 let d=0,q=false,j=i;for(;;j++){const c=src[j];if(q){if(c=='\\')j++;else if(c=='"')q=false}else if(c=='"')q=true;else if(c=='[')d++;else if(c==']'&&!--d)break}
 const ART=JSON.parse(src.slice(i,j+1));
 for(const a of ART)if(!fs.existsSync(path.join(DIR,a.img.replace('img/','img/t/'))))throw Error('목록용 작은 사진이 없음 (짧은 변 282px): '+a.img.replace('img/','img/t/'));
 fs.rmSync(path.join(DIR,'content'),{recursive:true,force:true});
 const org={'@type':'Organization',name:NAME,url:SITE,logo:{'@type':'ImageObject',url:SITE+'og-image.png'}};
 const crumb=(...x)=>({'@type':'BreadcrumbList',itemListElement:x.map(([name,item],n)=>({'@type':'ListItem',position:n+1,name,item}))});
 for(const a of ART){const url=SITE+'content/'+a.s+'/';
  await p.goto(at+'content/'+a.s+'/',{waitUntil:'load'});
  const[tags,date,min,body,rel]=await html('atags','adate','amin','abody','arelL');
  const[w,h]=await p.evaluate(async()=>{const v=document.getElementById('acv');await v.decode();return[v.naturalWidth,v.naturalHeight]});
  const img={url:SITE+a.img,w,h,alt:a.alt},ds=desc(a.sum);
  let s=page({title:a.t+' · '+NAME,og:a.t,desc:ds,url,keywords:a.tags.join(', '),img,
   head:'<meta property="article:published_time" content="'+a.d+'">\n'+a.tags.map(t=>'<meta property="article:tag" content="'+esc(t)+'">\n').join('')+'<link rel="preload" as="image" href="'+BASE+a.img+'" fetchpriority="high">\n',
   ld:{'@context':'https://schema.org','@graph':[{'@type':'BlogPosting',headline:a.t,description:ds,url,mainEntityOfPage:url,inLanguage:'ko-KR',datePublished:a.d,keywords:a.tags,articleSection:a.tags[0],author:org,publisher:org,
    image:{'@type':'ImageObject',url:img.url,width:w,height:h,caption:a.alt,...(a.by?{creditText:a.by[0]+' / Pixabay',license:'https://pixabay.com/service/license-summary/',acquireLicensePage:a.by[1]}:a.ai?{creditText:a.ai+' (AI 생성 이미지)'}:{})}},
    crumb([NAME,SITE],['콘텐츠',SITE+'content/'],[a.t,url])]}});
  s=sub(s,'<body>','<body class="is-art">');s=sub(s,'<header class="ahero">','<header class="ahero img">');
  s=sub(s,/<img class="acv"[^>]*>/,'<img class="acv" id="acv" src="'+BASE+a.img+'" alt="'+esc(a.alt)+'" width="'+w+'" height="'+h+'" style="object-position:50% 50%">');
  s=fill(s,'<div class="atags" id="atags"></div>',tags);s=fill(s,'<h1 id="atit"></h1>',esc(a.tb||a.t).replace('\n','<br> '));
  s=sub(s,'<time id="adate"></time>','<time id="adate" datetime="'+a.d+'">'+date+'</time>');s=fill(s,'<span id="amin"></span>',min);
  s=fill(s,'<article class="abody" id="abody"></article>',body);
  if(rel){s=sub(s,'aria-labelledby="arelT" hidden>','aria-labelledby="arelT">');s=fill(s,'<ul class="citems" id="arelL"></ul>',rel)}
  write('content/'+a.s+'/index.html',s)}
 await p.goto(at+'content/',{waitUntil:'load'});
 const[tit,cnt,rec,items,popT,popL]=await html('ctit','ccnt','crecL','citems','cpopT','cpopL'),L=SITE+'content/';
 let s=page({title:'디자인·IT 콘텐츠 · '+NAME,desc:'UX/UI, AI, 디자인 시스템, 채용까지 디자이너와 기획자가 알아 두면 좋은 디자인·IT 소식을 쉽게 요약하고 실무에 적용하는 방법과 함께 정리했어요.',url:L,keywords:[...new Set(ART.flatMap(a=>a.tags))].join(', '),
  ld:{'@context':'https://schema.org','@graph':[{'@type':'CollectionPage',name:'디자인·IT 콘텐츠',url:L,inLanguage:'ko-KR',primaryImageOfPage:{'@type':'ImageObject',url:SITE+'zizi-thumbnail.png',width:1200,height:1200},mainEntity:{'@type':'ItemList',numberOfItems:ART.length,itemListElement:ART.map((a,n)=>({'@type':'ListItem',position:n+1,name:a.t,url:L+a.s+'/'}))}},crumb([NAME,SITE],['콘텐츠',L])]}});
 s=sub(s,'<body>','<body class="is-cnt">');
 for(const[id,h]of[['ctit',tit],['ccnt',cnt],['crecL',rec],['citems',items],['cpopT',popT],['cpopL',popL]]){const r=new RegExp('(<(\\w+)[^>]*\\bid="'+id+'"[^>]*>)(</\\2>)'),k=s.match(r);if(!k)throw Error('no empty #'+id);s=s.replace(r,()=>k[1]+h+k[3])}
 write('content/index.html',s);
 const day=new Date(Date.now()+324e5).toISOString().slice(0,10),u=(l)=>'  <url><loc>'+l+'</loc><lastmod>'+day+'</lastmod></url>\n';
 write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+u(SITE)+u(L)+ART.map(a=>u(L+a.s+'/')).join('')+'</urlset>\n');
 await b.close();srv.close();console.log('built',ART.length+1,'pages')})().catch(e=>{console.error(e);process.exit(1)});
