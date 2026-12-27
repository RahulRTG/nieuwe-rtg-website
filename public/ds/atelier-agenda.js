/* Lokale agenda en conceptberichten van de ontwerpreview. */
(() => {
  'use strict';
  const status = document.getElementById('atelierStatus');
  document.getElementById('berichtformulier').addEventListener('submit', e => {
    e.preventDefault();
    const veld = document.getElementById('bericht');
    if (!veld.value.trim()) return;
    const bericht = document.createElement('p');
    bericht.className = 'ds-reisregie__message ds-reisregie__message--eigen';
    bericht.textContent = veld.value.trim();
    const label = document.createElement('small');
    label.textContent = 'Lokaal voorbeeld · Niet verstuurd';
    bericht.append(label);
    document.getElementById('gespreksstroom').append(bericht);
    veld.value = '';
    status.textContent = 'Uw conceptbericht staat alleen in dit geopende ontwerp. Er is niets verstuurd.';
  });
  document.querySelectorAll('[data-dag]').forEach(knop => knop.addEventListener('click', () => {
    const dag = Number(knop.dataset.dag), groep = knop.dataset.groep;
    document.querySelectorAll(`[data-dag][data-groep="${groep}"]`).forEach(b => b.setAttribute('aria-pressed', String(b === knop)));
    document.querySelector(`[data-programma="${groep}"]`).hidden = dag !== 17;
    document.querySelector(`[data-open-dag="${groep}"]`).hidden = dag === 17;
    if (groep === 'agenda') {
      document.getElementById('dagtitel').textContent = `${['Zaterdag', 'Zondag', 'Maandag', 'Dinsdag'][dag - 17]} ${dag} april`;
      document.getElementById('daguitleg').textContent = dag === 17 ? 'Aankomst en een eerste kennismaking' : 'Nog geen activiteiten gepland';
    }
  }));
})();
