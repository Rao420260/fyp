import 'dotenv/config'
import mysql from 'mysql2/promise'

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  timezone: 'Z',
})

// MySQL ko bhi UTC me chalao. Warna laptop ka waqt (Pakistan +5) use hota hai aur
// created_at jaise waqt 5 ghante aage/peeche dikhte hain ("Just now" 5 ghante tak).
pool.on('connection', (conn) => {
  conn.query("SET time_zone = '+00:00'", (err) => {
    if (err) console.error('Could not set MySQL time zone to UTC:', err.code)
  })
})

export default pool