/* Publieke projectie van een ingezonden versie. Deze module krijgt uitsluitend
   het versieobject: geen register, opslag, besluitrecht of publicatievermogen.
   Identiteitshandvatten blijven intern; toegankelijkheidsbewijs hoort bij bytes. */
'use strict';
const { toonbaar } = require('./machtigingen');

function publiekV(v) {
  return { id: v.id, sleutel: v.sleutel, org: v.org, naam: v.manifest.naam, versie: v.manifest.versie,
    uitleg: v.manifest.uitleg, categorie: v.manifest.categorie, taal: v.manifest.taal,
    prijsCenten: Number(v.manifest.prijsCenten || 0), publicatie: v.manifest.publicatie || 'openbaar',
    vraagt: toonbaar(v.manifest.machtigingen, v.manifest.doelen), hash: v.hash, maten: v.maten,
    bevindingen: v.bevindingen, status: v.status, at: v.at, besluit: v.besluit ? Object.assign({}, v.besluit, { doorKey: undefined }) : null,
    /* WIE HET INZOND, voor de mens die aftekent -- met de NAAM en zonder het
       handvat. De sleutel is er om twee handelingen te kunnen vergelijken
       (kern/appstore/vierogen.js) en niet om te tonen; hij hoort in geen enkel
       antwoord thuis. Deze regels gaan naar de wachtrij van het kantoor en
       naar de eigen uitgeverij, en dat zijn allebei plekken waar bekend hoort
       te zijn wie er aanspreekbaar is. */
    inzender: v.inzender ? { soort: v.inzender.soort, naam: v.inzender.naam || null } : null,
    /* DE TOEGANKELIJKHEIDSUITSLAG REIST MEE, en alleen als hij bij DEZE bytes
       hoort. Een uitslag van een vorige bundel is geen uitslag (zie
       ./toegankelijk.js), dus hij hoort hier ook niet te verschijnen -- anders
       leest een mens op het keuringsscherm een groen vinkje dat over iets
       anders gaat. Dit is TONEN en geen beslissen: de poort blijft
       toegankelijk.belet() in ./besluit.js (LAT-regel 4). */
    toegankelijk: v.toegankelijk && v.toegankelijk.hash === v.hash ? v.toegankelijk : null };
}

module.exports = { publiekV };
