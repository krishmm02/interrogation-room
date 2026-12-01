/**
 * Suspect mugshots and the crime-scene photo, made with Cloudflare Workers AI
 * (FLUX.1 schnell). It runs through the Worker's `AI` binding (wrangler.toml),
 * so there is no API key, and it is covered by Workers AI's free daily
 * allowance. The binding is handed over by worker/index.ts on each request.
 */

const IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell'

interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>
}

let ai: AiBinding | null = null
export function setAiBinding(binding: AiBinding | undefined): void {
  ai = binding ?? null
}

/** Returns a data: URL for the generated image, or null if none came back. */
export async function generateImage(prompt: string): Promise<string | null> {
  if (!ai) throw new Error('Workers AI binding (AI) is not configured.')
  try {
    const out = (await ai.run(IMAGE_MODEL, { prompt: prompt.slice(0, 2000), steps: 6 })) as { image?: string }
    return out?.image ? `data:image/jpeg;base64,${out.image}` : null
  } catch (err) {
    // Out of free allowance, or a prompt the model's filter refused.
    console.warn(`[flux] ${err instanceof Error ? err.message : String(err)}`)
    return null
  }
}
