/* Wisontvangst alleen in dit tabgeheugen. Geen achtergrondretry, opslag of
   nieuwe wisopdracht. De bestaande API en sessie-eigenaar blijven leidend. */
  var fluisterWisHerstel;
  function wisHerstelBijSessie(){
    if (fluisterWisHerstel) fluisterWisHerstel.reset();
    const el = $('#fluisterWrap'); if (el) el.innerHTML = '';
  }
  function maakFluisterWisHerstel(api){
    let pending = null, bezig = null, melding = '', eigenaar = null;
    const binding = () => ({ token: api.token, generatie: api.sessieVersie() });
    const actueel = b => !!b && !!b.token && api.live && b.token === api.token && b.generatie === api.sessieVersie();
    function reset(){ pending = null; bezig = null; melding = ''; eigenaar = null; }
    function stand(){
      if (eigenaar && !actueel(eigenaar)) reset();
      return { wacht: !!pending, bezig: !!bezig, melding };
    }
    function vang(e, b){
      if (!actueel(b)) return false;
      if (e?.status !== 503 || e.data?.opslagUitkomst !== 'onzeker' ||
          typeof e.data.wisOntvangst !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(e.data.wisOntvangst)) return false;
      eigenaar = b; pending = { ...b, ontvangst: e.data.wisOntvangst }; melding = ''; return true;
    }
    async function bevestig(){
      stand(); if (!pending || bezig || !actueel(pending)) return false;
      const p = pending; bezig = p;
      try {
        const r = await api.call('/api/fluister/vergeet', { wat: 'bevestig', wisOntvangst: p.ontvangst });
        if (!actueel(p) || bezig !== p) return false;
        if (r?.ok !== true || r.herbevestigd !== true) throw new Error('Onbevestigd');
        pending = null; melding = 'bevestigd';
      } catch(e){
        if (!actueel(p) || bezig !== p) return false;
        if (e.status === 409) { pending = null; melding = 'vervallen'; }
        else melding = 'onzeker';
      } finally { if (bezig === p) bezig = null; }
      return true;
    }
    function sluit(){ if (!bezig) reset(); }
    return { binding, actueel, stand, vang, bevestig, sluit, reset };
  }
  function fluisterHerstelHtml(s){
    if (!s.wacht && !s.melding) return '';
    const tekst = s.melding === 'bevestigd'
      ? T('fl.herstel.ok','De opslag is bevestigd. Nieuwe informatie is behouden.')
      : s.melding === 'vervallen'
      ? T('fl.herstel.vervallen','Deze ontvangst is niet meer beschikbaar. Er is niets opnieuw gewist. Bekijk uw actuele geheugen.')
      : T('fl.herstel.onzeker','De opslag is nog niet bevestigd. Bevestigen controleert de eerdere wisbewerking en bewaart de huidige toestand. Nieuwe informatie wordt niet opnieuw gewist.');
    return '<div class="h-mt50" data-wisherstel><p role="status" aria-live="polite" tabindex="-1" data-wisstatus>' + esc(tekst) + '</p>' +
      (s.wacht ? '<button type="button" class="chip js-wisbevestig"' + (s.bezig ? ' disabled aria-busy="true"' : '') + '>' +
        T('fl.herstel.bevestig','Opslag bevestigen') + '</button> ' : '') +
      '<button type="button" class="chip js-wissluit"' + (s.bezig ? ' disabled' : '') + '>' + T('fl.herstel.sluit','Melding sluiten') + '</button></div>';
  }

  // de knop waar de focus op stond is weg: niet terug naar het begin van de pagina
  async function naarFluisterKop(){
    await renderFluister();
    const k = $('#fluisterWrap [data-flkop]'); if (k) k.focus();
  }
  async function verversFluisterHerstel(herstel, eigenaar){
    await renderFluister();
    if (herstel.actueel(eigenaar)) { const s = $('#fluisterWrap [data-wisstatus]'); if (s) s.focus(); }
  }
  function bindFluisterHerstel(el, herstel, eigenaar){
    el.querySelectorAll('.js-wisbevestig').forEach(b => b.addEventListener('click', async () => {
      if (!herstel.actueel(eigenaar)) return;
      b.disabled = true; b.setAttribute('aria-busy', 'true');
      if (await herstel.bevestig()) await verversFluisterHerstel(herstel, eigenaar);
    }));
    el.querySelectorAll('.js-wissluit').forEach(b => b.addEventListener('click', () => {
      if (!herstel.actueel(eigenaar) || herstel.stand().bezig) return;
      herstel.sluit(); naarFluisterKop();
    }));
  }
