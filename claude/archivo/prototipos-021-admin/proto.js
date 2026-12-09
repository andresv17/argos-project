/* Solo prototipo: alterna estados, mostrar/ocultar contrasena, copiar y cierre de la temporal. Sin red ni almacenamiento. */
document.querySelectorAll('.view').forEach(function(v){
  function apply(s){
    v.dataset.state=s;
    v.querySelectorAll('[data-s]').forEach(function(e){e.hidden=e.dataset.s.split(' ').indexOf(s)<0});
    var b=v.querySelector('.bubble[role=alert]:not([hidden]),.bubble[data-enter]:not([hidden])');
    // Foco al error: en la app real va al primer campo invalido o a la burbuja.
    if(b&&v.dataset.touched){b.focus()}
    if(s==='cerrada'||s==='normal'){var t=v.querySelector('#al-temp');if(t&&s==='cerrada')t.value=''}
  }
  v.querySelectorAll('.states input').forEach(function(r){r.addEventListener('change',function(){v.dataset.touched='1';apply(r.value)})});
  apply(v.dataset.state);
});
document.addEventListener('click',function(e){
  var t=e.target.closest('[data-toggle]');
  if(t){var i=document.getElementById(t.dataset.toggle);var show=i.type==='password';i.type=show?'text':'password';t.textContent=show?'Ocultar':'Mostrar';t.setAttribute('aria-pressed',String(show))}
  if(e.target.id==='copy'){var s=document.getElementById('copy-s');s.textContent='';setTimeout(function(){s.textContent='Contraseña copiada.'},50)}
});
var ok=document.getElementById('al-ok'),cl=document.getElementById('al-close');
if(ok)ok.addEventListener('change',function(){cl.disabled=!ok.checked});
if(cl)cl.addEventListener('click',function(){document.querySelector('input[name=st-alta][value=cerrada]').click()});
var np=document.getElementById('ch-new');
if(np)np.addEventListener('input',function(){
  var v=np.value,c={len:v.length>=10&&v.length<=128,up:/[A-Z]/.test(v),num:/[0-9]/.test(v),sym:/[^A-Za-z0-9]/.test(v)};
  Object.keys(c).forEach(function(k){var m=document.querySelector('[data-r='+k+']');m.textContent=c[k]?'Cumple':'Falta';m.className='m '+(c[k]?'ok':'no')});
});
document.querySelectorAll('.sw input').forEach(function(i){i.addEventListener('change',function(){i.parentNode.querySelector('.st').textContent=i.checked?'Sí':'No'})});
