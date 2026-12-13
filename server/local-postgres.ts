import { mkdir } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import type { Connection } from './store.ts'

export async function connectEmbedded(dataDir: string): Promise<Connection> {
  await mkdir(dataDir, { recursive: true })
  const db = await PGlite.create(dataDir)
  return {
    async query(text, values) { return (await db.query<Record<string, unknown>>(text, values)).rows },
    async transaction(statements) {
      await db.transaction(async tx => {
        for (const statement of statements) await tx.query(statement.sql, statement.values)
      })
    },
    close: () => db.close(),
  }
}
