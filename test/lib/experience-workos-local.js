'use strict';
const crypto = require('node:crypto');

module.exports = () => {
  const d = require('../../server/db'); d.load();
  const niet = () => { throw Error('Geen cache of losse save binnen zakelijke werkkopie'); };
  const kern = { accounts: { isActief: a => a.actief === 1 }, tenant: {
    register: { vanWerkruimte: niet },
    contract: require('../../server/kern/tenant/contract')({ db: { get data() { return niet(); } }, save: niet }) } };
  const oud = process.env.NODE_ENV; process.env.NODE_ENV = 'production';
  let rollen;
  try {
    const deuren = require('../../server/bedrijf/deuren')({ kern, W: niet });
    rollen = require('../../server/bedrijf/rollen')({ app: { post() {} }, ...deuren,
      dag: () => '2026-12-08', save: niet });
  } finally { if (oud === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oud; }
  const identiteit = require('../../server/bedrijf/productie-identiteit')({ productie: true });
  const deps = { rid: n => crypto.randomBytes(n).toString('hex'), nu: () => new Date().toISOString(),
    zetWie(w, t, k, v) { t[k] = v; }, log(w) { (w.journaal ||= []).push({ wat: 'taak' }); } };
  return require('./experience-workos-stand')({ kern, rollen, identiteit, deps,
    get data() { return d.db.data; }, bewerk: d.bewerkCollectie });
};
