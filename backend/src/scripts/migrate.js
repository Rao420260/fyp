// Database ko naya karo, data mitaye baghair.
// database/migrations ki har .sql file ek hi dafa chalti hai (naam ke hisab se tarteeb me).
// Kaunsi chal chuki hai, ye schema_migrations table me likha rehta hai.
//
//   npm run migrate
import 'dotenv/config'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'

const MIGRATIONS_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'database',
  'migrations'
)

const conn = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  multipleStatements: true, // ek file me kai SQL statements
})

try {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       VARCHAR(150) PRIMARY KEY,
      applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`)

  const [rows] = await conn.query('SELECT name FROM schema_migrations')
  const done = new Set(rows.map((r) => r.name))

  const files = (await fs.readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort()
  const pending = files.filter((f) => !done.has(f))

  if (pending.length === 0) {
    console.log('Database is already up to date.')
  }

  for (const file of pending) {
    console.log(`Running ${file} ...`)
    const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8')
    try {
      await conn.query(sql)
    } catch (err) {
      // MySQL me ALTER TABLE wapas nahi hota, is liye saaf batao kahan ruka
      console.error(`\n${file} FAILED: ${err.message}`)
      console.error('Nothing after this file was run. Fix the problem, then run npm run migrate again.')
      process.exitCode = 1
      break
    }
    await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file])
    console.log(`Done: ${file}`)
  }
} finally {
  await conn.end()
}
