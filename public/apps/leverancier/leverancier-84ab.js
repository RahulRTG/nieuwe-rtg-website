  /* Alleen een voorstel: dezelfde werkvormenbron, geen lokale bedrijfsopslag.
     Oude antwoorden mogen een vervangen scherm of sessie niet vullen. */
  function koppelBedrijfsprofiel(el) {
    const kaart = el.querySelector('#bedrijfsprofiel');
    if (!kaart) return;
    const open = kaart.querySelector('[data-dna-open]'), inhoud = kaart.querySelector('[data-dna-inhoud]');
    const token = API.token;
    const actueel = () => kaart.isConnected && API.token === token && actor().manager;
    let profiel, keuzes, aanvraag = 0;
    open.addEventListener('click', async () => {
      const ronde = ++aanvraag;
      open.disabled = true;
      inhoud.textContent = T('dna.laden','Bedrijfsprofiel laden…');
      try {
        const r = await API.call('/supplier/werkvormen', {});
        if (!actueel() || ronde !== aanvraag) return;
        profiel = r.profiel; keuzes = r.voorstelKeuzes;
        const handmatig = new Set(r.vormen.filter(v => v.handmatig).map(v => v.id));
        inhoud.innerHTML = '<p>'+esc(T('dna.nu','Huidige activiteiten'))+': '+r.vormen.map(v => esc(v.label)).join(', ')+'.</p>'+
          '<form data-dna-form><fieldset><legend>'+esc(T('dna.keuze','Handmatige aanvullingen vergelijken'))+'</legend>'+
          keuzes.map(k => '<label class="room-row"><span>'+esc(k.label)+'</span><input type="checkbox" name="werkvorm" value="'+esc(k.id)+'"'+(handmatig.has(k.id)?' checked':'')+'></label>').join('')+
          '</fieldset><p>'+esc(T('dna.grens','Dit schakelt niets in of uit. Automatisch afgeleide activiteiten blijven bestaan zolang hun bron bestaat.'))+'</p>'+
          '<button class="obtn" type="submit">'+esc(T('dna.vergelijk','Vergelijk voorstel'))+'</button></form><div data-dna-resultaat role="status" aria-live="polite"></div>';
        inhoud.querySelector('form').addEventListener('submit', vergelijk);
        inhoud.querySelector('form').addEventListener('change', () => {
          ++aanvraag;
          inhoud.querySelector('[data-dna-resultaat]').textContent = T('dna.opnieuw','Keuze gewijzigd. Vergelijk opnieuw.');
        });
      } catch (e) { if (actueel() && ronde === aanvraag) inhoud.textContent = e.message; }
      finally { if (actueel()) open.disabled = false; }
    });
    async function vergelijk(e) {
      e.preventDefault();
      if (!actueel()) return;
      const ronde = ++aanvraag, resultaat = inhoud.querySelector('[data-dna-resultaat]');
      const extraVormen = Array.from(inhoud.querySelectorAll('input[name="werkvorm"]:checked')).map(x => x.value);
      resultaat.textContent = T('dna.rekenen','Voorstel vergelijken…');
      try {
        const r = await API.call('/supplier/werkvormen/voorstel', { profielVersie: profiel.versie, extraVormen });
        if (!actueel() || ronde !== aanvraag) return;
        const namen = ids => ids.map(id => (keuzes.find(k => k.id === id) || {}).label || id).join(', ') || T('dna.geen','geen');
        resultaat.textContent = T('dna.resultaat','Voorstel, niets geactiveerd.')+' '+
          T('dna.erbij','Activiteiten erbij')+': '+namen(r.verschil.activiteitenToegevoegd)+'. '+
          T('dna.eraf','Activiteiten eraf')+': '+namen(r.verschil.activiteitenVerwijderd)+'. '+
          T('dna.bron','Andere onderbouwing')+': '+namen(r.verschil.activiteitenGewijzigd)+'. '+
          T('dna.controle','Vergunningen, rechten, abonnement en operationele inrichting zijn hiermee niet beoordeeld.');
      } catch (fout) { if (actueel() && ronde === aanvraag) resultaat.textContent = fout.message; }
    }
  }
