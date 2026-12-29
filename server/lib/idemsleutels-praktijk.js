'use strict';
const SLEUTELS = { 'POST /api/experience/network': { leest: true },
  'POST /api/bedrijf/overdracht/beeld': { leest: true }, 'POST /api/bedrijf/overdracht/wijzig': { velden: ['idem'] },
  'POST /api/bedrijf/ondernemen/financien': { leest: true }, 'POST /api/bedrijf/ondernemen/kassaldo': { velden: ['idem'] },
  'POST /api/bedrijf/ondernemen': { leest: true }, 'POST /api/bedrijf/ondernemen/scenario': { leest: true },
  'POST /api/werk-gast/beeld': { leest: true }, 'POST /api/werk-gast/besluit': { zelfdeVerzoek: true } };
for (const p of ['beeld', 'inrichten', 'aanbod', 'vraag', 'stap', 'delen', 'leverancier', 'betaalverzoek'])
  SLEUTELS['POST /api/bedrijf/praktijk/' + p] = p === 'beeld' ? { leest: true } : { velden: ['idem'] };
for (const p of ['beeld','besluit']) SLEUTELS['POST /api/werk-leverancier/'+p] = p === 'beeld' ? { leest:true } : { zelfdeVerzoek:true };
SLEUTELS['POST /api/werk-gast/betaling/start'] = { zelfdeVerzoek:true };
SLEUTELS['POST /api/werk-gast/betaling/status'] = { zelfdeVerzoek:true };
SLEUTELS['POST /api/bedrijf/ondernemen/grootboek/beeld'] = { leest: true };
for (const pad of ['/api/bedrijf/ondernemen', '/api/bedrijf/ondernemen/scenario', '/api/bedrijf/uitgave/beoordeling'])
  SLEUTELS['POST ' + pad] = { leest: true };
SLEUTELS['POST /api/bedrijf/uitgave/goedkeuring/intrekken'] = { velden: ['idem'] };
module.exports = { SLEUTELS };
for (const p of ['voorbeeld', 'beeld', 'pdf', 'boek', 'afwikkelen'])
  SLEUTELS['POST /api/bedrijf/ondernemen/factuur/' + p] = ['boek', 'afwikkelen'].includes(p) ? { velden: ['idem'] } : { leest: true };

for (const p of ['beeld', 'schrijf', 'wijzig']) SLEUTELS['POST /api/bedrijf/uren/' + p] = p === 'beeld' ? { leest: true } : { velden: ['idem'] };

for (const p of ['voorbeeld', 'verstuur']) SLEUTELS['POST /api/bedrijf/ondernemen/factuur/herinnering/' + p] = p === 'voorbeeld' ? { leest: true } : { velden: ['idem'] };
for (const p of ['beeld', 'zet']) SLEUTELS['POST /api/bedrijf/klant/contacten/' + p] = p === 'beeld' ? { leest: true } : { velden: ['idem'] };

SLEUTELS['POST /api/bedrijf/uitgave/beoordeling'] = { leest: true };
SLEUTELS['POST /api/bedrijf/uitgave/goedkeuring/intrekken'] = { velden: ['idem'] };

SLEUTELS['POST /api/bedrijf/contract/beheer/beeld'] = { leest: true };
SLEUTELS['POST /api/bedrijf/contract/beheer/zet'] = { velden: ['idem'] };
