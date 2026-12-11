/* Prototipo T3671: pinta carnés de ejemplo. El QR es un patrón decorativo NO escaneable (el real lo genera la implementación). */
(function(){
var SYM='<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><path d="M60 26 L102 104 L18 104 Z M47 90 a13 9.5 0 1 0 26 0 a13 9.5 0 1 0 -26 0 Z M41.8 77 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z M49.8 67 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z M61.8 67 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z M69.8 77 a4.2 4.2 0 1 0 8.4 0 a4.2 4.2 0 1 0 -8.4 0 Z" fill="#EFE8D8" fill-rule="evenodd"/><line x1="50" y1="6" x2="61" y2="30" stroke="#EFE8D8" stroke-width="5" stroke-linecap="round"/><line x1="70" y1="6" x2="59" y2="30" stroke="#EFE8D8" stroke-width="5" stroke-linecap="round"/></svg>';
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function qr(){var n=25,s='',seed=7;function r(){seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;}
 function fin(x,y){return (x<7&&y<7)||(x>=n-7&&y<7)||(x<7&&y>=n-7);}
 for(var y=0;y<n;y++)for(var x=0;x<n;x++){var on;
  if(fin(x,y)){var fx=x%(n-7>x?n:1),lx=x>=n-7?x-(n-7):x,ly=y>=n-7?y-(n-7):y;on=(lx==0||lx==6||ly==0||ly==6)||(lx>=2&&lx<=4&&ly>=2&&ly<=4);}
  else if((x==7||x==n-8)&&(y<8||y>=n-8)||(y==7||y==n-8)&&(x<8||x>=n-8)){on=false;}
  else on=r()>.5;
  if(on)s+='<rect x="'+x+'" y="'+y+'" width="1.02" height="1.02"/>';}
 return '<svg viewBox="-1 -1 '+(n+2)+' '+(n+2)+'" aria-hidden="true" focusable="false" shape-rendering="crispEdges"><rect x="-1" y="-1" width="'+(n+2)+'" height="'+(n+2)+'" fill="#fff"/><g fill="#14231F">'+s+'</g></svg>';}
function photo(){return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><rect width="100" height="100" fill="#E8D9B8"/><rect y="68" width="100" height="32" fill="#C9B58C"/><ellipse cx="50" cy="78" rx="28" ry="20" fill="#8A5A3B"/><circle cx="50" cy="50" r="22" fill="#A9703F"/><path d="M31 38 L26 18 L44 30 Z M69 38 L74 18 L56 30 Z" fill="#7A4A2B"/><circle cx="42" cy="50" r="3" fill="#14231F"/><circle cx="58" cy="50" r="3" fill="#14231F"/><ellipse cx="50" cy="59" rx="6" ry="4.5" fill="#14231F"/></svg>';}
function label(p){var t='Carné de '+p.name+', '+p.species+(p.breed?', '+p.breed:'');
 if(p.age)t+=', '+p.age; if(p.sex)t+=', '+p.sex; if(p.chip)t+=', microchip '+p.chip; t+=p.qr?'. Incluye QR de la ficha de emergencia.':'.';return t;}
function card(p){var cls=p.name.length>28?' xlong':(p.name.length>14?' long':'');
 var ph=p.photo?photo():'<span class="cd-avatar" aria-hidden="true">'+esc(p.name.charAt(0).toUpperCase())+'</span>';
 var rows='';if(p.age)rows+='<div><dt>Edad</dt><dd>'+esc(p.age)+'</dd></div>';
 if(p.born)rows+='<div><dt>Nació</dt><dd>'+esc(p.born)+'</dd></div>';
 if(p.sex)rows+='<div><dt>Sexo</dt><dd>'+esc(p.sex)+'</dd></div>';
 if(p.chip)rows+='<div><dt>Microchip</dt><dd class="chip">'+esc(p.chip)+'</dd></div>';
 return '<div class="cd-wrap"><div class="cd" role="img" aria-label="'+esc(label(p))+'"><div class="cd-top"><span class="cd-brand">'+SYM+'Tipi</span><span class="cd-kind">Carné de mascota</span></div><div class="cd-body"><div class="cd-hero"><div class="cd-photo">'+ph+'</div><div class="cd-id"><p class="cd-name'+cls+'">'+esc(p.name)+'</p><p class="cd-sp">'+esc(p.species)+(p.breed?' · '+esc(p.breed):'')+'</p></div></div><dl class="cd-data">'+rows+'</dl>'+(p.qr?'<div class="cd-qr">'+qr()+'<p><b>Ficha de emergencia</b>Si encuentras a '+esc(p.name.length>20?'esta mascota':p.name)+', escanea el código.</p></div>':'')+'<div class="cd-foot"><span>tipi.pet</span><span>Carné digital</span></div></div></div></div>';}
var P={
 luna:{name:'Luna',species:'Perro',breed:'Criollo',age:'3 años y 4 meses',born:'12 ago 2023',sex:'Hembra',chip:'985 112 004 558 213',photo:true,qr:true},
 sinfoto:{name:'Milo',species:'Gato',breed:'Mestizo',age:'1 año y 2 meses',born:'3 oct 2025',sex:'Macho',chip:'985 112 004 771 902',photo:false,qr:true},
 largo:{name:'Sir Bartholomew Fernández de la Vega',species:'Perro',breed:'Pastor belga malinois',age:'7 años',born:'1 mar 2019',sex:'Macho',chip:'985 112 004 200 117',photo:true,qr:true},
 sinqr:{name:'Nube',species:'Conejo',breed:'Cabeza de león',age:'8 meses',born:'20 abr 2026',sex:'Hembra',chip:'',photo:true,qr:false},
 minimo:{name:'Pepa',species:'Ave',breed:'',age:'',born:'',sex:'',chip:'',photo:false,qr:false}
};
window.CARNE={card:card,P:P};
document.querySelectorAll('[data-card]').forEach(function(el){el.innerHTML=card(P[el.getAttribute('data-card')]);});

/* Acciones y estados */
var ICON={ok:'✓',err:'✕',info:'…',warn:'⚠'};
function actions(st,canShare){var h='',dl='<button type="button" class="cn-btn" data-act="dl">Descargar PNG</button>',sh='<button type="button" class="cn-btn2" data-act="share">Compartir</button>',msg=function(c,t,role){return '<p class="cn-msg '+c+'" role="'+role+'"><span class="cn-ic" aria-hidden="true">'+ICON[c]+'</span><span>'+t+'</span></p>';};
 if(st=='gen')return '<div class="cn-actions"><button type="button" class="cn-btn" disabled aria-busy="true"><span class="cn-spin" aria-hidden="true"></span>Preparando imagen…</button>'+(canShare?'<button type="button" class="cn-btn2" disabled>Compartir</button>':'')+'</div>'+msg('info','Estamos dibujando el carné. Un momento.','status');
 var m='';if(st=='ok')m=msg('ok','Listo: guardamos «carne-luna.png» en tu dispositivo.','status');
 if(st=='shared')m=msg('ok','Carné compartido.','status');
 if(st=='cancel')m=msg('info','Cancelaste el envío. No se compartió nada.','status');
 if(st=='err')m=msg('err','No pudimos preparar la imagen del carné. Inténtalo de nuevo; si sigue fallando, recarga la página.','alert');
 h='<div class="cn-actions">'+(st=='err'?'<button type="button" class="cn-btn" data-act="dl">Reintentar</button>':dl)+(canShare?sh:'')+'</div>';
 if(!canShare&&st=='idle')m='<p class="cn-small">Tu navegador no permite compartir directo. Descarga la imagen y envíala desde tu galería.</p>';
 return h+m;}
window.CARNE.actions=actions;
document.querySelectorAll('[data-state]').forEach(function(el){el.innerHTML=actions(el.getAttribute('data-state'),el.getAttribute('data-share')!='no');});

/* Demo interactiva */
var demo=document.getElementById('demo-actions'),who=document.getElementById('demo-who'),cardEl=document.getElementById('demo-card'),dd=document.getElementById('demo-data'),noShare=document.getElementById('sim-noshare'),simErr=document.getElementById('sim-err');
function data(p){var r=[['Nombre',p.name],['Especie',p.species]];if(p.breed)r.push(['Raza',p.breed]);if(p.age)r.push(['Edad',p.age]);if(p.born)r.push(['Nació',p.born]);if(p.sex)r.push(['Sexo',p.sex]);if(p.chip)r.push(['Microchip',p.chip]);r.push(['QR de emergencia',p.qr?'Incluido (ficha activa)':'No incluido (ficha de emergencia apagada)']);
 return r.map(function(x){return '<dt>'+esc(x[0])+'</dt><dd>'+esc(x[1])+'</dd>';}).join('');}
function paint(){var p=P[who.value];cardEl.innerHTML=card(p);dd.innerHTML=data(p);}
function show(st,focusAct){demo.innerHTML=actions(st,!noShare.checked);if(focusAct){var b=demo.querySelector('[data-act="'+focusAct+'"]');if(b)b.focus();}}
demo.addEventListener('click',function(e){var b=e.target.closest('[data-act]');if(!b)return;var a=b.getAttribute('data-act');
 if(a=='dl'){show('gen');setTimeout(function(){show(simErr.checked?'err':'ok','dl');},1000);}
 if(a=='share'){show('gen');setTimeout(function(){show('shared','share');},900);}});
who.addEventListener('change',function(){paint();show('idle');});noShare.addEventListener('change',function(){show('idle');});
paint();show('idle');
})();
