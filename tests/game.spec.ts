/**
 * The important path, end to end, against the REAL integrations:
 * open a case (Claude) → photos develop (Gemini) → interrogate a suspect
 * (Claude actor, signed reply, voice via ElevenLabs) → accuse → verdict.
 *
 * Costs roughly $0.10–0.20 of owner credits per run, so it's opt-in:
 *   IR_E2E=1 npx deepspace test run e2e --grep "full case"
 *
 * Also asserts the security properties that matter for a public URL:
 * the answer is never in the browser, and paid integrations can't be called
 * through the generic proxy.
 */
import { test, expect, loadAllTestAccounts } from 'deepspace/testing'

test.skip(loadAllTestAccounts().length < 1, 'Needs 1 test account (npx deepspace test accounts create …)')

test('paid integrations are closed on the generic proxy', async ({ request }) => {
  for (const ep of ['anthropic/chat-completion', 'gemini/generate-image', 'elevenlabs/generate-speech', 'openai/chat-completion']) {
    const res = await request.post(`/api/integrations/${ep}`, { data: {} })
    expect(res.status(), ep).toBe(403)
  }
  const action = await request.post('/api/actions/openNewCase', { data: {} })
  expect(action.status()).toBe(401)
})

test('full case: open, interrogate, accuse', async ({ users }) => {
  test.skip(!process.env.IR_E2E, 'Spends real credits; set IR_E2E=1 to run.')
  test.setTimeout(240_000)
  const [{ page }] = await users(1)

  // Capture the sealed token + public case as the browser receives them.
  let openPayload = ''
  page.on('response', async (res) => {
    if (res.url().endsWith('/api/actions/openNewCase')) openPayload = await res.text()
  })

  await page.goto('/play')
  await page.getByTestId('setting-lodge').click()
  await page.getByTestId('open-case').click()
  await expect(page.getByTestId('case-loading')).toBeVisible()
  await expect(page.getByTestId('case-title')).toBeVisible({ timeout: 120_000 })

  // The browser never sees who did it.
  const body = JSON.parse(openPayload) as { success: boolean; data: { token: string; case: Record<string, unknown> } }
  expect(body.success).toBe(true)
  const publicJson = JSON.stringify(body.data.case)
  for (const leaked of ['killerId', 'isKiller', 'secret', 'pressurePoint', 'solution']) {
    expect(publicJson, `public case leaks ${leaked}`).not.toContain(leaked)
  }

  // Photos develop (3 portraits + scene).
  await expect(page.locator('img[alt="Crime scene"]')).toBeVisible({ timeout: 90_000 })
  await expect(page.locator('[data-testid^="suspect-s"] img')).toHaveCount(3, { timeout: 90_000 })

  // Interrogate suspect 1.
  await page.getByTestId('suspect-s1').click()
  await page.getByTestId('question-input').fill('Where exactly were you at the time of death, and who saw you?')
  await page.getByTestId('ask').click()
  await expect(page.getByTestId('suspect-line').first()).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('suspect-line').first()).not.toBeEmpty()
  await expect(page.getByText('7 questions left')).toBeVisible()

  // Survives a refresh (IndexedDB), without re-generating the case.
  await page.reload()
  await expect(page.getByTestId('case-title')).toBeVisible({ timeout: 30_000 })

  // Accuse and get a verdict with a revealed solution.
  await page.getByTestId('accuse-open').click()
  await page.getByTestId('accuse-s2').click()
  await page.getByTestId('reasoning').fill('Their alibi has nobody to confirm it and the evidence points their way.')
  await page.getByTestId('accuse-submit').click()
  await expect(page.getByTestId('verdict')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('verdict-stamp')).toHaveText(/Case closed|Wrong man/)
})
