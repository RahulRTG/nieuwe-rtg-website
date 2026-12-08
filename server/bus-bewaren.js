'use strict';
/* Duurzaam bewaren en publiceren is één Redis-handeling. Een herhaalde
   credentialintrekking mag de eerdere termijn niet verkorten; andere
   busberichten behouden hun bestaande laatste-schrijvergedrag. */
const LUA = `
local tekst = ARGV[1]
if KEYS[2] == 'rtg:intrekking:v1' then
  local oud = redis.call('GET', KEYS[1])
  if oud then
    local vorig = cjson.decode(oud)
    local nieuw = cjson.decode(tekst)
    if tonumber(vorig.verloopt) >= tonumber(nieuw.verloopt) then
      return redis.call('PUBLISH', KEYS[2], oud)
    end
  end
end
redis.call('SET', KEYS[1], tekst, 'PX', ARGV[2])
return redis.call('PUBLISH', KEYS[2], tekst)
`;

module.exports = async function bewaar(pub, kanaal, sleutel, bericht, ttlMs) {
  const ttl = Math.floor(Number(ttlMs));
  if (!(ttl > 0) || !Number.isFinite(ttl)) throw new Error('ongeldige bewaartermijn');
  return pub.eval(LUA, [sleutel, kanaal], [JSON.stringify(bericht), String(ttl)]);
};
