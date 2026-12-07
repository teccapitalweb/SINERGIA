(() => {
  const vista = document.querySelector('[data-certificado-ampliar]');
  const dialogo = document.getElementById('certificado-ampliado');
  const imagen = dialogo?.querySelector('img');
  if (!vista || !imagen || typeof dialogo.showModal !== 'function') return;

  vista.setAttribute('aria-haspopup', 'dialog');
  vista.setAttribute('aria-controls', dialogo.id);
  vista.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    imagen.src = vista.href;
    dialogo.showModal();
  });
})();
