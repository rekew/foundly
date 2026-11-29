import { expect, test } from '@playwright/test'

/**
 * The complete user workflow, end to end against a real API:
 * browsing (100+ items, search, filters, sorting, pagination, URL state,
 * item details), authentication, CRUD on found items and lost item reports,
 * the claim → approve business operation, personalization that survives
 * logout/login, and the dashboard.
 *
 * It creates two throwaway accounts (e2e-<run>-finder / -owner@example.com)
 * and deletes the item and report it creates. Run against the deployed app:
 *   BASE_URL=https://foundly-steel.vercel.app pnpm test:e2e
 */

const RUN = Date.now().toString(36)
const PASSWORD = 'E2e-pass-1!'
const ITEM_TITLE = `Green umbrella ${RUN}`
const ITEM_TITLE_EDITED = `Green folding umbrella ${RUN}`
const REPORT_TITLE = `Lost green umbrella ${RUN}`

function apiUrl(baseURL) {
  return process.env.E2E_API_URL ?? `${baseURL}/api/v1`
}

/** Search params of the current page as a plain object. */
function query(page) {
  return Object.fromEntries(new URL(page.url()).searchParams)
}

async function register(page, email) {
  await page.goto('/register')
  await page.getByLabel('Email').fill(email)
  // Password rules are checked in the form before anything is sent.
  await page.getByLabel('Password', { exact: true }).fill('short')
  await page.getByLabel('Confirm password').fill('short')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText(/at least 8 characters/i).first()).toBeVisible()
  await expect(page).toHaveURL(/\/register/)

  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Confirm password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('Welcome to Foundly!')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Your profile' })).toBeVisible()
}

async function logIn(page, email) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByText('Welcome back!')).toBeVisible()
}

async function logOut(page) {
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page.getByText('Logged out')).toBeVisible()
}

test.describe('browsing as a guest', () => {
  test('lists 100+ items with search, filters, sorting, pagination and URL state', async ({
    page,
    request,
    baseURL,
  }) => {
    test.setTimeout(120_000)
    const res = await request.get(`${apiUrl(baseURL)}/items?limit=1`)
    expect(res.ok()).toBe(true)
    const { total } = await res.json()
    expect(total).toBeGreaterThanOrEqual(100)

    await page.goto('/items?status=all')
    const count = page.getByText(/^\d+ items?/)
    await expect(count).toHaveText(`${total} items`)

    // Debounced search goes to the URL and the API.
    await page.getByLabel('Search found items').fill('wallet')
    await expect.poll(() => query(page).q).toBe('wallet')
    await expect(count).toContainText('matching “wallet”')

    // Category, status and sort filters.
    await page.getByRole('button', { name: 'Keys', exact: true }).click()
    await expect.poll(() => query(page).category).toBe('keys')
    await page.getByLabel('Search found items').fill('')
    await expect.poll(() => query(page).q).toBeUndefined()
    await page.getByRole('button', { name: 'Waiting for owner' }).click()
    await expect.poll(() => query(page).status).toBeUndefined() // default
    await page.getByLabel('Sort by').selectOption({ label: 'Title A–Z' })
    await expect.poll(() => query(page).sort).toBe('title')
    // Wait for the sorted page to replace the previous one.
    const titles = page.locator('a[href^="/items/"] h3')
    const isSorted = (list) =>
      list.length > 1 &&
      list.every((t, i) => i === 0 || list[i - 1].localeCompare(t, 'en') <= 0)
    await expect
      .poll(async () => isSorted(await titles.allInnerTexts()))
      .toBe(true)

    // Pagination, then the state survives a reload and back navigation.
    await page.getByRole('button', { name: 'All categories' }).click()
    await page
      .getByRole('navigation', { name: 'Pagination' })
      .getByRole('button', { name: /Next/ })
      .click()
    await expect.poll(() => query(page).page).toBe('2')
    const pageTwoUrl = page.url()
    await page.reload()
    await expect(page.getByLabel('Sort by')).toHaveValue(/title/)
    expect(page.url()).toBe(pageTwoUrl)
    await page.goBack()
    await expect.poll(() => query(page).page).toBeUndefined()
  })

  test('item details show at least seven meaningful fields', async ({
    page,
  }) => {
    await page.goto('/items')
    const first = page.locator('a[href^="/items/"]').first()
    const href = await first.getAttribute('href')
    await first.click()
    await expect(page).toHaveURL(href)

    await expect(page.getByRole('heading', { level: 1 })).not.toBeEmpty()
    await expect(page.locator('dl dt', { hasText: 'Reference' })).toBeVisible()
    const fields = {}
    for (const dt of await page.locator('dl dt').all()) {
      const value = await dt
        .locator('xpath=following-sibling::dd[1]')
        .innerText()
      fields[await dt.innerText()] = value.trim()
    }
    for (const label of [
      'Category',
      'Status',
      'Found at',
      'Found on',
      'Posted',
      'Reference',
    ]) {
      expect(fields[label], label).toBeTruthy()
    }
    // Plus the title (h1), the description and the photo.
    await expect(page.locator('article p.whitespace-pre-line')).not.toBeEmpty()
    await expect(page.locator('article').first()).toBeVisible()
  })

  test('handles unknown items, unknown routes and protected pages', async ({
    page,
  }) => {
    await page.goto('/items/99999999')
    await expect(
      page.getByText(/not found|doesn.t exist/i).first(),
    ).toBeVisible()
    await page.goto('/no-such-page')
    await expect(page.getByText('This page got lost')).toBeVisible()
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/)
  })
})

test('complete signed-in workflow across two users', async ({ browser }) => {
  test.setTimeout(240_000)
  const finderEmail = `e2e-${RUN}-finder@example.com`
  const ownerEmail = `e2e-${RUN}-owner@example.com`
  const finderCtx = await browser.newContext()
  const ownerCtx = await browser.newContext()
  const finder = await finderCtx.newPage()
  const owner = await ownerCtx.newPage()
  for (const p of [finder, owner]) p.on('dialog', (dialog) => dialog.accept())

  let itemPath
  let reportPath

  await test.step('signup with validation, then the session is shown', async () => {
    await register(finder, finderEmail)
    await register(owner, ownerEmail)
  })

  await test.step('finder creates and edits a found item', async () => {
    await finder.goto('/items/new')
    await finder.getByLabel('What did you find?').fill(ITEM_TITLE)
    await finder.getByLabel('Category').selectOption('bags')
    await finder.getByLabel('Where did you find it?').fill('Main library')
    await finder
      .getByLabel('Description')
      .fill('Green umbrella with a wooden handle, left by the entrance.')
    await finder.getByRole('button', { name: 'Publish listing' }).click()
    await expect(finder.getByText('Listing published')).toBeVisible()
    await expect(finder).toHaveURL(/\/items\/\d+$/)
    itemPath = new URL(finder.url()).pathname

    await finder.getByRole('link', { name: 'Edit' }).click()
    await finder.getByLabel('What did you find?').fill(ITEM_TITLE_EDITED)
    await finder.getByRole('button', { name: 'Save changes' }).click()
    await expect(finder.getByText('Listing updated')).toBeVisible()
    await finder.reload()
    await expect(
      finder.getByRole('heading', { level: 1, name: ITEM_TITLE_EDITED }),
    ).toBeVisible()
  })

  await test.step('the new item is found by search', async () => {
    await owner.goto('/items')
    await owner.getByLabel('Search found items').fill(`folding umbrella ${RUN}`)
    await expect(owner.getByText(/^1 item matching/)).toBeVisible()
    await owner
      .getByRole('link', { name: new RegExp(ITEM_TITLE_EDITED) })
      .click()
    await expect(owner).toHaveURL(itemPath)
  })

  await test.step('owner creates, edits and reloads a lost item report', async () => {
    await owner.goto('/reports/new')
    await owner.getByLabel('What did you lose?').fill(REPORT_TITLE)
    await owner.getByLabel('Category').selectOption('bags')
    await owner.getByLabel('Where did you lose it?').fill('Main library')
    await owner
      .getByLabel('Description')
      .fill('Green umbrella, wooden handle. Lost on my way out of the library.')
    await owner.getByRole('button', { name: 'Find matches' }).click()
    await expect(
      owner.getByText('Report saved. Here are possible matches.'),
    ).toBeVisible()
    await expect(owner).toHaveURL(/\/reports\/\d+$/)
    reportPath = new URL(owner.url()).pathname

    await owner.getByRole('link', { name: 'Edit' }).click()
    await owner
      .getByLabel('Where did you lose it?')
      .fill('Main library, 2nd floor')
    await owner.getByRole('button', { name: 'Save changes' }).click()
    await expect(owner.getByText('Report updated')).toBeVisible()
    await owner.reload()
    await expect(
      owner.getByText('Main library, 2nd floor').first(),
    ).toBeVisible()
  })

  await test.step('owner claims the item from the report matches', async () => {
    const match = owner.locator('li').filter({ hasText: ITEM_TITLE_EDITED })
    await expect(match).toBeVisible()
    await match.getByRole('button', { name: 'This is mine' }).click()
    await owner
      .getByLabel('Why is this yours?')
      .fill('It has my initials carved into the wooden handle.')
    await owner.getByRole('button', { name: /claim/i }).last().click()
    await expect(owner.getByText(/pending/i).first()).toBeVisible()
  })

  await test.step('owner saves the item with a note and sets preferences', async () => {
    await owner.goto(itemPath)
    await owner.getByRole('button', { name: /^Save/ }).first().click()
    await expect(owner.getByText('Saved to your profile')).toBeVisible()

    await owner.goto('/profile')
    await owner
      .getByRole('button', { name: `Edit note for ${ITEM_TITLE_EDITED}` })
      .click()
    await owner
      .getByLabel(`Note for ${ITEM_TITLE_EDITED}`, { exact: true })
      .fill('Check with the library desk')
    await owner.getByRole('button', { name: 'Save note' }).click()
    await expect(owner.getByText('Check with the library desk')).toBeVisible()
    await owner.getByLabel('Items per page').selectOption('24')
  })

  await test.step('personal data survives logout and login', async () => {
    await logOut(owner)
    await owner.goto('/profile')
    await expect(owner).toHaveURL(/\/login/)
    await logIn(owner, ownerEmail)
    await owner.goto('/profile')
    await expect(owner.getByText('Check with the library desk')).toBeVisible()
    await expect(owner.getByLabel('Items per page')).toHaveValue('24')
    await owner.goto('/items')
    await expect(owner.locator('a[href^="/items/"] h3')).toHaveCount(24)
  })

  await test.step('finder sees the claim on the dashboard and approves it', async () => {
    await finder.goto('/dashboard')
    const review = finder.locator('#to-review')
    await expect(review.getByText(ITEM_TITLE_EDITED)).toBeVisible()
    await expect(
      finder.locator('a[href="/dashboard#to-review"]'),
    ).toContainText('On 1 item')
    await review
      .getByRole('link', { name: new RegExp(ITEM_TITLE_EDITED) })
      .click()
    await expect(finder).toHaveURL(itemPath)
    await expect(finder.getByText(ownerEmail).first()).toBeVisible()
    await finder.getByRole('button', { name: 'Approve' }).click()
    await expect(finder.getByText(/returned/i).first()).toBeVisible()
  })

  await test.step('owner sees the outcome on the report and dashboard', async () => {
    await owner.goto(reportPath)
    await expect(owner.getByText(/recovered/i).first()).toBeVisible()
    await expect(owner.getByText(finderEmail).first()).toBeVisible()
    await owner.goto('/dashboard')
    await expect(
      owner.locator('a[href="/dashboard?tab=claims#records"]').first(),
    ).toContainText('1 approved')
  })

  await test.step('delete the report and the item', async () => {
    await owner.goto(reportPath)
    await owner.getByRole('button', { name: 'Delete' }).click()
    await expect(owner).toHaveURL(/\/reports$/)
    await owner.goto(reportPath)
    await expect(
      owner.getByText(/not found|doesn.t exist/i).first(),
    ).toBeVisible()

    await finder.goto(itemPath)
    await finder.getByRole('button', { name: 'Delete' }).click()
    await expect(finder).not.toHaveURL(itemPath)
    await finder.goto(itemPath)
    await expect(
      finder.getByText(/not found|doesn.t exist/i).first(),
    ).toBeVisible()
  })

  await test.step('logout ends the session', async () => {
    await logOut(finder)
    await finder.goto('/dashboard')
    await expect(finder).toHaveURL(/\/login/)
  })

  await finderCtx.close()
  await ownerCtx.close()
})
