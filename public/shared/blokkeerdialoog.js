/* BLOKKEREN OF MELDEN -- één dialoog voor Vonk en Rendez-vous.

   Iemand kwijt willen werkt overal hetzelfde: blokkeren kan zonder uitleg, melden vraagt
   een reden, en een tweede tik doet niets zolang de eerste loopt (anders ligt dezelfde
   melding er twee keer). Mislukt het, dan blijft de dialoog open met de reden erin.
   RTGBlokkeerdialoog({ blokkeer(wie, reden), meld, klaar }) geeft open(wie, naam). */
'use strict';
window.RTGBlokkeerdialoog = function ({ blokkeer, meld, klaar }) {
  const $ = id => document.getElementById(id), knoppen = [$('blockOnly'), $('blockReport')];
  let wie = null, bezig = false;
  async function doe(melden) {
    const reden = $('safetyReason').value.trim();
    if (!wie || bezig) return;
    if (melden && !reden) { meld('Vul kort een reden in voor RTG.'); return; }
    bezig = true; knoppen.forEach(k => { k.disabled = true; });
    try {
      await blokkeer(wie, melden ? reden : '');
      $('safetyDialog').close();
      meld(melden ? 'Geblokkeerd en veilig gemeld bij RTG.' : 'Geblokkeerd. Jullie zien elkaar niet meer.');
      await klaar();
    } catch (e) { meld(e.message); } finally { bezig = false; knoppen.forEach(k => { k.disabled = false; }); }
  }
  knoppen.forEach((k, i) => k.addEventListener('click', e => { e.preventDefault(); doe(i === 1); }));
  return function open(iemand, naam) {
    wie = iemand; $('safetyReason').value = '';
    $('safetyTitle').textContent = naam + ' blokkeren?'; $('safetyDialog').showModal();
  };
};
