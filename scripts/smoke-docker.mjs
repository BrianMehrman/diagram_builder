// The browser half of smoke-docker.sh: the production page renders, and signing in reaches the
// API through nginx and shows the start page.
import { chromium, expect } from '@playwright/test'

const { SMOKE_URL, SMOKE_EMAIL, SMOKE_PASSWORD } = process.env

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto(SMOKE_URL)
  await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible({ timeout: 15_000 })
  console.log('ok   the login page renders')

  await page.getByLabel(/email/i).fill(SMOKE_EMAIL)
  await page.getByLabel(/password/i).fill(SMOKE_PASSWORD)
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page).not.toHaveURL(/\/login/, { timeout: 15_000 })
  await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 15_000 })
  console.log('ok   signing in shows the start page')

  expect(errors, 'errors thrown on the page').toEqual([])
} finally {
  await browser.close()
}
