/* HET BOUWDOEK -- een ontwerp uit blokken bewerken: volgorde, slepen, versies per toestel,
   beeld kiezen en kleuren. Eén keer voor de website-maker, de website-studio en de
   homepage van de redactie; de blokken zelf staan in bouwdoek-blok.js.

   Het scherm houdt zijn eigen ontwerp en zijn eigen opslag:
     ontwerp()   geeft het ontwerp zoals het nu is (het scherm mag het vervangen)
     stijl()     thema, accent en kleuren van het doek; standaard het ontwerp zelf
     woorden()   beginteksten van nieuwe blokken
     types       extra bloktypes van dit scherm, met hun vorm in blok(sectie, blok, zoals getoond, h)
     klasse      de klasse van een blok op het doek
   Er wordt hier niets bewaard en geen server aangeroepen. */
(function () {
  'use strict';
  const B = window.RTGBouwblok, $ = s => document.querySelector(s);
  const teken = (pad) => '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + pad + '</svg>';
  const OOG = teken('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>');
  const OOG_UIT = teken('<path d="M3 3l18 18"/><path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.1 3.9M6.1 6.1A17 17 0 0 0 2 12s3.5 7 10 7a10.9 10.9 0 0 0 3.9-.7"/>');

  function maak(o) {
    const D = o.ontwerp, stijl = o.stijl || D, types = B.TYPES.concat(o.types || []);
    const st = { bewerk: true, apparaat: 'desktop' };
    let kiest = null;
    const basis = () => st.apparaat === 'desktop';
    const nieuw = t => B.nieuw(t, o.woorden ? o.woorden() : null);

    /* Per toestel een eigen tekst (varianten) en volgorde; desktop is de basis. */
    const eigen = b => !basis() && b.varianten && b.varianten[st.apparaat];
    const zicht = b => (eigen(b) ? Object.assign({}, b, eigen(b)) : b);
    const heeftEigen = b => !!eigen(b) && Object.keys(eigen(b)).length > 0;
    function ordening() {
      const d = D(), vs = d.volgorde && d.volgorde[st.apparaat];
      if (basis() || !Array.isArray(vs) || !vs.length) return d.blokken.slice();
      const over = new Map(d.blokken.map(b => [b.id, b])), uit = [];
      for (const id of vs) if (over.has(id)) { uit.push(over.get(id)); over.delete(id); }
      return uit.concat([...over.values()]);
    }
    function zetVeld(b, f, val) {
      if (basis()) { b[f] = val; return; }
      b.varianten = b.varianten || {};
      const ov = b.varianten[st.apparaat] = b.varianten[st.apparaat] || {};
      if (String(val) === String(b[f] == null ? '' : b[f])) delete ov[f]; else ov[f] = val;
      if (!Object.keys(ov).length) wisEigen(b);
    }
    function wisEigen(b) { if (b.varianten) { delete b.varianten[st.apparaat]; if (!Object.keys(b.varianten).length) delete b.varianten; } }
    function zetVolgorde(ids) {
      const d = D();
      if (basis()) { const per = new Map(d.blokken.map(b => [b.id, b])); d.blokken = ids.map(id => per.get(id)); }
      else { d.volgorde = d.volgorde || {}; d.volgorde[st.apparaat] = ids; }
      render();
    }
    const elkeVolgorde = fn => { const v = D().volgorde; if (v) Object.keys(v).forEach(k => { if (Array.isArray(v[k])) v[k] = fn(v[k]); }); };
    function verplaats(p, d) {
      const ids = ordening().map(b => b.id), j = p + d;
      if (j < 0 || j >= ids.length) return;
      [ids[p], ids[j]] = [ids[j], ids[p]]; zetVolgorde(ids);
    }
    function herorden(van, naar) { const ids = ordening().map(b => b.id), [x] = ids.splice(van, 1); ids.splice(naar, 0, x); zetVolgorde(ids); }
    function voegToe(t) { const b = nieuw(t); D().blokken.push(b); elkeVolgorde(a => a.concat(b.id)); render(); }
    function dupliceer(b) {
      const kopie = JSON.parse(JSON.stringify(b)); kopie.id = RTGId('b');
      D().blokken.splice(D().blokken.indexOf(b) + 1, 0, kopie);
      elkeVolgorde(a => { const i = a.indexOf(b.id), uit = a.slice(); uit.splice(i >= 0 ? i + 1 : uit.length, 0, kopie.id); return uit; });
      render();
    }
    function verwijder(b) { D().blokken = D().blokken.filter(x => x !== b); elkeVolgorde(a => a.filter(id => id !== b.id)); render(); }
    function wisselZicht(b) { const s = new Set(b.verberg || []); if (!s.delete(st.apparaat)) s.add(st.apparaat); b.verberg = [...s]; render(); }

    function veld(waarde, zet, meer) {
      const e = document.createElement(meer ? 'div' : 'span'); e.textContent = waarde || '';
      if (st.bewerk) {
        e.contentEditable = 'true'; e.className = 'bew'; e.spellcheck = false;
        e.addEventListener('blur', () => zet(e.textContent));
        e.addEventListener('keydown', ev => { if (!meer && ev.key === 'Enter') { ev.preventDefault(); e.blur(); } });
      }
      return e;
    }
    function balk(b, p) {
      const rij = B.el('div', 'bwbalk'), weg = (b.verberg || []).includes(st.apparaat);
      const knop = (tekst, klasse, titel, fn, svg) => {
        const x = B.el('button', klasse); x.type = 'button'; x.title = titel; x.setAttribute('aria-label', titel);
        if (svg) x.innerHTML = tekst; else x.textContent = tekst;
        x.addEventListener('click', ev => { ev.stopPropagation(); fn(); }); rij.appendChild(x);
      };
      knop('↑', '', 'Omhoog', () => verplaats(p, -1));
      knop('↓', '', 'Omlaag', () => verplaats(p, 1));
      knop('⧉', '', 'Dupliceren', () => dupliceer(b));
      knop(weg ? OOG_UIT : OOG, weg ? 'aan' : '', (weg ? 'Weer tonen op ' : 'Verbergen op ') + st.apparaat, () => wisselZicht(b), true);
      if (heeftEigen(b)) knop('↺', '', 'Tekst gelijk aan de basisversie maken', () => { wisEigen(b); render(); });
      knop('×', 'weg', 'Verwijderen', () => verwijder(b));
      return rij;
    }
    function blokEl(b, p) {
      const s = B.el('section', 'wb-blok ds-webblok__blok' + (o.klasse ? ' ' + o.klasse : '')); s.dataset.p = p;
      if (st.bewerk) {
        s.draggable = true;
        s.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', p); s.classList.add('sleep'); });
        s.addEventListener('dragend', () => s.classList.remove('sleep'));
        s.addEventListener('dragover', e => e.preventDefault());
        s.addEventListener('drop', e => { e.preventDefault(); const van = parseInt(e.dataTransfer.getData('text/plain'), 10); if (!isNaN(van)) herorden(van, p); });
      }
      const h = {
        bewerk: st.bewerk, render, los: veld, veld: (w, naam, meer) => veld(w, v => zetVeld(b, naam, v), meer),
        beeld: (src, alt, zet) => { const blokBeeld = document.createElement('img'); blokBeeld.src = src; blokBeeld.alt = alt; if (st.bewerk) blokBeeld.addEventListener('click', () => kiesBeeld(zet)); return blokBeeld; }
      };
      if (B.VORM[b.type]) B.VORM[b.type](s, b, zicht(b), h); else if (o.blok) o.blok(s, b, zicht(b), h);
      (b.verberg || []).forEach(t => s.classList.add('v-weg-' + t));
      s.hidden = !st.bewerk && (b.verberg || []).includes(st.apparaat);
      if (st.bewerk) {
        const weg = (b.verberg || []).includes(st.apparaat);
        if (weg) s.classList.add('dim');
        if (weg || heeftEigen(b)) { const l = B.el('div', weg ? 'vlabel' : 'vlabel var'); l.textContent = (weg ? 'Verborgen op ' : 'Eigen tekst op ') + st.apparaat; s.appendChild(l); }
        s.appendChild(balk(b, p));
      }
      return s;
    }
    function render() {
      const doek = $('#doek'); if (!doek) return;
      B.kleur(doek, stijl());
      doek.style.maxWidth = B.APPARATEN.find(d => d.k === st.apparaat).w + 'px';
      doek.className = 'doek ds-webblok ds-bouwdoek' + (st.bewerk ? ' bewerk' : '') + (basis() ? '' : ' mobielkader'); doek.textContent = '';
      const lijst = ordening();
      if (!lijst.length) { const l = B.el('div', 'leegdoek'); l.textContent = 'Leeg doek. Klik op "+ Blok" om te beginnen.'; doek.appendChild(l); }
      lijst.forEach((b, p) => doek.appendChild(blokEl(b, p)));
    }

    function kiesBeeld(zet) { kiest = zet; $('#beeldSheet').showModal(); }
    function zetApparaat(k) {
      st.apparaat = B.APPARATEN.some(d => d.k === k) ? k : 'desktop';
      document.querySelectorAll('#apparaten button').forEach(b => b.classList.toggle('aan', b.dataset.a === st.apparaat));
      const n = $('#versienoot');
      if (n) { n.hidden = basis(); if (!basis()) n.textContent = 'Je bewerkt de ' + st.apparaat + '-versie: tekst en volgorde die je hier aanpast gelden alleen op ' + st.apparaat + '. Desktop is de basis.'; }
      render();
    }
    function zetBewerk(aan) {
      st.bewerk = aan; const k = $(o.bewerkKnop || '#bewerkKnop');
      if (k) { k.textContent = aan ? 'Voorbeeld' : 'Bewerken'; k.classList.toggle('aan', !aan); }
      render();
    }
    return { st, types, nieuw, render, zetApparaat, zetBewerk, voegToe, kiesBeeld,
      kies: src => { if (kiest) { kiest(src); render(); } $('#beeldSheet').close(); } };
  }
  window.RTGBouwdoek = { maak };
})();
