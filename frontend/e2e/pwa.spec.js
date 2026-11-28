import { expect, test } from '@playwright/test'

/** Wait until a service worker controls the page (reload once if needed). */
async function waitForServiceWorker(page) {
  await page.evaluate(() => navigator.serviceWorker.ready)
  if (
    !(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
  ) {
    await page.reload()
  }
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true)
}

async function openHomeWithItems(page) {
  await page.goto('/')
  await expect(
    page.getByRole('heading', {
      name: /Lost something\? Someone may have already found it/,
    }),
  ).toBeVisible()
  await expect(page.locator('a[href^="/items/"] h3').first()).toBeVisible()
}

test.describe('installable PWA', () => {
  test('serves a valid web app manifest with working icons', async ({
    page,
    request,
  }) => {
    await page.goto('/')
    const href = await page.locator('link[rel="manifest"]').getAttribute('href')
    const res = await request.get(href)
    expect(res.ok()).toBe(true)
    const manifest = await res.json()

    expect(manifest).toMatchObject({
      name: 'Foundly — Lost & Found',
      short_name: 'Foundly',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: '#0f766e',
    })
    const sizes = manifest.icons.map(
      (i) => `${i.sizes}${i.purpose ? `:${i.purpose}` : ''}`,
    )
    expect(sizes).toEqual(
      expect.arrayContaining(['192x192', '512x512', '512x512:maskable']),
    )

    for (const icon of manifest.icons) {
      const img = await request.get(new URL(icon.src, res.url()).toString())
      expect(img.ok(), icon.src).toBe(true)
      expect(img.headers()['content-type']).toContain('image/png')
    }
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      '#0f766e',
    )
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1)
  })

  test('registers a service worker that precaches the app shell and pages', async ({
    page,
  }) => {
    await page.goto('/')
    await waitForServiceWorker(page)

    const cached = await page.evaluate(async () => {
      const names = await caches.keys()
      const precache = names.find((n) => n.includes('precache'))
      const keys = await (await caches.open(precache)).keys()
      return keys.map((r) => new URL(r.url).pathname)
    })
    expect(cached).toEqual(
      expect.arrayContaining([
        '/index.html',
        '/manifest.webmanifest',
        '/pwa-192x192.png',
      ]),
    )
    // Lazy page chunks are precached too, so every page opens offline.
    for (const pageChunk of [
      'AboutPage',
      'ItemPage',
      'ProfilePage',
      'ReportPage',
    ]) {
      expect(
        cached.some((p) => p.includes(`/assets/${pageChunk}-`)),
        pageChunk,
      ).toBe(true)
    }
  })

  test('meets Chrome’s installability checks', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Uses the Chrome DevTools Protocol')
    await page.goto('/')
    await waitForServiceWorker(page)
    const cdp = await page.context().newCDPSession(page)
    const { installabilityErrors } = await cdp.send(
      'Page.getInstallabilityErrors',
    )
    expect(installabilityErrors).toEqual([])
  })
})

test.describe('offline', () => {
  test('keeps working offline with cached pages and data, and says so', async ({
    page,
    context,
  }) => {
    await openHomeWithItems(page)
    await waitForServiceWorker(page)
    // Reload under the service worker so this visit's data goes through it.
    await openHomeWithItems(page)
    const firstItem = page.locator('a[href^="/items/"]').first()
    const itemHref = await firstItem.getAttribute('href')
    const itemTitle = await firstItem.locator('h3').textContent()
    await firstItem.click()
    await expect(
      page.getByRole('heading', { level: 1, name: itemTitle }),
    ).toBeVisible()

    await context.setOffline(true)

    // The app shell and previously loaded data come from the cache.
    await page.goto('/')
    await expect(page.getByText("You're offline.")).toBeVisible()
    await expect(
      page.getByRole('heading', { name: /Lost something\?/ }),
    ).toBeVisible()
    await expect(page.locator('a[href^="/items/"] h3').first()).toBeVisible()

    await page.goto(itemHref)
    await expect(
      page.getByRole('heading', { level: 1, name: itemTitle }),
    ).toBeVisible()

    // A lazy page that was never opened still loads (precached chunk).
    await page.goto('/about')
    await expect(
      page.getByRole('heading', { name: 'About Foundly' }),
    ).toBeVisible()

    // Data that was never fetched: the offline page instead of a spinner.
    await page.goto('/items/987654321')
    await expect(
      page.getByRole('heading', { name: "You're offline" }),
    ).toBeVisible()

    await page.goto('/offline')
    await expect(
      page.getByRole('heading', { name: "You're offline" }),
    ).toBeVisible()

    // Reconnecting: indicator clears and the user is told.
    await page.goto('/')
    await context.setOffline(false)
    await expect(page.getByText('Back online')).toBeVisible()
    await expect(page.getByText("You're offline.")).toBeHidden()
  })

  test('caches public item data but never private data', async ({ page }) => {
    // Demo account from `python -m app.seed`; override for a deployed site.
    const email = process.env.E2E_EMAIL ?? 'demo1@example.com'
    const password = process.env.E2E_PASSWORD ?? 'Foundly-demo-1'

    await page.goto('/')
    await waitForServiceWorker(page)
    await page.goto('/login')
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Log in' }).click()
    await expect(page.getByRole('link', { name: 'Your profile' })).toBeVisible()

    // Visit pages backed by private endpoints, then public ones.
    for (const [path, heading] of [
      ['/profile', email],
      ['/reports', 'My lost items'],
      ['/dashboard', 'My activity'],
    ]) {
      await page.goto(path)
      await expect(
        page.getByRole('heading', { level: 1, name: heading }),
      ).toBeVisible()
    }
    await openHomeWithItems(page)

    const urls = await page.evaluate(async () => {
      const all = []
      for (const name of await caches.keys()) {
        if (name.includes('precache')) continue
        for (const req of await (await caches.open(name)).keys())
          all.push(req.url)
      }
      return all
    })
    expect(urls.some((u) => /\/api\/v1\/items(\?|$)/.test(u))).toBe(true)
    for (const url of urls) {
      expect(url).not.toMatch(
        /\/api\/v1\/(me|auth|claims|recovery-cases)|\/items\/mine|\/claims(\?|$)/,
      )
    }
  })
})
