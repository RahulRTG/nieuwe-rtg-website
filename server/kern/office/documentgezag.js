'use strict';
const { bindContext } = require('../consent');
// Eén Office-bronbinding voor uitvoer. De gedeelde opslag blijft bij basis.
module.exports = ({ docMet, verversDocument }) => (did, toegestaan) => {
  const bron = () => toegestaan(docMet(did));
  bron.ververs = () => typeof verversDocument === 'function' && verversDocument(did, toegestaan);
  const controle = bindContext({ authority: bron });
  controle.ververs = controle.actueel;
  return controle;
};
