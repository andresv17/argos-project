(function(){
var PH='<svg viewBox="0 0 80 80" role="img" aria-label="Foto del cuidador: Luna comiendo del plato" xmlns="http://www.w3.org/2000/svg"><rect width="80" height="80" fill="#F2E3C6"/><rect y="52" width="80" height="28" fill="#C9A66B"/><ellipse cx="40" cy="56" rx="24" ry="8" fill="#1F3D36"/><ellipse cx="40" cy="52" rx="20" ry="5" fill="#D8B27A"/><circle cx="32" cy="50" r="2" fill="#8a5a2b"/><circle cx="41" cy="52" r="2" fill="#8a5a2b"/><circle cx="48" cy="49" r="2" fill="#8a5a2b"/><circle cx="40" cy="26" r="11" fill="#E8B87A"/><ellipse cx="31" cy="20" rx="5" ry="9" fill="#9b6a3a"/><ellipse cx="49" cy="20" rx="5" ry="9" fill="#9b6a3a"/><circle cx="36" cy="26" r="1.6" fill="#14231F"/><circle cx="44" cy="26" r="1.6" fill="#14231F"/><ellipse cx="40" cy="31" rx="3" ry="2" fill="#14231F"/></svg>';
var field=document.getElementById('demo-field'),msg=document.getElementById('demo-msg'),go=document.getElementById('demo-go');
var chosen=null;
function sel(){return document.querySelector('input[name=f]:checked').value;}
var files={ok:{n:'plato-luna.jpg',s:'1,4 MB · JPEG'},big:{n:'plato-grande.jpg',s:'5,3 MB · JPEG'},pdf:{n:'escaneo.pdf',s:'PDF'}};
function empty(){chosen=null;field.innerHTML='<fieldset class="fo-field"><legend>Foto <span class="fo-opt">(opcional)</span></legend><p class="fo-help" id="d-h">Una foto como prueba de que lo hiciste. Puede ser JPEG, PNG o WebP, de hasta 2 MB. Sin foto también puedes marcar la tarea como hecha.</p><button type="button" class="fo-pick" id="d-pick" aria-describedby="d-h" style="font-size:1rem"><span aria-hidden="true">📷</span> Añadir foto</button></fieldset>';
 document.getElementById('d-pick').onclick=pick;}
function say(cls,txt,alert){msg.innerHTML='<p class="fo-msg '+cls+'" role="'+(alert?'alert':'status')+'" tabindex="-1"><span class="fo-ic" aria-hidden="true">'+(cls==='ok'?'✓':'!')+'</span>'+txt+'</p>';var p=msg.firstChild;p.focus();}
function pick(){var f=sel();msg.innerHTML='';
 if(f==='pdf'){say('err','El archivo «escaneo.pdf» no sirve como foto. Usa una imagen JPEG, PNG o WebP.',true);return;}
 if(f==='big'){say('err','La foto pesa 5,3 MB y el máximo es 2 MB. Elige otra o haz la foto con menos calidad. Si quieres, marca la tarea sin foto.',true);return;}
 chosen=files.ok;
 field.innerHTML='<fieldset class="fo-field"><legend>Foto <span class="fo-opt">(opcional)</span></legend><div class="fo-prev"><div class="fo-thumb">'+PH+'</div><div class="fo-meta"><b>'+chosen.n+'</b><span>'+chosen.s+'</span></div></div><div><button type="button" class="fo-btn3" id="d-rm" aria-label="Quitar foto '+chosen.n+'">Quitar foto</button></div></fieldset>';
 go.textContent='Marcar como hecha con foto';
 document.getElementById('d-rm').onclick=function(){empty();go.textContent='Marcar como hecha';document.getElementById('d-pick').focus();};
 document.getElementById('d-rm').focus();}
go.onclick=function(){msg.innerHTML='';
 if(!chosen){say('ok','Listo. Marcaste la comida como hecha.');go.hidden=true;return;}
 go.disabled=true;go.setAttribute('aria-busy','true');go.innerHTML='<span class="fo-spin" aria-hidden="true"></span>Guardando…';
 setTimeout(function(){go.disabled=false;go.removeAttribute('aria-busy');
  if(document.getElementById('sim-fail').checked){go.textContent='Marcar como hecha con foto';say('err','No pudimos subir la foto. Tu tarea sigue sin marcar. Pulsa de nuevo para reintentar, o quita la foto para marcarla sin ella.',true);return;}
  say('ok','Listo. Marcaste la comida como hecha y guardamos la foto. Se borra sola cuando termine tu enlace o en 90 días.');go.hidden=true;field.innerHTML='';},700);};
empty();
var dlg=document.getElementById('dlg'),opener=null;
function open(b){opener=b;if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','');}
document.getElementById('open-dlg').onclick=function(){open(this);};
[].forEach.call(document.querySelectorAll('[data-open]'),function(b){b.onclick=function(){open(b);};});
document.getElementById('close-dlg').onclick=function(){dlg.close();};
dlg.addEventListener('close',function(){if(opener)opener.focus();});
})();