'use strict';
/* Pure Office-bestandsopbouw. Rechten, actuele bron, audit en afgifte
   blijven bij formaten.js; deze omzetting verleent geen exportbevoegdheid. */
const csvcel = require('../../lib/csvcel');
const { schrijfXlsx } = require('./xlsx-schrijf');
const { htmlNaarDocx } = require('./docx-schrijf');
const M = require('../../../public/shared/rekenmotor.js');
const { kolNaam } = require('./formuletaal');

const INDELING = { titel: 'Titelblad', punten: 'Punten', twee: 'Twee kolommen', citaat: 'Citaat', cijfer: 'Cijfer' };
const MAX_SVG = 500000;

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* Een veld dat met = + - @ begint, voert een rekenprogramma uit als formule
   (=HYPERLINK(...) in een kaarttitel). Een apostrof ervoor maakt het tekst. */
const csvVeld = v => csvcel(v, { altijdQuotes: true });

module.exports = function bouw(d, formaat, data, label) {
  const inh = d.inhoud || {};
  if (formaat === 'xlsx') return schrijfXlsx({ titel: d.titel, inhoud: inh, label });
  if (formaat === 'docx') return htmlNaarDocx({ titel: d.titel, html: inh.tekst, label });
  if (formaat === 'html') return { trouw: [], buffer: Buffer.from('<!doctype html><meta charset="utf-8">' +
    '<meta name="rtg-classificatie" content="' + esc(label) + '"><title>' + esc(d.titel) + '</title>' +
    '<body style="font-family:Georgia,serif;max-width:42em;margin:3em auto;line-height:1.7;color:#1a1a19;">' +
    '<p style="font:12px sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#4D4A45;border-bottom:1px solid #DEDBD5;padding-bottom:.5em;">Classificatie: ' +
    esc(label) + '</p>' + String(inh.tekst || ''), 'utf8') };
  if (formaat === 'txt') return { trouw: [], buffer: Buffer.from('Classificatie: ' + label + '\n\n' +
    (inh.dias || []).map((x, i) => 'Dia ' + (i + 1) + ' (' + (INDELING[x.indeling] || 'Punten') + '): ' + x.titel + '\n' + x.tekst +
      (x.notitie ? '\n[notitie] ' + x.notitie : '')).join('\n\n'), 'utf8') };
  if (formaat === 'csv' && d.soort === 'blad') {
    const cellen = inh.cellen || {};
    const motor = M.maak({ ruw: (b, k, r) => cellen[kolNaam(k) + (r + 1)] || '' });
    const regels = [];
    for (let r = 0; r < (inh.rijen || 20); r++) {
      const rij = [];
      for (let k = 0; k < (inh.kolommen || 8); k++) rij.push(csvVeld(M.tekstVan(motor.cel(k, r))));
      regels.push(rij.join(','));
    }
    return { buffer: Buffer.from(regels.join('\n'), 'utf8'),
      trouw: [{ wat: 'CSV draagt geen formules, opmaak of eigenschappen: de waarden gaan mee, de classificatie staat in de bestandsnaam', aantal: 1 }] };
  }
  if (formaat === 'csv') {
    const regels = [['lijst', 'kaart', 'notitie', 'label', 'wie', 'voor', 'klaar'].map(csvVeld).join(',')];
    for (const l of inh.lijsten || []) for (const k of l.kaarten || []) {
      regels.push([l.titel, k.titel, k.notitie, k.label, k.wie, k.voor, k.klaar ? 'ja' : 'nee'].map(csvVeld).join(','));
    }
    return { buffer: Buffer.from(regels.join('\n'), 'utf8'),
      trouw: [{ wat: 'CSV draagt geen eigenschappen: de classificatie staat in de bestandsnaam', aantal: 1 }] };
  }
  // svg: de tekening wordt in de browser getekend en hier gemarkeerd, niet nagebouwd
  const svg = String((data && data.svg) || '');
  if (!/^(<\?xml[^>]*>\s*)?<svg\b/.test(svg) || svg.length > MAX_SVG) return { fout: 'Stuur de tekening mee als SVG.' };
  return { trouw: [], buffer: Buffer.from(svg.replace(/<svg\b([^>]*)>/, (m, a) =>
    '<svg' + a + '><title>' + esc(d.titel) + '</title><desc>Classificatie: ' + esc(label) + '</desc>' +
    '<metadata><rtg:classificatie xmlns:rtg="urn:rtg:office">' + esc(label) + '</rtg:classificatie></metadata>'), 'utf8') };
};
