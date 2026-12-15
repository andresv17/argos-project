const { chromium } = require('/Users/andresvalejo/Documents/Tecnica/Proyecto Argos/node_modules/playwright');
const OUT='/Users/andresvalejo/Documents/Tecnica/Proyecto Argos/claude/diagnostico-logo-cursor-2026-12-14/';
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:800}});
const now=new Date().toISOString();let delay=0;
const session={user:{id:'11111111-1111-4111-8111-111111111111',username:'prueba',displayName:'Prueba',createdAt:now,email:'p@x.com',preferredLanguage:'es',timezone:'America/Bogota',authMethods:['PASSWORD'],accountStatus:'ACTIVE'},createdAt:now,lastActivityAt:now,idleExpiresAt:new Date(Date.now()+1800000).toISOString(),absoluteExpiresAt:new Date(Date.now()+86400000).toISOString()};
await p.route(x=>new URL(x).pathname.startsWith('/api/'),async r=>{const u=new URL(r.request().url()).pathname;
 if(u.endsWith('/auth/me')){await new Promise(s=>setTimeout(s,delay));return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(session)});}
 if(u.includes('suggestions/config')||u.includes('avatar/meta')||u.includes('ai-consent'))return r.fulfill({status:404,contentType:'application/json',body:'{}'});
 if(u.includes('notifications/summary'))return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({unreadCount:0,total:0,items:[]})});
 if(u.includes('chip-requests'))return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({items:[],nextCursor:null})});
 return r.fulfill({status:200,contentType:'application/json',body:'[]'});});
await p.goto('http://localhost:5173/solicitudes');await p.waitForTimeout(1500);
const bb=await p.locator('header img[alt="Tipi"]').boundingBox();const cx=bb.x+bb.width/2,cy=bb.y+bb.height/2;
await p.mouse.click(cx,cy);await p.waitForTimeout(1500); // SPA a "/"
delay=3000;
await p.mouse.click(cx,cy); // 2o clic en "/" -> recarga
await p.waitForTimeout(800);
const r=await p.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return {tag:e.tagName,id:e.id,cls:String(e.className).slice(0,80),cursor:getComputedStyle(e).cursor,text:(e.innerText||'').slice(0,60),inA:!!e.closest('a'),hasHeader:!!document.querySelector('header')}},[cx,cy]);
console.log('durante recarga',JSON.stringify(r));
await p.screenshot({path:OUT+'04-durante-recarga-cargando.png',clip:{x:0,y:0,width:1280,height:300}});
await p.waitForTimeout(3500);
const r2=await p.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return {tag:e.tagName,cursor:getComputedStyle(e).cursor,hasHeader:!!document.querySelector('header')}},[cx,cy]);
console.log('tras recarga',JSON.stringify(r2));
await p.screenshot({path:OUT+'05-tras-recarga.png',clip:{x:0,y:0,width:1280,height:300}});
await b.close()})();
