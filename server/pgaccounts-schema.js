/* Herhaalbare schema-initialisatie voor de gedeelde accountopslag.
   Verbindingen, mutaties en notificaties blijven bij pgaccounts.js. */
'use strict';
module.exports = ({ pool, intrekkingen, BLOK, BLOK_START }) => {
  async function schema() {
    await intrekkingen.schema();
    await pool.query(`CREATE TABLE IF NOT EXISTS users (
      id BIGINT PRIMARY KEY,
      email_hash TEXT UNIQUE, username TEXT UNIQUE, password_hash TEXT NOT NULL,
      tier TEXT NOT NULL DEFAULT 'rtg', codename TEXT,
      enc_name TEXT, enc_email TEXT, enc_phone TEXT, phone_hash TEXT,
      created_at TEXT NOT NULL, verified TEXT NOT NULL DEFAULT 'unverified', id_doc TEXT,
      member_state TEXT, email_verified INTEGER NOT NULL DEFAULT 0,
      reset_hash TEXT, reset_expires BIGINT, actief INTEGER NOT NULL DEFAULT 1,
      sessies_vanaf BIGINT NOT NULL DEFAULT 0, public_mail_hash TEXT
    )`);
    await pool.query(`CREATE TABLE IF NOT EXISTS supplier_staff (
      id BIGINT PRIMARY KEY, supplier_code TEXT NOT NULL, name TEXT NOT NULL,
      pin_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'staff',
      active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, func TEXT,
      member_id BIGINT, member_tier TEXT
    )`);
    // Bestaande installaties veilig vooruit migreren; IF NOT EXISTS maakt dit
    // herhaalbaar bij iedere start en vraagt geen migratiepakket.
    await pool.query('ALTER TABLE supplier_staff ADD COLUMN IF NOT EXISTS member_id BIGINT');
    await pool.query('ALTER TABLE supplier_staff ADD COLUMN IF NOT EXISTS member_tier TEXT');
    await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS actief INTEGER NOT NULL DEFAULT 1');
    await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS sessies_vanaf BIGINT NOT NULL DEFAULT 0');
    await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS public_mail_hash TEXT');
    await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_public_mail_hash ON users(public_mail_hash) WHERE public_mail_hash IS NOT NULL');
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_staff_code ON supplier_staff(supplier_code)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_staff_member ON supplier_staff(member_id)`);
    await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_actief_lid
      ON supplier_staff(supplier_code, member_id)
      WHERE active = 1 AND member_id IS NOT NULL`);
    await pool.query(`CREATE SEQUENCE IF NOT EXISTS rtg_id_seq INCREMENT BY ${BLOK} START ${BLOK_START} MINVALUE ${BLOK_START}`);
  }


  return schema;
};
