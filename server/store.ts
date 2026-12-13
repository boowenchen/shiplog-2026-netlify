import { neon } from '@neondatabase/serverless'
import pg from 'pg'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Review } from '../shared/model.ts'
import { sampleReviews } from './samples.ts'

type SqlRow = Record<string, unknown>
export type Statement = { sql: string; values?: unknown[] }
export interface Connection {
  query(sql: string, values?: unknown[]): Promise<SqlRow[]>
  transaction(statements: Statement[]): Promise<void>
  close(): Promise<void>
}

export interface ReviewStore {
  list(): Promise<Review[]>
  get(slug: string): Promise<Review | null>
  create(review: Review): Promise<Review>
  applaud(slug: string): Promise<number | null>
}

const schemaPath = 'netlify/database/migrations/20261213000000_year_reviews.sql'

const fields = 'slug, handle, display_name, stats_json, narrative_json, theme_palette, applause_count, created_at'
const insert = `INSERT INTO year_reviews (${fields}) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7, $8::timestamptz)`

function valuesFor(review: Review) {
  return [
    review.slug, review.handle, review.displayName,
    JSON.stringify(review.stats), JSON.stringify(review.narrative),
    review.themePalette, review.applauseCount, review.createdAt,
  ]
}

function asReview(row: SqlRow): Review {
  return {
    slug: row.slug as string,
    handle: row.handle as string,
    displayName: row.display_name as string,
    stats: row.stats_json as Review['stats'],
    narrative: row.narrative_json as Review['narrative'],
    themePalette: row.theme_palette as Review['themePalette'],
    applauseCount: Number(row.applause_count),
    createdAt: new Date(row.created_at as string | Date).toISOString(),
  }
}

function connectPostgres(url: string): Connection {
  // Netlify's native serverless driver uses Neon HTTP. Netlify Dev's local
  // database and ordinary PostgreSQL connection strings use the wire protocol.
  const driver = process.env.NETLIFY_DB_DRIVER
  const neonHost = /\.neon\.(tech|build)$/.test(new URL(url).hostname)
  if (driver === 'serverless' || (!driver && neonHost)) {
    const sql = neon(url)
    return {
      query: (text, values) => sql.query(text, values),
      async transaction(statements) {
        await sql.transaction(statements.map(s => sql.query(s.sql, s.values)))
      },
      async close() {},
    }
  }
  const pool = new pg.Pool({ connectionString: url, max: 3, allowExitOnIdle: true, connectionTimeoutMillis: 6000 })
  return {
    async query(text, values) { return (await pool.query(text, values)).rows },
    async transaction(statements) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        for (const statement of statements) await client.query(statement.sql, statement.values)
        await client.query('COMMIT')
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },
    close: () => pool.end(),
  }
}

function localDatabasePath() {
  const deployed = process.env.NODE_ENV === 'production' || process.env.AWS_LAMBDA_FUNCTION_NAME ||
    (process.env.NETLIFY === 'true' && process.env.NETLIFY_DEV !== 'true') ||
    ['production', 'branch-deploy', 'deploy-preview'].includes(process.env.CONTEXT ?? '')
  if (deployed || process.env.SHIPLOG_LOCAL !== '1') throw new Error('Netlify Database is not configured.')
  return resolve(process.env.SHIPLOG_DATA_DIR || '.shiplog/postgres')
}

// Only the local runner and integration tests load the embedded PostgreSQL engine.
// Keeping that dependency outside both function entry points also excludes its WASM from Netlify's file tracer.
let connectLocal: (dataDir: string) => Promise<Connection> = async () => {
  throw new Error('The local PostgreSQL adapter has not been initialized.')
}

export function configureLocalStore(connect: (dataDir: string) => Promise<Connection>) {
  connectLocal = connect
}

async function initialized(connection: Connection) {
  try {
    const createTable = await readFile(resolve(schemaPath), 'utf8')
    // CREATE TABLE IF NOT EXISTS alone can race a concurrent cold start in
    // PostgreSQL's type catalog. This lock covers the DDL and the seed inserts.
    await connection.transaction([
      { sql: 'SELECT pg_advisory_xact_lock(2026, 72446)' },
      { sql: createTable },
      ...sampleReviews.map(review => ({
        sql: `${insert} ON CONFLICT (slug) DO NOTHING`,
        values: valuesFor(review),
      })),
    ])
  } catch (error) {
    await connection.close()
    throw error
  }

  const store: ReviewStore = {
    async list() {
      const rows = await connection.query(`
        SELECT ${fields} FROM year_reviews
        ORDER BY (narrative_json->>'source' = 'sample') ASC, created_at DESC, slug ASC`)
      return rows.map(asReview)
    },
    async get(slug) {
      const [row] = await connection.query(`SELECT ${fields} FROM year_reviews WHERE slug = $1`, [slug])
      return row ? asReview(row) : null
    },
    async create(review) {
      const [row] = await connection.query(`${insert} RETURNING ${fields}`, valuesFor(review))
      return asReview(row)
    },
    async applaud(slug) {
      const [row] = await connection.query(
        'UPDATE year_reviews SET applause_count = applause_count + 1 WHERE slug = $1 RETURNING applause_count',
        [slug],
      )
      return row ? Number(row.applause_count) : null
    },
  }
  return { store, connection }
}

let active: { key: string; pending: ReturnType<typeof initialized> } | undefined

export async function openStore(url?: string): Promise<ReviewStore> {
  const localPath = url ? '' : localDatabasePath()
  const key = url || localPath
  if (active?.key === key) return (await active.pending).store
  const previous = active
  const pending = url ? initialized(connectPostgres(url)) : connectLocal(localPath).then(initialized)
  active = { key, pending }
  // When a runtime rotates its database URL, release the superseded pool.
  if (previous) void previous.pending.then(({ connection }) => connection.close()).catch(() => {})
  try {
    return (await pending).store
  } catch (error) {
    if (active?.pending === pending) active = undefined
    throw error
  }
}

export async function closeStore() {
  const current = active
  active = undefined
  if (current) await (await current.pending).connection.close()
}
