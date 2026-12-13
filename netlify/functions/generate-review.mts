import { randomUUID } from 'node:crypto'
import OpenAI from 'openai'
import type { Milestones, Review } from '../../shared/model.ts'
import { fetchActivity, GitHubError, type Activity } from '../../server/github.ts'
import {
  editorEvidence, editorInstructions, narrativeSchema, offlineNarrative, paletteFor, parseGatewayNarrative,
} from '../../server/narrative.ts'
import { openStore } from '../../server/store.ts'

class EditionError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function readSubmission(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new EditionError(415, 'Send the edition request as JSON.')
  }
  const body = await request.text()
  if (Buffer.byteLength(body) > 12_000) throw new EditionError(413, 'This edition request is too large.')
  let data
  try {
    data = JSON.parse(body)
  } catch {
    throw new EditionError(400, 'The edition request could not be read.')
  }
  const handle = typeof data?.handle === 'string' ? data.handle.trim().replace(/^@/, '') : ''
  if (!/^[a-z0-9_-]{1,39}$/i.test(handle) || !/[a-z0-9]/i.test(handle)) {
    throw new EditionError(400, 'Enter a GitHub username of up to 39 characters.')
  }
  const milestones: Milestones = {}
  if (data.milestones !== undefined) {
    if (!data.milestones || typeof data.milestones !== 'object' || Array.isArray(data.milestones)) {
      throw new EditionError(400, 'Send personal milestones as Ship, Read and Learned fields.')
    }
    for (const key of ['ship', 'read', 'learned'] as const) {
      const value = data.milestones[key]
      if (value === undefined) continue
      if (typeof value !== 'string' || value.trim().length > 240) {
        throw new EditionError(400, 'Keep each personal milestone within 240 characters.')
      }
      if (value.trim()) milestones[key] = value.trim()
    }
  }
  return { handle, milestones }
}

async function requestGateway(activity: Activity, milestones: Milestones) {
  // The SDK reads the provider key and base URL injected by Netlify AI Gateway.
  const client = new OpenAI()
  const result = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'builder_yearbook', strict: true, schema: narrativeSchema },
    },
    messages: [
      { role: 'system', content: editorInstructions },
      { role: 'user', content: editorEvidence(activity, milestones) },
    ],
    temperature: 0.6,
    max_tokens: 1750,
  }, { timeout: 30000, maxRetries: 0 })
  return result.choices[0]?.message.content || ''
}

type Gateway = (activity: Activity, milestones: Milestones) => Promise<string>

export async function writeEdition(
  activity: Activity, milestones: Milestones, env: NodeJS.ProcessEnv = process.env, gateway: Gateway = requestGateway,
) {
  if (env.OPENAI_API_KEY && env.OPENAI_BASE_URL) {
    try {
      return parseGatewayNarrative(await gateway(activity, milestones), activity)
    } catch {
      throw new EditionError(502, 'The AI editor could not finish this edition. Please try again.')
    }
  }

  const hosted = env.NODE_ENV === 'production' || Boolean(env.AWS_LAMBDA_FUNCTION_NAME)
    || (env.NETLIFY === 'true' && env.NETLIFY_DEV !== 'true')
    || ['production', 'branch-deploy', 'deploy-preview'].includes(env.CONTEXT || '')
  if (env.SHIPLOG_LOCAL === '1' && !hosted && !env.OPENAI_API_KEY && !env.OPENAI_BASE_URL) {
    return offlineNarrative(activity, milestones)
  }
  throw new EditionError(503, 'The AI Gateway is unavailable for this edition. Please try again shortly.')
}

type Dependencies = {
  loadActivity?: (handle: string) => Promise<Activity>
  save?: (review: Review) => Promise<Review>
  env?: NodeJS.ProcessEnv
  gateway?: Gateway
}

const headers = { 'Cache-Control': 'no-store' }

export async function handleGenerate(request: Request, deps: Dependencies = {}): Promise<Response> {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Use POST to print an edition.' }, { status: 405, headers: { ...headers, Allow: 'POST' } })
  }
  try {
    const { handle, milestones } = await readSubmission(request)
    const url = process.env.NETLIFY_DB_URL || process.env.NETLIFY_DATABASE_URL || process.env.DATABASE_URL
    let save = deps.save
    if (!save) {
      const store = await openStore(url)
      save = review => store.create(review)
    }
    const activity = await (deps.loadActivity || fetchActivity)(handle)
    const narrative = await writeEdition(activity, milestones, deps.env, deps.gateway)
    const review: Review = {
      slug: activity.handle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
        + '-2026-' + randomUUID().replaceAll('-', ''),
      handle: activity.handle, displayName: activity.displayName, stats: activity.stats, narrative,
      themePalette: paletteFor(activity), applauseCount: 0, createdAt: new Date().toISOString(),
    }
    const saved = await save(review)
    return Response.json({ review: saved }, { status: 201, headers })
  } catch (err) {
    if (err instanceof EditionError || err instanceof GitHubError) {
      return Response.json({ error: err.message }, { status: err.status, headers })
    }
    return Response.json({ error: 'The yearbook archive is unavailable. Please try again.' }, { status: 503, headers })
  }
}

export default function generateReview(request: Request) {
  return handleGenerate(request)
}
