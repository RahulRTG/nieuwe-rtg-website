/* A timed-out adapter may still finish its business effect. The deadline only
   bounds waiting; it never releases a claim or promises cancellation. */
'use strict';
module.exports = async function deadline(work, ms) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(work),
      new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error('De uitvoeringsstap antwoordt niet op tijd. Controleer de bestaande uitvoering.'),
          { status: 504, code: 'EAP_STEP_TIMEOUT' })), ms);
      })
    ]);
  } finally { clearTimeout(timer); }
};
