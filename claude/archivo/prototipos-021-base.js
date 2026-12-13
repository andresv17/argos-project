/* Selector de ancho del viewport simulado (320/1024/1280) y de estado. Solo prototipo, sin red. */
document.querySelectorAll('[data-vp-bar]').forEach(function(bar){
  bar.addEventListener('click',function(e){var b=e.target.closest('button[data-w]');if(!b)return;
    document.querySelectorAll('.viewport').forEach(function(v){v.dataset.w=b.dataset.w});
    bar.querySelectorAll('button').forEach(function(x){x.setAttribute('aria-pressed',String(x===b))});});
});
