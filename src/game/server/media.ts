/**
 * Direct calls to Gemini (images) and ElevenLabs (voices). Keys come from the
 * GEMINI_API_KEY and ELEVENLABS_API_KEY environment variables.
 */

const GEMINI_MODEL = 'gemini-2.5-flash-image'

/** Returns a data: URL for the generated image, or null if none came back. */
export async function generateImage(prompt: string, aspectRatio: string): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new Error('GEMINI_API_KEY is not set.')
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio } },
      }),
    },
  )
  if (!res.ok) {
    console.warn(`[gemini] ${res.status} ${(await res.text()).slice(0, 300)}`)
    return null
  }
  const body = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> } }>
  }
  for (const part of body.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.data) {
      return `data:${part.inlineData.mimeType ?? 'image/png'};base64,${part.inlineData.data}`
    }
  }
  return null
}

/** Returns a data: URL for the MP3, or null on failure. */
export async function generateSpeech(
  text: string,
  voiceId: string,
  voiceSettings: { stability: number; similarity_boost: number; style: number },
): Promise<string | null> {
  const key = process.env.ELEVENLABS_API_KEY
  if (!key) throw new Error('ELEVENLABS_API_KEY is not set.')
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_64`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'xi-api-key': key, Accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: 'eleven_flash_v2_5', voice_settings: voiceSettings }),
    },
  )
  if (!res.ok) {
    console.warn(`[elevenlabs] ${res.status} ${(await res.text()).slice(0, 300)}`)
    return null
  }
  const audio = Buffer.from(await res.arrayBuffer())
  return `data:audio/mpeg;base64,${audio.toString('base64')}`
}
