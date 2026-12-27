/* Merkdossier en agentformulier van dezelfde marketingbalie. Versie en gekozen
   uitgangen horen bij dit formulier; transport, meldingen en balieverversing
   komen van het hoofdscherm. Deze fabriek doet zelf geen verzoek bij laden. */
function maakMarketingDossier({ $, esc, api, meld, laadBalie, UITGANG }) {
  const AGENT_UITGANGEN = { post: ['salon', 'extern'], mail: ['rtmail'], pagina: ['website'] };
  let dossierVersie = 0;
  let dossierUitgangen = [];

  /* De uitgangskeuze wordt gedeeld door merkdossier en agentformulier. */
  function vulAgentUitgangen() {
    const mogelijk = AGENT_UITGANGEN[$('#agentId').value] || [];
    const kan = mogelijk.filter((u) => dossierUitgangen.includes(u));
    $('#agentUitgang').innerHTML = kan.length
      ? kan.map((u) => '<option value="' + esc(u) + '">' + esc(UITGANG[u]) + '</option>').join('')
      : '<option value="">Zet eerst een passende uitgang aan in het merkdossier</option>';
    $('#agentSchrijf').disabled = !kan.length;
  }


  const regels = (id) => $(id).value.split('\n').map((s) => s.trim()).filter(Boolean);

  /* ---- merkdossier ---- */
  async function laadDossier() {
    const d = await api('/api/supplier/marketing/dossier', {});
    dossierVersie = d.versie;
    const h = d.dossier;
    dossierUitgangen = h ? h.uitgangen : [];
    $('#dossierStand').textContent = h
      ? 'Versie ' + h.versie + ', vastgelegd door ' + h.door + ' op ' + new Date(h.op).toLocaleDateString(document.documentElement.lang || undefined) + '.'
      : 'Nog geen merkdossier. Leg het eerst vast: elke opzet wordt erop gebouwd.';
    $('#dosVorm').value = (h && h.voice.aanspreekvorm) || 'u';
    $('#dosWel').value = h ? h.voice.welWoorden.join('\n') : '';
    $('#dosNiet').value = h ? h.voice.nietWoorden.join('\n') : '';
    $('#dosRegels').value = h ? h.regels.join('\n') : '';
    $('#dosPubliek').value = h ? h.publiek : '';
    $('#dosUitgangen').innerHTML = d.keuzes.uitgangen.map((u) =>
      '<button class="ds-keuze" type="button" data-uitgang="' + esc(u) + '" aria-pressed="' + (dossierUitgangen.includes(u) ? 'true' : 'false') + '">' +
      esc(UITGANG[u] || u) + '</button>').join('');
    $('#huisregels').innerHTML = '<p>Huisregels van RTG, die u niet kunt uitzetten:</p>' +
      d.huisregels.map((r) => '<p>&middot; ' + esc(r.regel) + '</p>').join('');
    vulAgentUitgangen();
  }

  async function bewaarDossier() {
    const b = $('#dosBewaar'); b.disabled = true;
    try {
      await api('/api/supplier/marketing/dossier/zet', {
        versie: dossierVersie,
        voice: { aanspreekvorm: $('#dosVorm').value, welWoorden: regels('#dosWel'), nietWoorden: regels('#dosNiet') },
        regels: regels('#dosRegels'),
        publiek: $('#dosPubliek').value.trim(),
        uitgangen: [...document.querySelectorAll('#dosUitgangen [aria-pressed="true"]')].map((k) => k.dataset.uitgang)
      });
      meld('Het merkdossier is bewaard.');
      await laadDossier();
    } catch (e) { meld(e.message); } finally { b.disabled = false; }
  }

  /* ---- agent ---- */

  async function laatSchrijven() {
    const b = $('#agentSchrijf'); b.disabled = true;
    try {
      const r = await api('/api/supplier/marketing/agent', {
        agent: $('#agentId').value, uitgang: $('#agentUitgang').value,
        onderwerp: $('#agentOnderwerp').value.trim(), kern: $('#agentKern').value.trim(), oproep: $('#agentOproep').value.trim()
      });
      meld((r.werkwijze === 'lokaal model' ? 'Het voorstel ligt op de balie. ' : 'De opzet ligt op de balie. ') + (r.uitleg || ''));
      $('#agentOnderwerp').value = ''; $('#agentKern').value = ''; $('#agentOproep').value = '';
      await laadBalie();
    } catch (e) { meld(e.message); } finally { vulAgentUitgangen(); }
  }

  return { laadDossier, bewaarDossier, laatSchrijven, vulAgentUitgangen };
}
