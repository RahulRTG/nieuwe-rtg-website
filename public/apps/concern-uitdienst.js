/* RTG Concern: UIT DIENST, in twee stappen (eerst tonen, dan doen), en wat er daarna
   nog openstaat. Een dienstverband beeindigen sluit geen toegang en andersom; dit blok
   toont het verschil per persoon en laat de eigenaar elke stap zelf zetten. */
'use strict';
(function () {
  function vak(gelijk, esc) {
    if (!gelijk) return '';
    const dag = (d) => String(d || '').split('-').reverse().join('-');
    const toegang = (gelijk.nogToegang || []).map(p => '<div class="regel"><strong>' + esc(p.naam) + '</strong>' +
      '<span class="meta">uit dienst per ' + esc(dag(p.einde)) + ', kan nog bij ' + esc(p.zaak) + '</span><span class="sp"></span>' +
      (p.zelf ? '<span class="meta">Dit bent u zelf</span>'
        : '<button class="knop" data-toegang-dicht="' + esc(p.staffId) + '" data-code="' + esc(p.code) + '" data-naam="' + esc(p.naam) + '" data-zaak="' + esc(p.zaak) + '">Toegang sluiten</button>') + '</div>').join('');
    const dienst = (gelijk.nogDienst || []).map(p => '<div class="regel"><strong>' + esc(p.naam) + '</strong>' +
      '<span class="meta">weg bij ' + esc(p.zaak) + ', dienstverband (' + esc(p.rol) + ') loopt nog</span><span class="sp"></span>' +
      '<button class="knop" data-dienst-einde="' + esc(p.employment) + '" data-naam="' + esc(p.naam) + '">Dienstverband beëindigen</button></div>').join('');
    return '<div class="vak" id="uitdienstVak"><h2>Uit dienst</h2>' +
      '<div id="uitdienstPaneel" role="status" aria-live="polite"><p class="subtxt">Kies bij Mensen wie er uit dienst gaat.</p></div>' +
      (toegang || dienst ? '<p class="subtxt r8">Dit loopt nog niet gelijk. Er verandert niets zonder uw keuze.</p><div class="lijst">' + toegang + dienst + '</div>' : '') + '</div>';
  }

  function knopen({ api, meld, herlaad, esc, $, entiteit }) {
    const paneel = $('#uitdienstPaneel'); if (!paneel) return;
    let bezig = false;
    /* Een handeling tegelijk, en daarna het scherm opnieuw van de server. */
    const doe = async (werk, klaar) => {
      if (bezig) return; bezig = true;
      try { await werk(); meld(klaar); await herlaad(); } catch (e) { meld(e.message); } finally { bezig = false; }
    };
    document.querySelectorAll('[data-uitdienst]').forEach(b => b.addEventListener('click', async () => {
      const persoon = b.getAttribute('data-uitdienst');
      let r; try { r = await api('uitdienst/beeld', { entiteit, persoon }); } catch (e) { return meld(e.message); }
      paneel.innerHTML = '<p><strong>' + esc(b.getAttribute('data-naam')) + '</strong>: ' +
        r.werkrelaties.map(w => esc(w.rol) + (w.vestiging ? ' bij ' + esc(w.vestiging) : '')).join(', ') + '</p>' +
        (r.aandacht || []).map(t => '<p class="subtxt">' + esc(t) + '</p>').join('') +
        '<label class="veld">Laatste werkdag<input type="date" id="uitdienstPer" value="' + new Date().toLocaleDateString('sv-SE') + '"></label>' +
        '<div class="rij r8"><button class="knop prim" id="uitdienstDoe">Dienstverband beëindigen</button>' +
        '<button class="knop" id="uitdienstNiet">Annuleren</button></div>';
      paneel.scrollIntoView({ block: 'center' });
      $('#uitdienstNiet').addEventListener('click', () => { paneel.replaceChildren(); });
      $('#uitdienstDoe').addEventListener('click', () => doe(
        () => api('uitdienst/doe', { entiteit, persoon, per: $('#uitdienstPer').value }),
        'Dienstverband beëindigd. De medewerker krijgt bericht.'));
    }));
    document.querySelectorAll('[data-toegang-dicht]').forEach(b => b.addEventListener('click', () => {
      if (!confirm(b.dataset.naam + ' kan dan niet meer bij ' + b.dataset.zaak + '. Loonstroken blijven leesbaar. Doorgaan?')) return;
      doe(() => api('toegang/intrek', { entiteit, code: b.dataset.code, staffId: Number(b.dataset.toegangDicht) }), 'Toegang gesloten.');
    }));
    document.querySelectorAll('[data-dienst-einde]').forEach(b => b.addEventListener('click', () => {
      if (!confirm('Het dienstverband van ' + b.dataset.naam + ' vandaag beëindigen?')) return;
      doe(() => api('mens/uitdienst', { employment: b.dataset.dienstEinde }), 'Dienstverband beëindigd. De medewerker krijgt bericht.');
    }));
  }
  window.ConcernUitdienst = { vak, knopen };
})();
