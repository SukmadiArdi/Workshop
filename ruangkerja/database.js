import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

const sample = [
  ['Alya Putri', 'Desain', 'Product Designer', 'Tetap'],
  ['Bima Pratama', 'Teknologi', 'Backend Engineer', 'Tetap'],
  ['Citra Maharani', 'Pemasaran', 'Content Strategist', 'Kontrak'],
  ['Dimas Saputra', 'Operasional', 'Operations Lead', 'Tetap'],
  ['Farah Nabila', 'SDM', 'HR Specialist', 'Tetap'],
  ['Gilang Ramadhan', 'Teknologi', 'Frontend Engineer', 'Kontrak'],
  ['Indah Permata', 'Keuangan', 'Finance Officer', 'Tetap'],
  ['Kevin Wijaya', 'Desain', 'Visual Designer', 'Magang'],
  ['Maya Lestari', 'Pemasaran', 'Marketing Lead', 'Tetap'],
  ['Naufal Hakim', 'Teknologi', 'QA Engineer', 'Tetap'],
  ['Rani Wulandari', 'Operasional', 'Office Coordinator', 'Kontrak'],
  ['Salsa Anindya', 'SDM', 'HR Intern', 'Magang']
];

export async function openDatabase() {
  let query;
  let close;
  if (process.env.DATABASE_URL) {
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    query = async (sql, values = []) => (await pool.query(sql, values)).rows;
    close = () => pool.end();
  } else {
    const { DatabaseSync } = await import('node:sqlite');
    const file = resolve(process.env.SQLITE_PATH || 'data/ruangkerja.db');
    mkdirSync(dirname(file), { recursive: true });
    const db = new DatabaseSync(file);
    db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
    query = async (sql, values = []) => db.prepare(sql.replace(/\$\d+/g, '?')).all(...values);
    close = () => db.close();
  }

  await query(`CREATE TABLE IF NOT EXISTS rk_employees (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
    department TEXT NOT NULL, role TEXT NOT NULL, employment TEXT NOT NULL,
    joined TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
  )`);
  const add = async (employee) => {
    const { name, email, department, role, employment, joined } = employee;
    return (await query(`INSERT INTO rk_employees
      (id, name, email, department, role, employment, joined)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [randomUUID(), name, email, department, role, employment, joined]))[0];
  };

  // Only seed a fresh, local demo. Deleting all employees must keep the directory empty.
  if (!process.env.DATABASE_URL && !process.env.ADMIN_PASSWORD && process.env.NODE_ENV !== 'production') {
    await query('CREATE TABLE IF NOT EXISTS rk_demo (id INTEGER PRIMARY KEY)');
    await query('BEGIN IMMEDIATE');
    try {
      if (!(await query('SELECT id FROM rk_demo')).length) {
        for (const [index, [name, department, role, employment]] of sample.entries()) {
          await add({ name, email: name.toLowerCase().replaceAll(' ', '.') + '@example.com',
            department, role, employment, joined: '2025-' + String(index + 1).padStart(2,'0') + '-03' });
        }
        await query('INSERT INTO rk_demo (id) VALUES (1)');
      }
      await query('COMMIT');
    } catch (error) {
      await query('ROLLBACK');
      throw error;
    }
  }
  return {
    listHealth: () => query('SELECT 1'),
    list: () => query('SELECT * FROM rk_employees ORDER BY name, id'),
    add, close,
    async update(id, e) {
      return (await query(`UPDATE rk_employees SET name=$1, email=$2, department=$3,
        role=$4, employment=$5, joined=$6, version=version+1
        WHERE id=$7 AND version=$8 RETURNING *`,
        [e.name,e.email,e.department,e.role,e.employment,e.joined,id,e.version]))[0];
    },
    async remove(id, version) {
      return (await query('DELETE FROM rk_employees WHERE id=$1 AND version=$2 RETURNING id', [id, version]))[0];
    }
  };
}
