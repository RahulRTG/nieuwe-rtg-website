/* RTFoundation (deelmodule): zet ./gezinachttien.js op de gedeelde context. De twee wissers komen
   laat (./gezinwissen.js en ./systeembericht.js bestaan hier nog niet) en worden bij gebruik opgehaald. */
'use strict';
module.exports = ({ gctx, ctx, plicht, aanGezinslid }) => {
  const achttien = ctx.achttien = require('./gezinachttien')(Object.assign({}, gctx, { db: ctx.db }), { volwassenAccount: plicht.volwassenAccount,
    aanGezinslid, wisGezin: (g, o) => ctx.wisGezin(g, o) });
  ctx.houdZelfstandig = achttien.houd;
  gctx.wisProfiel = achttien.wisProfiel;
  achttien.bewaak(gctx.router);
  return achttien;
};
