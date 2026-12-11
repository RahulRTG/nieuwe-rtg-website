/* De benoemde objectsoorten en hun beperkte titel- en zoekvelden.
   Registerlezing en verwijzingsresolutie blijven bij register.js. */
'use strict';
const s = (v) => (v == null ? '' : String(v));

const eerste = (r, ...namen) => { for (const n of namen) if (r && r[n] != null && r[n] !== '') return s(r[n]); return ''; };

const SOORTEN = [
  { type: 'zaak', label: 'Zaak', meervoud: 'zaken', domein: 'handel', collectie: 'suppliers', sleutel: 'code',
    zoek: ['code', 'name', 'city', 'type'],
    titel: r => eerste(r, 'name', 'code'),
    sub: r => [s(r.type), s(r.city)].filter(Boolean).join(' · ') },

  { type: 'bestelling', label: 'Bestelling', meervoud: 'bestellingen', domein: 'handel', collectie: 'orders', sleutel: 'id',
    zoek: ['id', 'code', 'supplierCode', 'status'],
    titel: r => 'Bestelling ' + eerste(r, 'id'),
    sub: r => [s(r.status), s(r.supplierCode || r.code)].filter(Boolean).join(' · '),
    bedrag: r => Number(r.total || r.amount || 0) },

  { type: 'rit', label: 'Rit', meervoud: 'ritten', domein: 'mobiliteit', collectie: 'rides', sleutel: 'id',
    zoek: ['id', 'code', 'supplierCode', 'status', 'from', 'to'],
    titel: r => 'Rit ' + eerste(r, 'id'),
    sub: r => [s(r.status), [s(r.from), s(r.to)].filter(Boolean).join(' → ')].filter(Boolean).join(' · '),
    bedrag: r => Number(r.total || r.amount || 0) },

  { type: 'boeking', label: 'Boeking', meervoud: 'boekingen', domein: 'reizen', collectie: 'boekingen', sleutel: 'id',
    zoek: ['id', 'code', 'status', 'bestemming', 'plaats'],
    titel: r => 'Boeking ' + eerste(r, 'id', 'code'),
    sub: r => [s(r.status), eerste(r, 'bestemming', 'plaats')].filter(Boolean).join(' · '),
    bedrag: r => Number(r.centen || r.bedrag || 0) },

  { type: 'reservering', label: 'Reservering', meervoud: 'reserveringen', domein: 'horeca', collectie: 'reserveringen', sleutel: 'id',
    zoek: ['id', 'code', 'status', 'zaak', 'supplierCode'],
    titel: r => 'Reservering ' + eerste(r, 'id'),
    sub: r => [s(r.status), eerste(r, 'zaak', 'supplierCode')].filter(Boolean).join(' · ') },

  { type: 'voertuig', label: 'Voertuig', meervoud: 'voertuigen', domein: 'mobiliteit', collectie: 'ovVoertuigen', sleutel: 'id',
    zoek: ['id', 'kenteken', 'lijn', 'soort', 'staat'],
    titel: r => eerste(r, 'kenteken', 'id'),
    sub: r => [s(r.soort), s(r.lijn), s(r.staat)].filter(Boolean).join(' · ') },

  { type: 'rijksvoertuig', label: 'Rijksvoertuig', meervoud: 'rijksvoertuigen', domein: 'overheid', collectie: 'rijkVoertuigen', sleutel: 'id',
    zoek: ['id', 'kenteken', 'dienst', 'soort'],
    titel: r => eerste(r, 'kenteken', 'id'),
    sub: r => [s(r.soort), s(r.dienst)].filter(Boolean).join(' · ') },

  { type: 'sollicitatie', label: 'Sollicitatie', meervoud: 'sollicitaties', domein: 'mensen', collectie: 'applications', sleutel: 'id',
    zoek: ['id', 'name', 'func', 'status', 'company'],
    titel: r => eerste(r, 'name', 'id'),
    sub: r => [s(r.func), s(r.status)].filter(Boolean).join(' · ') },

  { type: 'vacature', label: 'Vacature', meervoud: 'vacatures', domein: 'mensen', collectie: 'vacatures', sleutel: 'id',
    zoek: ['id', 'titel', 'plaats', 'code'],
    titel: r => eerste(r, 'titel', 'id'),
    sub: r => [s(r.plaats), s(r.code)].filter(Boolean).join(' · ') },

  { type: 'salonpost', label: 'Salon-post', meervoud: 'salon-posts', domein: 'salon', collectie: 'posts', sleutel: 'id',
    zoek: ['id', 'author', 'place'],
    titel: r => 'Post van ' + eerste(r, 'author'),
    sub: r => [s(r.place), s(r.tier)].filter(Boolean).join(' · ') },

  { type: 'melding', label: 'Melding', meervoud: 'meldingen', domein: 'stad', collectie: 'hulp', sleutel: 'id',
    zoek: ['id', 'soort', 'status', 'plaats'],
    titel: r => eerste(r, 'soort', 'id'),
    sub: r => [s(r.plaats), s(r.status)].filter(Boolean).join(' · ') }
];
module.exports = { s, eerste, SOORTEN };
