/* HET EINDE ALS NIEMAND REAGEERT. Een bestelling, een verblijfsaanvraag of een
   vraag in de Mall waar de ander nooit op antwoordt, bleef eeuwig open en hield
   voorraad of kamers bezet. Deze ronde loopt mee met de bestaande uurklok van het
   archief (./kernlaag7b.js): geen eigen timer.

   Elk domein beslist zelf wat er verloopt en wie het hoort; hier staat alleen wie
   er aan de beurt is. Elke beurt heeft een eigen vastlegging, zodat een fout in het
   ene domein het andere niet meeneemt. Twee keer draaien doet niets extra's. */
'use strict';
const { klokbeurt } = require('../lib/klokbeurt');

module.exports = (kern) => {
  const BEURTEN = [
    ['verloop-mallbestelling', () => kern.mall.winkelOrders.verloop()],
    ['mall-maandbedrag', () => kern.mall.winkelOrders.maandRonde()],
    ['verloop-modebezorg', () => kern.modebezorgLid.mbGeld.verloop()],
    ['modebestelling-lus', () => kern.modebezorgLid.mbGeld.ronde()],
    ['verloop-mallaanvraag', () => kern.mall.mallAanvragen.verloop()],
    ['verloop-retour', () => kern.commerce.retourVerloop()],
    ['verloop-verblijf', () => kern.verblijfVerloop()],
    ['verloop-thuis', () => kern.thuis.thuisVerloop()],
    ['verloop-inkoop', () => kern.groothandel.ghLeverlus.loopAf()],
    ['verloop-aankoop', () => kern.aankoop.loopAf()],
    ['verloop-eten', () => kern.etenLus.loopAllesNa()],
    ['verloop-toegang', () => kern.concernToegangRonde()],
    ['verloop-handel', () => kern.handelsketen.keurherinnering()],
    ['gezin-mijlpalen', () => kern.rtf.achttien.ronde()],
    ['verloop-opvang', () => kern.rtfos.opvang.ronde()],
    ['verloop-giftplan', () => kern.rtfos.gift.plan.ronde()],
    ['verloop-buurtruil', () => kern.rtfos.ruil.ronde()],
    ['verloop-winkel', () => kern.rtfos.winkel.ronde()],
    ['verloop-hulpvraag', () => kern.rtfos.hulpvraagRonde()],
    ['verloop-vrijwilliger', () => kern.rtfos.vrijwilligerportaal.aanmelding.verloop()],
    ['verloop-maatregel', () => kern.gedragsmaatregel.ronde()]
  ];
  return () => Promise.all(BEURTEN.map(([naam, doe]) => klokbeurt(naam, doe)));
};
