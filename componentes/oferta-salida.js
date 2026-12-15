const courses = new Map([
  ['biofertilizantes', 'Biofertilizantes'],
  ['cana-de-azucar', 'Caña de Azúcar'],
  ['soluciones-nutritivas', 'Soluciones Nutritivas'],
  ['gerberas', 'Cultivo y Manejo de Gerberas'],
  ['habanero', 'Producción y Manejo de Chile Habanero'],
]);

const pesoOptions = { style: 'currency', currency: 'MXN' };
const pesos = new Intl.NumberFormat('es-MX', { ...pesoOptions, maximumFractionDigits: 0 });
const pesosWithCents = new Intl.NumberFormat('es-MX', pesoOptions);
const mexicoTime = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function formatPesos(cents) {
  return (cents % 100 === 0 ? pesos : pesosWithCents).format(cents / 100);
}

export function createCheckoutExitOffer({ course, onAccept }) {
  const title = courses.get(course);
  if (!title || typeof window.HTMLDialogElement?.prototype.showModal !== 'function') return null;

  const dialog = document.createElement('dialog');
  dialog.className = 'sinergia-exit-offer';
  dialog.dataset.course = course;
  dialog.setAttribute('aria-labelledby', 'sinergia-exit-title sinergia-exit-course');
  dialog.setAttribute('aria-describedby', 'sinergia-exit-prices sinergia-exit-deadline');
  dialog.innerHTML = `
    <div class="sinergia-exit-offer__layout">
      <div class="sinergia-exit-offer__cover">
        <div class="sinergia-exit-offer__course">
          <span>Sinergia Agrícola</span>
          <p id="sinergia-exit-course"></p>
        </div>
      </div>
      <div class="sinergia-exit-offer__content">
        <form class="sinergia-exit-offer__close" method="dialog">
          <button type="submit" aria-label="Cerrar promoción"><span aria-hidden="true">×</span></button>
        </form>
        <p class="sinergia-exit-offer__saving" data-exit-saving></p>
        <h2 id="sinergia-exit-title" tabindex="-1" autofocus>¡Solo por hoy!</h2>
        <div id="sinergia-exit-prices" class="sinergia-exit-offer__prices">
          <p class="sinergia-exit-offer__listed">De <del data-exit-before></del></p>
          <p class="sinergia-exit-offer__reduced"><span>A solo</span><span class="sinergia-exit-offer__amount"><strong data-exit-price></strong> MXN</span></p>
        </div>
        <p id="sinergia-exit-deadline" class="sinergia-exit-offer__deadline" aria-live="polite"></p>
        <button type="button" class="sinergia-exit-offer__accept" data-exit-accept>Aprovechar promoción <span aria-hidden="true">→</span></button>
        <form class="sinergia-exit-offer__dismiss" method="dialog"><button type="submit">Ahora no</button></form>
      </div>
    </div>`;

  const heading = dialog.querySelector('#sinergia-exit-title');
  const deadline = dialog.querySelector('#sinergia-exit-deadline');
  const accept = dialog.querySelector('[data-exit-accept]');
  const dismiss = dialog.querySelector('.sinergia-exit-offer__dismiss button');
  dialog.querySelector('#sinergia-exit-course').textContent = title;
  let current;
  let expirationTimer;

  function close() {
    current = undefined;
    clearTimeout(expirationTimer);
    if (dialog.open) dialog.close();
  }

  function expire() {
    if (!dialog.open) return;
    deadline.textContent = 'La promoción ha terminado.';
    if (document.activeElement === accept) dismiss.focus();
    accept.disabled = true;
  }

  dialog.addEventListener('close', () => {
    if (!dialog.open) close();
  });
  accept.addEventListener('click', () => {
    if (!dialog.open || !current) return;
    if (current.expiresAt <= Date.now()) {
      expire();
      return;
    }
    const { offer } = current;
    close();
    onAccept(offer);
  });

  function show(offer) {
    const expiresAt = Date.parse(offer?.venceEn);
    const before = offer?.anteriorCentavos;
    const reduced = offer?.ofertaCentavos;
    if (dialog.open || offer?.moneda !== 'MXN' || !Number.isSafeInteger(before) ||
        !Number.isSafeInteger(reduced) || reduced <= 0 || before - reduced !== 7000 ||
        !(expiresAt > Date.now())) return false;

    dialog.querySelector('[data-exit-saving]').textContent = `Ahorras ${formatPesos(before - reduced)} MXN`;
    dialog.querySelector('[data-exit-before]').textContent = formatPesos(before);
    dialog.querySelector('[data-exit-price]').textContent = formatPesos(reduced);
    const until = mexicoTime.format(expiresAt - 1);
    deadline.textContent = `Oferta disponible hasta las ${until} h, hora de Ciudad de México.`;
    accept.disabled = false;
    if (!dialog.isConnected) document.body.append(dialog);
    current = { offer, expiresAt };
    dialog.showModal();
    heading.focus({ preventScroll: true });
    expirationTimer = setTimeout(expire, expiresAt - Date.now());
    return true;
  }

  return { show, close, get open() { return dialog.open; } };
}
