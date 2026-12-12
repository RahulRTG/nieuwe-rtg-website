/* De inhoud van Office-documenten begrenzen per documentsoort. Deze eigenaar
   ontvangt alleen vormgrenzen, zonder documenten, accounts of opslag. */
'use strict';
module.exports = ({ MAX_BYTES, MAX_TITEL, MAX_DIAS, OPMAAK, INDELINGEN, THEMAS, VRAAGSOORTEN, MAX_VRAGEN, VORMEN, MAX_VORMEN, VLAK_B, VLAK_H }) => {
  // de inhoud netjes begrenzen per soort (geen vreemde velden, geen enorme cellen)
  function schoonInhoud(soort, inhoud) {
    if (soort === 'bord') {
      // het bord: lijsten met kaarten, strak geklemd zoals alles hier
      const BORDLABELS = ['geen', 'bordeaux', 'goud', 'grijs'];
      const bron = Array.isArray(inhoud.lijsten) ? inhoud.lijsten : [];
      const lijsten = bron.slice(0, 12).map(l => ({
        id: String((l && l.id) || '').slice(0, 12) || Math.random().toString(36).slice(2, 9),
        titel: String((l && l.titel) || 'Lijst').slice(0, 60),
        kaarten: (Array.isArray(l && l.kaarten) ? l.kaarten : []).slice(0, 100).map(k => ({
          id: String((k && k.id) || '').slice(0, 12) || Math.random().toString(36).slice(2, 9),
          titel: String((k && k.titel) || '').slice(0, 120),
          notitie: String((k && k.notitie) || '').slice(0, 600),
          label: BORDLABELS.includes(k && k.label) ? k.label : 'geen',
          wie: String((k && k.wie) || '').slice(0, 40),
          voor: /^\d{4}-\d{2}-\d{2}$/.test(String((k && k.voor) || '')) ? k.voor : '',
          klaar: !!(k && k.klaar)
        }))
      }));
      return { lijsten };
    }
    if (soort === 'blad') {
      const cellen = {};
      const bron = (inhoud.cellen && typeof inhoud.cellen === 'object') ? inhoud.cellen : {};
      let n = 0;
      for (const [ref, waarde] of Object.entries(bron)) {
        if (!/^[A-Z]{1,2}[0-9]{1,3}$/.test(ref) || n++ > 4000) continue;
        cellen[ref] = String(waarde == null ? '' : waarde).slice(0, 400);
      }
      // de opmaak per cel: alleen de vaste soorten, en alleen voor echte cellen
      const opmaak = {};
      const opBron = (inhoud.opmaak && typeof inhoud.opmaak === 'object') ? inhoud.opmaak : {};
      let m = 0;
      for (const [ref, soortje] of Object.entries(opBron)) {
        if (!/^[A-Z]{1,2}[0-9]{1,3}$/.test(ref) || m++ > 4000) continue;
        if (OPMAAK.includes(soortje)) opmaak[ref] = soortje;
      }
      // dezelfde grenzen als het scherm (apps/office/blad): wie hier strakker
      // klemt, knipt bij het bewaren stilletjes rijen uit andermans blad
      const rijen = Math.min(500, Math.max(1, parseInt(inhoud.rijen, 10) || 20));
      const kolommen = Math.min(60, Math.max(1, parseInt(inhoud.kolommen, 10) || 8));
      return { cellen, opmaak, rijen, kolommen };
    }
    if (soort === 'presentatie') {
      const bron = Array.isArray(inhoud.dias) ? inhoud.dias : [];
      const dias = bron.slice(0, MAX_DIAS).map(x => ({
        indeling: INDELINGEN.includes(x && x.indeling) ? x.indeling : 'punten',
        titel: String((x && x.titel) || '').slice(0, MAX_TITEL),
        tekst: String((x && x.tekst) || '').slice(0, 4000),
        notitie: String((x && x.notitie) || '').slice(0, 2000)
      }));
      return { dias: dias.length ? dias : [{ indeling: 'titel', titel: 'Titelblad', tekst: '', notitie: '' }],
        // een verzonnen thema wordt geen fout maar de standaard: het deck
        // blijft bruikbaar, alleen de kleur valt terug
        thema: THEMAS.includes(inhoud.thema) ? inhoud.thema : 'nacht' };
    }
    if (soort === 'formulier') {
      const bron = Array.isArray(inhoud.vragen) ? inhoud.vragen : [];
      const vragen = bron.slice(0, MAX_VRAGEN).map(v => ({
        tekst: String((v && v.tekst) || '').slice(0, 200),
        soort: VRAAGSOORTEN.includes(v && v.soort) ? v.soort : 'open',
        verplicht: !!(v && v.verplicht),
        opties: (Array.isArray(v && v.opties) ? v.opties : []).slice(0, 8)
          .map(o => String(o == null ? '' : o).slice(0, 80))
      }));
      return { vragen: vragen.length ? vragen : [{ tekst: '', soort: 'open', verplicht: false, opties: [] }],
        // codenaam is de standaard: wie invult staat er met codenaam bij;
        // 'anoniem' verbergt de invuller voor de eigenaar (niet voor RTG:
        // een inzending per persoon vraagt dat de server weet wie het was)
        wijze: inhoud.wijze === 'anoniem' ? 'anoniem' : 'codenaam',
        // dicht: de eigenaar sluit de inzendingen; de uitslag blijft
        dicht: !!inhoud.dicht };
    }
    if (soort === 'schets') {
      const bron = Array.isArray(inhoud.vormen) ? inhoud.vormen : [];
      const klem = (x, min, max, sv) => {
        const n = Math.round(Number(x));
        return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : sv;
      };
      const vormen = [];
      for (const v of bron) {
        if (vormen.length >= MAX_VORMEN) break;
        // een onbekende vorm valt weg in plaats van als raadsel opgeslagen
        if (!v || !VORMEN.includes(v.soort)) continue;
        const s = { soort: v.soort, x: klem(v.x, 0, VLAK_B, 0), y: klem(v.y, 0, VLAK_H, 0),
          tekst: String(v.tekst == null ? '' : v.tekst).slice(0, 120) };
        if (v.soort === 'pijl') { s.x2 = klem(v.x2, 0, VLAK_B, s.x); s.y2 = klem(v.y2, 0, VLAK_H, s.y); }
        else if (v.soort !== 'tekst') { s.b = klem(v.b, 10, VLAK_B, 120); s.h = klem(v.h, 10, VLAK_H, 60); }
        vormen.push(s);
      }
      return { vormen };
    }
    return { tekst: String(inhoud.tekst || '').slice(0, MAX_BYTES) };
  }

  return { schoonInhoud };
};
