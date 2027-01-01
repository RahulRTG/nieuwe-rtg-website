'use strict';
/* RTG MALL, EEN ARTIKEL VAN EEN WINKEL BESTELLEN: kleur en maat, aantal, koerier of post,
   adres, en dan pas het bedrag. Prijs, voorraad en bezorgkosten komen van de server
   (server/kern/modebezorg/). Zonder bezorgende winkel staat er geen knop.
   `$`, `api`, `esc`, `meld`, `bedrag`, `betaalStap` en `HUIDIG` uit mall.html. */
const winkelWijzen = (b) => (b ? [b.koerier && ['koerier', 'Met een koerier', b.koerier.kosten], b.post && ['post', 'Per post', b.post.kosten]].filter(Boolean) : []);
const winkelKoopbaar = (a, b) => !!(winkelWijzen(b).length && (a.beschikbaar || []).length && !(a.drop && a.drop.releaseMs > Date.now()));

function koopArtikel(code, a, bezorgen) {
  const wrap = document.createElement('div');
  wrap.className = 'blad open'; wrap.style.zIndex = '40';
  wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', 'Artikel bestellen');
  const kies = (id, label, opties) => '<label class="opties" for="' + id + '">' + label + '</label><select class="veld ds-winkel__veldruimte" id="' + id + '">' + opties + '</select>';
  wrap.innerHTML = '<div class="blad-kop"><button class="terug" id="waTerug" aria-label="Sluit bestelling">← Terug</button>' +
    '<div><div class="ey s-z2auej">Bestellen</div><h1 class="s-1ik90f3">' + esc(a.naam) + '</h1></div></div>' +
    '<div class="art s-hlytrm"><div class="kaart">' +
      kies('waMaat', 'Kleur en maat', a.beschikbaar.map((v) => '<option value="' + esc(v.vsku) + '">' + esc(v.kleur + ', ' + v.maat) + '</option>').join('')) +
      '<label class="opties" for="waAantal">Aantal</label><input class="veld ds-winkel__veldruimte" id="waAantal" type="number" min="1" max="10" value="1">' +
      kies('waWijze', 'Bezorgen', winkelWijzen(bezorgen).map((w) => '<option value="' + w[0] + '">' + esc(w[1] + ' (' + bedrag(w[2]) + ')') + '</option>').join('')) +
      '<label class="opties" for="waAdres">Bezorgadres</label><textarea class="veld s-1059wtf" id="waAdres" rows="3" maxlength="160" autocomplete="street-address" placeholder="Zoals het op het pakket moet staan"></textarea>' +
      '<button class="knop s-186m9vs" id="waBevestig">Bekijk het totaal</button>' +
      '<p class="opties ds-winkel__toelichting" id="waUitleg" role="status">Bezorgen is gratis vanaf ' + bedrag(bezorgen.gratisVanaf) + '. U betaalt vooraf met RTG Pay. De winkel ziet uw codenaam en wat u als adres invult.</p>' +
    '</div></div>';
  document.body.appendChild(wrap);
  wrap.querySelector('#waTerug').addEventListener('click', () => wrap.remove());
  const veld = (id) => wrap.querySelector(id), sleutel = RTGIdem('mall-artikel');
  betaalStap(wrap, { knop: '#waBevestig', aantal: '#waAantal', uitleg: '#waUitleg', opnieuw: ['#waMaat', '#waWijze'],
    doe: (aantal, totaal) => api('/api/mode/bezorg/aanvraag', { supplierCode: code, items: [{ vsku: veld('#waMaat').value, aantal: Number(aantal) }],
      wijze: veld('#waWijze').value, adres: veld('#waAdres').value.trim(), totaal, sleutel: [sleutel, veld('#waMaat').value, aantal, veld('#waWijze').value].join('-') }),
    klaar: () => { wrap.remove(); meld('Betaald en besteld. U volgt de bestelling in Mijn Mall.'); } });
}
