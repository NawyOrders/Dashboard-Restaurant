import { expect, test, type Page } from '@playwright/test'
import { staffLoginResponse, currentUserResponse } from '../src/test/fixtures'
import { translations, type Lang } from '../src/i18n'

async function signIn(page: Page, lang: Lang) {
  await page.route('**/api/v1/auth/**', async (route) => {
    if (route.request().url().endsWith('/login')) {
      expect(route.request().postDataJSON()).toEqual({ email: 'owner@example.test', password: 'fixture-only' })
      await route.fulfill({ json: staffLoginResponse('Owner') })
    } else if (route.request().url().endsWith('/me')) {
      await route.fulfill({ json: currentUserResponse('Owner') })
    } else {
      await route.fulfill({ json: { isSuccess: true } })
    }
  })
  await page.goto('/')
  if (lang === 'en') await page.getByRole('button', { name: 'English', exact: true }).click()
  await page.getByRole('button', { name: translations[lang].auth.submit, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: translations[lang].auth.welcome })).toBeVisible()
}

for (const width of [320, 390, 768, 1024, 1440]) {
  for (const lang of ['ar', 'en'] as const) {
    test(`dashboard layout ${lang} ${width}px`, async ({ page }, testInfo) => {
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      await page.setViewportSize({ width, height: 1000 })
      await signIn(page, lang)
      const t = translations[lang]
      await expect(page.locator('html')).toHaveAttribute('dir', t.dir)
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      for (const name of [t.chart.title, t.topItems.title, t.orders.title]) {
        await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
      }
      await expect(page.getByText(t.auth.liveTitle, { exact: true })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      if (width >= 1024) {
        await expect(page.getByRole('navigation', { name: t.nav.label })).toBeVisible()
      } else {
        await expect(page.getByRole('button', { name: t.actions.menu, exact: true })).toBeVisible()
      }
      await expect(page.getByRole('button', { name: t.logout, exact: true })).toBeVisible()
      if (width === 390 || width === 1440) {
        await page.screenshot({ path: testInfo.outputPath(`dashboard-${lang}-${width}.png`), fullPage: true })
      }
      expect(errors).toEqual([])
    })
  }
}

for (const lang of ['ar', 'en'] as const) {
  test(`dashboard interactions ${lang} 1440px`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/?mock=1')
    if (lang === 'en') await page.getByRole('button', { name: 'English', exact: true }).click()
    const t = translations[lang]
    await page.getByRole('button', { name: t.auth.demoOwner, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: t.auth.welcome })).toBeVisible()
    const dialog = page.getByRole('dialog')
    const isOpen = page.getByRole('switch', { name: t.actions.toggleOpen })
    await isOpen.click()
    await expect(isOpen).toHaveAttribute('aria-checked', 'false')
    await isOpen.click()
    await expect(isOpen).toHaveAttribute('aria-checked', 'true')

    await page.getByRole('button', { name: t.chart.month, exact: true }).click()
    await expect(page.getByText(t.chart.monthSubtitle('0'), { exact: true })).toBeVisible()
    await expect(page.getByText(t.home.noSales, { exact: true })).toBeVisible()
    await page.getByRole('button', { name: t.chart.week, exact: true }).click()
    await expect(page.getByText(t.chart.subtitle('0'), { exact: true })).toBeVisible()

    const search = page.getByRole('searchbox', { name: t.searchPlaceholder })
    await search.fill('no-such-customer')
    await search.press('Enter')
    await expect(page.getByText(t.search.empty, { exact: true })).toBeVisible()
    await page.getByRole('button', { name: t.actions.clearSearch, exact: true }).click()
    await search.fill('ORD-2841')
    await page.getByRole('button', { name: /ORD-2841/ }).click()
    await expect(page.getByRole('status').filter({ hasText: 'ORD-2841' })).toBeVisible()
    await page.getByRole('button', { name: t.actions.clearSearch, exact: true }).click()

    await page.getByRole('button', { name: `${t.stats.salesToday} — ${t.actions.viewDetails}`, exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: t.stats.salesToday })).toBeVisible()
    await page.getByRole('button', { name: `${t.actions.viewDetails} — ${t.topItems.title}`, exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: t.topItems.subtitle })).toBeVisible()
    await page.getByRole('button', { name: t.orders.viewAll, exact: true }).click()
    await expect(page).toHaveURL(/\/orders$/)
    await page.getByRole('button', { name: t.nav.home, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: t.auth.welcome })).toBeVisible()

    await page.getByRole('button', { name: t.actions.notifications, exact: true }).click()
    await expect(dialog.getByText(t.notifications.empty, { exact: true })).toBeVisible()
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: new RegExp(`^${t.nav.settings}`) }).first().click()
    await expect(page).toHaveURL(/\/settings$/)
    await page.getByLabel(t.settingsPage.restaurantName, { exact: true }).fill('Restaurant'.repeat(3))
    await page.getByRole('button', { name: t.settingsPage.save, exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: t.settingsPage.saved })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    await page.getByRole('button', { name: t.nav.langToggle, exact: true }).click()
    const other = translations[lang === 'ar' ? 'en' : 'ar']
    await expect(page.locator('html')).toHaveAttribute('dir', other.dir)
    await expect(page.getByRole('heading', { name: other.settingsPage.title, exact: true })).toBeVisible()
    await page.getByRole('button', { name: other.logout, exact: true }).click()
    await expect(page.getByLabel(other.auth.password, { exact: true })).toHaveValue('')
    await expect(page.getByRole('button', { name: other.roles.owner, exact: true })).toHaveCount(0)
    expect(errors).toEqual([])
  })
}
