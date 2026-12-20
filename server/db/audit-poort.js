'use strict';
/* Dezelfde adapter overleeft standby -> schrijver -> standby. Een passieve
   constructor migreert niets; promotie hoeft domeinservices niet te herbouwen. */
const vorm = require('./audit-vorm');
const { AsyncLocalStorage } = require('node:async_hooks');
module.exports = ({ db, store, sqlite, bundelDoos, bewaar }) => {
  const batches = new AsyncLocalStorage();
  /* De ops van een batch op een stapel (./audit-vorm.js), niet met push: een
     index-setter ERBIJ op Array.prototype kreeg anders de op, en kon er een
     andere voor in de plaats leggen. */
  const batch = fn => {
    if (batches.getStore()) return fn();
    const ops = vorm.stapel();
    const uit = batches.run(ops, fn);
    if (ops.aantal()) bewaar([], ops.af());
    return uit;
  };
  return { batch,
  open(naam) {
    if (store !== 'sqlite') return null;
    vorm.eis(naam);
    const motor = sqlite.auditMotor(); motor.context(bundelDoos);
    function bereid() {
      if (motor.bestaat(naam)) return true;
      if (!db.writable) return false;
      motor.open(naam); return true;
    }
    bereid();
    const voer = op => {
      if (!db.writable) return undefined;
      bereid();
      const batch = batches.getStore();
      if (batch) batch.leg(op); else bewaar([], op);
      return op.resultaat;
    };
    return {
      // Een eigenaar kan de bundelpreview lezen zonder daarbij buiten een
      // bundel het gedeelde snapshot te verversen (lijst en keten blijven één
      // beeld). Geen opening, migratie of I/O op deze leesweg.
      voorlopig() {
        const doos = bundelDoos();
        return doos?.open ? doos.auditViews?.get(naam) : undefined;
      },
      view() {
        // Eerst de lezing: die leest de meta toch, dus geen bestaat() ervoor.
        // undefined alleen zonder journaal; dan bereid() zoals voorheen.
        const v = motor.view(naam);
        if (v !== undefined) return v;
        if (bereid()) return motor.view(naam);
        const waarde = db.data?.[naam];
        return vorm.alleenLezen(vorm.pak(naam, vorm.rijen(naam, waarde), vorm.totaal(naam, waarde), vorm.extra(naam, waarde)));
      },
      append: (maak, kopTest) => voer({ naam, type: 'append', maak, kopTest, resultaat: {} }),
      rewrite: werk => voer({ naam, type: 'rewrite', werk, resultaat: {} })
    };
  }
  };
};
