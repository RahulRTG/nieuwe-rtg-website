/* Modelvrije briefhulp en regelgewijs voorlezen met de bestaande rechten en opslag. */
  function zetSpraak(media, adres) {
    if (!(media instanceof HTMLMediaElement)) return;
    media.src = adres;
  }

  /* Modelvrije briefopbouw en klassiek voorlezen delen de Office-rechten en
     opslag. Geluid is tijdelijk; nooit browser-speech of een fallbackmodel. */
  var regelUrl = null, regelStart = null, regelVersie = null, hulpGeneratie = 0;
  function stopRegelSpraak() {
    hulpGeneratie++;
    $('#regelAudio').pause(); $('#regelAudio').removeAttribute('src'); $('#regelAudio').load();
    if (regelUrl) URL.revokeObjectURL(regelUrl);
    regelUrl = null; regelStart = null; regelVersie = null;
    $('#regelTranscript').textContent = '';
    $('#regelSpraak').hidden = true; $('#regelVolgende').hidden = true;
  }
  function hulpKeuze() {
    stopRegelSpraak();
    var opdracht = $('#aiOpdracht').value;
    $('#briefVelden').hidden = opdracht !== 'brief';
    $('#formuleVelden').hidden = opdracht !== 'formule';
    $('#aiVraag').hidden = ['brief', 'formule', 'voorlezen', 'vaste-vertaling'].includes(opdracht);
    $('#aiUit').value = ''; $('#aiHerkomst').textContent = opdracht === 'vaste-vertaling'
      ? 'Alleen volledige boodschappen uit het vaste woordenboek, bijvoorbeeld Hallo! en Bedankt!, elk op een eigen regel. Onbekende tekst wordt niet vertaald. Geen AI, ook niet als AI aan staat.' : '';
    $('#aiToepas').classList.add('office-verborgen');
    $('#aiVraagBtn').textContent = opdracht === 'voorlezen' ? 'Maak voorleesgeluid' : 'Maak voorstel';
  }
  function hulpVraag() {
    if ($('#aiOpdracht').value === 'formule') {
      var bewerking = $('#formuleBewerking').value;
      if (bewerking === 'afronden') return { bewerking: bewerking, cel: $('#formuleCel').value, decimalen: Number($('#formuleDecimalen').value) };
      if (bewerking === 'als') return { bewerking: bewerking, cel: $('#formuleCel').value,
        operator: $('#formuleOperator').value, drempel: $('#formuleDrempel').value, ja: $('#formuleJa').value, nee: $('#formuleNee').value };
      return { bewerking: bewerking, van: $('#formuleVan').value, tot: $('#formuleTot').value };
    }
    if ($('#aiOpdracht').value !== 'brief') return $('#aiVraag').value;
    return { ontvanger: $('#briefOntvanger').value, onderwerp: $('#briefOnderwerp').value,
      feiten: $('#briefFeiten').value, vervolg: $('#briefVervolg').value, afzender: $('#briefAfzender').value };
  }
  async function leesRegelDeel(start) {
    if (!open) return;
    var did = open.id, generatie = ++hulpGeneratie;
    $('#regelAudio').pause(); $('#regelVolgende').hidden = true;
    $('#aiHerkomst').textContent = 'Klassiek voorleesgeluid maken…';
    try {
      if (vuil && await bewaarNu() === false) return;
      var r = await api('ai', { id: did, opdracht: 'voorlezen', vraag: { start: start } });
      if (!open || open.id !== did || generatie !== hulpGeneratie) return;
      if (r.body.error) { stopRegelSpraak(); $('#aiHerkomst').textContent = r.body.error; return; }
      if (start && regelVersie !== r.body.gewijzigd) {
        stopRegelSpraak(); $('#aiHerkomst').textContent = 'Het document is gewijzigd. Start opnieuw vanaf het begin.'; return;
      }
      if (regelUrl) URL.revokeObjectURL(regelUrl);
      regelUrl = URL.createObjectURL(new Blob([bytesVan(r.body.audio)], { type: r.body.mime }));
      zetSpraak(document.getElementById('regelAudio'), regelUrl); $('#regelSpraak').hidden = false;
      $('#regelTranscript').textContent = r.body.transcript;
      regelStart = r.body.volgende; regelVersie = r.body.gewijzigd;
      $('#regelVolgende').hidden = regelStart === null;
      $('#aiHerkomst').textContent = 'Zonder AI · ' + r.body.label + ' · tekstpositie ' + (start + 1) +
        ' tot ' + (regelStart === null ? r.body.totaal : regelStart) + ' van ' + r.body.totaal + '.';
    } catch (e) {
      if (generatie === hulpGeneratie) { stopRegelSpraak(); $('#aiHerkomst').textContent = 'Voorlezen niet gelukt. Probeer opnieuw.'; }
    }
  }
  $('#aiOpdracht').addEventListener('change', hulpKeuze);
  $('#formuleBewerking').addEventListener('change', function () {
    var soort = this.value, enkel = ['afronden', 'als'].includes(soort);
    $('#formuleBereik').hidden = enkel; $('#formuleEnkel').hidden = !enkel;
    $('#formuleAfronden').hidden = soort !== 'afronden'; $('#formuleAls').hidden = soort !== 'als';
  });
  $('#formuleVelden').addEventListener('input', function () {
    hulpGeneratie++; $('#aiUit').value = ''; $('#aiHerkomst').textContent = ''; $('#aiToepas').classList.add('office-verborgen');
  });
  $('#regelVolgende').addEventListener('click', function () { if (regelStart !== null) leesRegelDeel(regelStart); });
  window.addEventListener('pagehide', stopRegelSpraak);
