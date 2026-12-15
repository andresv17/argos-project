const { chromium } = require('/Users/andresvalejo/Documents/Tecnica/Proyecto Argos/node_modules/playwright');
const OUT='/Users/andresvalejo/Documents/Tecnica/Proyecto Argos/claude/diagnostico-logo-cursor-2026-12-14/';
(async()=>{
 const b=await chromium.launch(); 
 for (const vp of [{width:1280,height:800},{width:390,height:800}]) {
 const p=await b.newPage({viewport:vp});
 const now=new Date().toISOString(), later=new Date(Date.now()+1800000).toISOString(), abs=new Date(Date.now()+86400000).toISOString();
 const session={user:{id:'11111111-1111-4111-8111-111111111111',username:'prueba',displayName:'Prueba',createdAt:now,email:'p@x.com',preferredLanguage:'es',timezone:'America/Bogota',authMethods:['PASSWORD'],accountStatus:'ACTIVE'},createdAt:now,lastActivityAt:now,idleExpiresAt:later,absoluteExpiresAt:abs};
 await p.route(x=>new URL(x).pathname.startsWith('/api/'),r=>{const u=new URL(r.request().url()).pathname;
  if(u.endsWith('/auth/me'))return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(session)});
  if(u.includes('suggestions/config')||u.includes('avatar/meta')||u.includes('ai-consent')) return r.fulfill({status:404,contentType:'application/json',body:'{}'});
  if(u.includes('notifications/summary')) return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({unreadCount:0,total:0,items:[]})});
  if(u.includes('chip-requests')) return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({items:[],nextCursor:null})});
  return r.fulfill({status:200,contentType:'application/json',body:'[]'});});
 p.on('console',m=>{if(m.type()==='error')console.log('C',m.text().slice(0,300))});p.on('pageerror',e=>console.log('E',e.message.slice(0,300)));p.on('request',r=>{if(r.url().includes('/api/'))console.log('R',r.url())});await p.goto('http://localhost:5173/');
 await p.waitForTimeout(2500);
 const measure=async(label)=>{
  const img=p.locator('header img[alt]').first();
  if(!await img.count()) return {label,err:'no logo',url:p.url(),body:(await p.locator('body').innerText()).slice(0,200)};
  const bb=await img.boundingBox(); const cx=bb.x+bb.width/2, cy=bb.y+bb.height/2;
  const r=await p.evaluate(([x,y])=>{const pts={};for(const [k,[px,py]] of Object.entries({centro:[x.cx,x.cy],arriba:[x.cx,x.top+2],abajo:[x.cx,x.bottom-2]})){const e=document.elementFromPoint(px,py);pts[k]={tag:e&&e.tagName,cls:e&&String(e.className).slice(0,60),cursor:e&&getComputedStyle(e).cursor,inA:!!(e&&e.closest('a')),href:e&&e.closest('a')&&e.closest('a').getAttribute('href'),userSelect:e&&getComputedStyle(e).userSelect};} return {pts,sel:String(getSelection()),imgs:[...document.querySelectorAll('img[alt]')].map(i=>i.alt+'|'+i.getBoundingClientRect().top)}},[{cx,cy,top:bb.y,bottom:bb.y+bb.height}]);
  return {label,url:p.url(),bb,...r};};
 console.log(vp.width,JSON.stringify(await measure('inicial'),null,1));
 await p.screenshot({path:OUT+`01-inicial-${vp.width}.png`});
 const img=p.locator('header img[alt]').first(); const bb=await img.boundingBox();
 await p.mouse.move(bb.x+bb.width/2,bb.y+bb.height/2); await p.mouse.click(bb.x+bb.width/2,bb.y+bb.height/2); await p.waitForTimeout(1500);
 console.log(vp.width,JSON.stringify(await measure('tras clic 1')));
 await p.goto('http://localhost:5173/acerca-de'); await p.waitForTimeout(1500);
 // navigate inside SPA: click another nav then logo
 const nl=p.locator('header nav a').nth(1); if(await nl.count()){await nl.click();await p.waitForTimeout(1200);}
 console.log(vp.width,'ruta',p.url(),JSON.stringify(await measure('en otra ruta')));
 const bb2=await p.locator('header img[alt]').first().boundingBox();
 await p.mouse.click(bb2.x+bb2.width/2,bb2.y+bb2.height/2); await p.waitForTimeout(1500);
 console.log(vp.width,JSON.stringify(await measure('clic SPA')));
 await p.mouse.click(bb2.x+bb2.width/2,bb2.y+bb2.height/2); await p.waitForTimeout(800);
 console.log(vp.width,JSON.stringify(await measure('clic 2')));
 await p.screenshot({path:OUT+`02-tras-clic2-${vp.width}.png`});
 await p.close();}
 await b.close();})();
