/* Het handelingsspoor (./handelingsspoor.js): de afdruk van een verzoeklijf en
   WIE er handelt. Geknipt uit dat bestand (keuringsregel 13); de reden achter
   beide staat in de kop daarvan. */
'use strict';

const crypto = require('crypto');
const burger = require('./burgerpad');
const { magAfdruk } = require('./geheimpaden');
const releaseidentiteit = require('./releaseidentiteit');
const { blijvend } = require('../db/blijvend');

/* Velden die niet in de afdruk horen: de idem-sleutel is geen inhoud, en vrije
   tekst maakt van twee gelijke handelingen twee verschillende. Zelfde lijst en
   zelfde reden als in lib/idem-poort.js. */
const BUITEN_AFDRUK = new Set(['idem', 'idempotentieSleutel', 'notitie', 'omschrijving', 'oms', 'toelichting']);

/* DE AFDRUK IS EEN HMAC EN GEEN KALE HASH. Tot 22 december 2026 stond hier de
   kop van een SHA-256 zonder sleutel. Een lijf is vaak voorspelbaar, dus wie het
   spoor had, kon een gok narekenen en wist daarna of hij goed zat. Bij een
   inlog was die gok het wachtwoord. Nu is er een sleutel voor nodig die niet in
   de database staat (accounts.sleutelVoor met dit doel).

   GEEN SLEUTEL IS GEEN AFDRUK, en nooit alsnog de kale hash: een spoor dat
   terugvalt op de zwakke vorm, valt terug op het moment dat er iets mis is.

   HET MERK `v2:` hoort bij de waarde. De regels van voor deze datum houden hun
   oude afdruk (zestien tekens, zonder merk): herschrijven breekt de keten. Met
   het merk zijn een oude en een nieuwe afdruk nooit gelijk, en aan een oude is
   te zien dat hij oud is (isOud). 128 bits is genoeg: zonder de sleutel valt er
   niets te rekenen, en met een andere sleutel is de uitkomst een andere. Twee
   afdrukken zijn dus alleen te vergelijken onder dezelfde RTG_SECRET_KEY. */
const DOEL = 'handelingsspoor-afdruk-v1';
const MERK = 'v2:';

function afdrukVan(body, sleutel) {
  if (!sleutel || !body || typeof body !== 'object') return '';
  const uit = {};
  for (const k of Object.keys(body).sort()) {
    if (BUITEN_AFDRUK.has(k)) continue;
    uit[k] = body[k];
  }
  try { return MERK + crypto.createHmac('sha256', sleutel).update(JSON.stringify(uit)).digest('hex').slice(0, 32); }
  catch (e) { return ''; }
}

const isOud = regel => !!(regel && regel.afdruk) && !String(regel.afdruk).startsWith(MERK);

/* WAT EEN ANTWOORD VAN EEN REGEL DRAAGT (het kantoorscherm, de AVG-export). De
   afdruk niet: niemand buiten dit proces kan er iets mee, behalve gokken. En de
   `hash` van een oude regel ook niet, want die is over de oude afdruk heen
   gerekend: wie de rest van de regel ziet, rekent er dezelfde gok mee na. Om
   die reden blijft `vorige` altijd binnen, want dat is de hash van een
   buurregel. De hash van een nieuwe regel gaat wel mee: daaraan is in een
   volgende export te zien of er aan de regel is gesleuteld. */
function naarBuiten(regel) {
  const { afdruk, vorige, hash, ...rest } = regel;
  return isOud(regel) || !hash ? rest : { ...rest, hash };
}

/* WIE. Zie de kop: liever 'niemand aan te wijzen' dan een verzonnen naam. */
function wieVan(req) {
  const s = req.session;
  if (s && s.key) return String(s.key).slice(0, 60);
  const pad = String(req.path || req.url || '');
  if (pad.startsWith('/api/office') || pad.startsWith('/api/command')) return 'kantoor (gedeelde code)';
  if (pad.startsWith('/api/supplier') || pad.startsWith('/api/partner')) return 'partner (niet herleid)';
  return 'anoniem';
}

function maakRegel(tijd, sleutelVoor) {
  /* De afdruk van DIT verzoek, of niets: een burgerpad en een geheim pad krijgen
     er geen (./burgerpad.js, ./geheimpaden.js). Een plek voor allebei de
     schrijvers, de middleware en de vroege commit. */
  function afdrukVoor(pad, lijf) {
    if (burger.isBurgerpad(pad) || !magAfdruk(pad, lijf)) return '';
    return afdrukVan(lijf, typeof sleutelVoor === 'function' ? sleutelVoor(DOEL) : null);
  }

  /* EEN BOUWER VOOR DE REGEL. noteer() legt hem aan de keten; de vroege
     commit (db/verzoekspoor.js) legt hem in zijn eigen transactie aan de keten.
     Twee bouwers lopen binnen een half jaar uiteen, en dan dekt de keten twee
     soorten regels.

     `verzoek` en `release` (audit P2-7) staan IN de regel en dus onder de hash:
     het verzoek koppelt de regel aan het logboek en aan de andere sporen van
     hetzelfde verzoek (lib/correlatie.js maakt het id, de server en nooit de
     client), de release zegt met welke code hij geschreven is. Een burgerpad
     krijgt geen verzoek-id: dat is precies de weg naar de mens die daar met
     opzet ontbreekt. */
  function regelVan({ wie, methode, pad, status, afdruk, grof, stand, verzoek, collecties, wat, reden }) {
    const r = {
      at: grof ? burger.dag(tijd()) : new Date(tijd()).toISOString(),
      wie: String(wie || 'anoniem').slice(0, 60),
      methode: String(methode || '').slice(0, 10),
      pad: String(pad || '').slice(0, 200),
      status: Number(status) || 0,
      afdruk: String(afdruk || '')
    };
    if (stand) r.stand = String(stand).slice(0, 20);   // A-P1-05: `toegestaan` = voor de handeling, duurzaam
    if (wat) r.wat = String(wat).slice(0, 40);         // een regel met een naam: maakLeg hieronder
    if (reden) r.reden = String(reden).slice(0, 40);
    if (collecties && collecties.length) r.collecties = [].concat(collecties).map(String).join(',').slice(0, 200);
    if (verzoek && !grof) r.verzoek = String(verzoek).slice(0, 40);
    const release = releaseidentiteit.release();
    if (release) r.release = release;   // nooit een verzonnen versie
    return r;
  }

  /* De regel voor een VROEGE commit (db/verzoekspoor.js): de domeinmutatie van
     dit verzoek is in dezelfde transactie als deze regel gecommit. */
  function regelVoorVroegeCommit(req, collecties) {
    const pad = String(req.path || req.url || '');
    const pseudoniem = burger.isBurgerpad(pad);
    return regelVan({ wie: pseudoniem ? burger.PSEUDONIEM : wieVan(req), methode: req.method, pad, status: 0,
      afdruk: afdrukVoor(pad, req.body), grof: pseudoniem, stand: 'vastgelegd',
      verzoek: req.id, collecties });
  }

  return { regelVan, regelVoorVroegeCommit, afdrukVoor };
}

/* EEN REGEL MET EEN NAAM (`leg` van het spoor), voor wat pad en status niet zeggen: een
   GEWEIGERDE poging op een beveiligingsinstelling -- die slaat de middleware over -- en welke
   stand er omging. Alleen de naam en een korte reden; nooit een sessie, toestel, nummer of
   lijf. De regel hoort bij de weigering en blijft dus staan als het verzoek teruggaat.
   De vier bestanden van Mijn RTG schrijven hem (../routes/member/herstelkanaal.js,
   sessies.js, toestellen.js en tweefactor.js). */
const maakLeg = ({ noteer, bewaar }) => (req, wat, extra) => blijvend(() => {
  noteer({ wie: wieVan(req), methode: req.method, pad: req.path || req.url, wat, reden: extra && extra.reden, verzoek: req.id });
  bewaar();
});

module.exports = { afdrukVan, wieVan, BUITEN_AFDRUK, DOEL, MERK, maakRegel, maakLeg, isOud, naarBuiten };
