import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { unlink } from 'node:fs/promises'
import { config } from 'dotenv'
import { chromium, type Browser, type Page } from 'playwright-core'
import { preview } from 'vite'
import { MediaWorker } from '../src/modules/media/worker.js'
import { disk, incoming } from '../src/modules/media/storage.js'
import { run } from '../src/modules/media/ffmpeg.js'
import { pattern } from '../scripts/pattern.js'
import { createClient } from '../src/database/client.js'
import { Delivery } from '../src/modules/admin/notifications.js'

process.env.NODE_ENV = 'test'
config({ path: '.env.test', quiet: true })
const origin = 'http://127.0.0.1:5190'
process.env.WEB_ORIGIN = origin
const db = createClient(process.env.TEST_DATABASE_URL, 'test')
const admin = randomUUID(),
  member = randomUUID(),
  slug = randomUUID(),
  feature = randomUUID(),
  password = randomUUID()
const email = (id: string) => id + '@example.invalid'
const title = 'Biển ' + slug.slice(0, 8)
const time = (seconds: number) =>
  new Date(Date.now() + 7 * 3600000 + seconds * 1000).toISOString().slice(0, 19)

async function cleanup() {
  const assets = await db.mediaAsset.findMany({ where: { uploadedById: admin } })
  const id = { in: [admin, member] }
  const movies = await db.movie.findMany({ where: { slug: { in: [slug, feature] } } })
  const movieId = { in: movies.map((m) => m.id) }
  const episode = { season: { movieId } }
  await db.$transaction(async (tx) => {
    await tx.userNotification.deleteMany({ where: { userId: id } })
    await tx.notification.deleteMany({ where: { OR: [{ movieId }, { authorId: admin }] } })
    await tx.banner.deleteMany({ where: { movieId } })
    await tx.movieReport.deleteMany({ where: { movieId } })
    await tx.comment.deleteMany({ where: { movieId } })
    await tx.rating.deleteMany({ where: { movieId } })
    await tx.credit.deleteMany({ where: { movieId } })
    await tx.person.deleteMany({ where: { name: slug } })
    await tx.country.deleteMany({ where: { slug } })
    await tx.transcodeJob.deleteMany({ where: { episode } })
    await tx.videoSource.deleteMany({ where: { episode } })
    await tx.episode.deleteMany({ where: episode })
    await tx.season.deleteMany({ where: { movieId } })
    await tx.genre.deleteMany({ where: { slug: { startsWith: slug + '-page-' } } })
    await tx.movieGenre.deleteMany({ where: { movieId } })
    await tx.movie.deleteMany({ where: { id: movieId } })
    await tx.genre.deleteMany({ where: { slug } })
    await tx.auditLog.deleteMany({ where: { actorId: admin } })
    await tx.mediaAsset.deleteMany({ where: { uploadedById: admin } })
    await tx.refreshSession.deleteMany({ where: { userId: id } })
    await tx.notificationPreference.deleteMany({ where: { userId: id } })
    await tx.user.deleteMany({ where: { id } })
  })
  for (const asset of assets) await disk.remove(asset.storageKey)
}
async function login(page: Page, id: string) {
  await page.goto('/admin')
  await page.waitForURL('**/login?**')
  await page.getByLabel('Email', { exact: true }).fill(email(id))
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await page.waitForURL('**/admin')
}
test('Admin console through Chrome, Nest, MySQL and FFmpeg', async () => {
  const [row] = await db.$queryRaw<{ name: string }[]>`SELECT DATABASE() AS name`
  assert.equal(row.name, 'moviex_test')
  const { createApp } = await import('../src/app.js')
  const app = await createApp()
  let browser: Browser | undefined, server: Awaited<ReturnType<typeof preview>> | undefined
  const files: string[] = []
  try {
    await app.listen(0, '127.0.0.1')
    const target = await app.getUrl()
    server = await preview({
      configFile: resolve('../web/vite.config.ts'),
      root: resolve('../web'),
      preview: {
        host: '127.0.0.1',
        port: 5190,
        strictPort: true,
        proxy: { '/api': target, '/media': target },
      },
    })
    const passwordHash = await (await import('bcrypt')).default.hash(password, 10)
    for (const id of [admin, member])
      await db.user.create({
        data: {
          id,
          role: id === admin ? 'ADMIN' : 'USER',
          displayName: id === admin ? 'Quản trị thử' : 'Thành viên thử',
          email: email(id),
          passwordHash,
          verifiedAt: new Date(),
        },
      })
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
      headless: true,
    })
    const user = await browser.newPage({ baseURL: origin })
    await login(user, member)
    await user.getByText(/403 ·/).waitFor()
    const page = await browser.newPage({ baseURL: origin, reducedMotion: 'reduce' })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.name))
    let discard = true
    let prompts = 0
    page.on('dialog', async d => {
      prompts++
      if (discard) await d.accept()
      else await d.dismiss()
    })
    page.setDefaultTimeout(15000)
    const input = (key: string) => page.locator('body [name="' + key + '"]')
    const btn = (name: string) => page.getByRole('button', { name, exact: true })
    const line = (text: string) => page.locator('tbody tr').filter({ hasText: text }).first()
    const action = async (text: string, name: string) =>
      line(text).getByRole('button', { name, exact: true }).click()
    const go = async (key: string) => {
      await page.goto('/admin/' + key)
      await page.locator('.workspace h1').waitFor()
    }
    const save = async () => {
      await btn('Lưu').click()
      await page.locator('dialog').waitFor({ state: 'detached' })
    }
    const fit = async () => {
      // Recharts updates SVG dimensions asynchronously via ResizeObserver.
      await page.waitForFunction(() => [...document.querySelectorAll('.recharts-responsive-container')].every(
        box => Math.abs((box.querySelector('svg')?.getBoundingClientRect().width ?? 0) - box.clientWidth) <= 1,
      ), undefined, { timeout: 3000 })
      const { width, viewport } = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth, viewport: innerWidth,
      }))
      assert.ok(width <= viewport, `Page width ${width} exceeds viewport ${viewport}`)
    }
    await login(page, admin)
    await page.locator('.metrics strong').first().waitFor()
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await fit()
      if (process.env.MOVIEX_SCREENSHOTS === '1')
        await page.screenshot({ path: resolve('../../storage/admin-' + width + '.png') })
      if (width < 900) {
        await btn('Menu quản trị').click()
        await page.locator('aside').waitFor()
        await page.waitForFunction(() => document.activeElement?.matches('#adminNav a.active'))
        await page.keyboard.press('Escape')
        await page.waitForFunction(() => document.activeElement?.id === 'adminToggle')
      }
    }
    await go('movies')
    await page.locator('a[href="/admin/genres"]').first().click()
    await page.waitForURL('**/admin/genres')
    await page.goBack()
    await btn('Thêm phim').click()
    await input('title').fill('Nháp thử')
    discard = false
    const back = page.waitForEvent('dialog')
    await page.evaluate(() => history.back())
    await back
    await page.waitForURL('**/admin/movies/new')
    assert.equal(await input('title').inputValue(), 'Nháp thử')
    await Promise.all([
      page.waitForEvent('dialog'),
      page.locator('a[href="/admin/genres"]').first().click(),
    ])
    assert.equal(await input('title').inputValue(), 'Nháp thử')
    const before = prompts
    await input('title').fill('')
    await page.goBack()
    await page.waitForURL('**/admin/movies')
    assert.equal(prompts, before)
    await page.goForward()
    await input('title').fill('Bản khác')
    await Promise.all([page.waitForEvent('dialog'), page.evaluate(() => history.back())])
    await page.waitForFunction(() => location.pathname.endsWith('/new'))
    discard = true
    await page.locator('a[href="/admin/genres"]').first().click()
    await page.waitForURL('**/admin/genres')
    await page.goto('/admin/not-a-route')
    await page.getByText(/404 ·/).waitFor()
    const sample = await pattern(5),
      dir = await incoming(),
      png = join(dir, slug + '.png')
    files.push(sample.path, png)
    await run('ffmpeg', ['-i', sample.path, '-frames:v', '1', png], dir)
    await db.genre.createMany({ data: Array.from({ length: 24 }, (_, i) => ({
      slug: slug + '-page-' + i, name: slug + ' page ' + i,
    })) })
    await go('genres')
    await btn('Thêm thể loại').click()
    await input('name').fill(title)
    await input('slug').fill(slug)
    await save()
    await line(title).waitFor()
    await action(title, 'Sửa')
    await input('name').fill('   ')
    await btn('Lưu').click()
    await page.locator('dialog [role=alert]').waitFor()
    await btn('Đóng').click()
    const genre = await db.genre.findUniqueOrThrow({ where: { slug } })
    await go('countries')
    await btn('Thêm quốc gia').click()
    await input('name').fill(title)
    await input('slug').fill(slug)
    await save()
    const country = await db.country.findUniqueOrThrow({ where: { slug } })
    await go('people')
    await btn('Thêm nghệ sĩ').click()
    await input('name').fill(slug)
    await input('nationalityId').selectOption(country.id)
    await save()
    const person = await db.person.findFirstOrThrow({ where: { name: slug } })
    await go('settings')
    await input('site').waitFor()
    await input('duration').fill('0')
    assert.equal(await input('duration').evaluate((el) => (el as HTMLInputElement).checkValidity()), false)
    for (const [kind, key] of [
      ['MOVIE', feature],
      ['TV_SERIES', slug],
    ]) {
      await go('movies/new')
      await input('title').fill(kind === 'MOVIE' ? 'Lẻ ' + title : title)
      await input('slug').fill(key)
      await input('synopsis').fill('Nội dung thử nghiệm')
      await input('releaseYear').fill('2026')
      await input('kind').selectOption(kind)
      await input('genreIds').selectOption(genre.id)
      const search = page.getByRole('searchbox', { name: 'Tìm genreIds' })
      const result = page.waitForResponse(r => r.url().includes('/admin/genres?') && r.url().includes('q=page'))
      await search.fill('page')
      await result
      await input('genreIds').locator('option').filter({ hasText: 'page' }).first().waitFor({ state: 'attached' })
      assert.equal(await input('genreIds').inputValue(), genre.id)
      if (key === slug) {
        await btn('Thêm phân công').click()
        await input('personId').selectOption(person.id)
        await input('characterName').fill('An')
        await page.getByLabel(/Tải POSTER/).setInputFiles(png)
        await page.getByAltText('Xem trước hình ảnh').first().waitFor()
      }
      await btn('Lưu').click()
      await page.waitForURL('**/admin/movies')
      await line(title).waitFor()
    }
    const movie = await db.movie.findUniqueOrThrow({ where: { slug } })
    assert.ok(movie.posterId)
    assert.equal(await db.movieGenre.count({ where: { movieId: movie.id, genreId: genre.id } }), 1)
    await go('movies/' + movie.id)
    await input('title').waitFor()
    const clean = prompts
    await page.locator('a[href="/admin/genres"]').first().click()
    await page.waitForURL('**/admin/genres')
    assert.equal(prompts, clean)
    await page.goBack()
    await input('title').fill('Giữ khi Forward')
    discard = false
    const forward = page.waitForEvent('dialog')
    await page.evaluate(() => history.forward())
    await forward
    await page.waitForURL('**/admin/movies/' + movie.id)
    await btn('Quay lại').click()
    assert.equal(await input('title').inputValue(), 'Giữ khi Forward')
    const reload = page.waitForEvent('dialog')
    await page.evaluate(() => location.reload())
    assert.equal((await reload).type(), 'beforeunload')
    assert.equal(await input('title').inputValue(), 'Giữ khi Forward')
    discard = true
    assert.equal((await user.request.get('/api/v1/admin/media/' + movie.posterId + '/preview')).status(), 401)
    await go('people')
    await action(slug, 'Sửa')
    await page.locator('dialog a').filter({ hasText: 'Diễn viên An' }).waitFor()
    await btn('Đóng').click()
    const movieId = movie.id
    await go('seasons')
    await btn('Thêm mùa phim').click()
    await input('movieId').selectOption(movieId)
    await input('number').fill('1')
    await input('title').fill('Mùa ' + title)
    await save()
    await action('Mùa ' + title, 'Công khai')
    await line('Mùa ' + title)
      .getByText('Đã xuất bản')
      .waitFor()
    const season = await db.season.findFirstOrThrow({ where: { movieId } })
    await go('episodes')
    await btn('Thêm tập phim').click()
    await input('seasonId').selectOption(season.id)
    await input('number').fill('1')
    await input('title').fill('Tập ' + title)
    await save()
    await line('Tập ' + title)
      .getByText('Nguồn phát')
      .click()
    await page.getByLabel(/Tải VIDEO/).setInputFiles(sample.path)
    await page.getByText('Đang chờ', { exact: true }).first().waitFor()
    const job = await db.transcodeJob.findFirstOrThrow({ where: { episode: { seasonId: season.id } } })
    await app.get(MediaWorker).once(job.id)
    await line('MP4').getByText('Sẵn sàng').waitFor()
    await line('HLS_MASTER').waitFor()
    await btn('Phát thử · 5s').click()
    await page.locator('video').waitFor()
    await page.waitForFunction(() => !!document.querySelector('video')?.videoWidth)
    await go('episodes')
    await action('Tập ' + title, 'Công khai')
    await line('Tập ' + title)
      .getByText('Đã xuất bản')
      .waitFor()
    await go('movies')
    await action(slug, 'Công khai')
    await line(slug).getByText('Đã xuất bản').waitFor()
    await user.goto('/movie/' + slug)
    await user.getByRole('heading', { name: title, exact: true }).first().waitFor()
    await go('banners')
    await btn('Thêm banner').click()
    await input('movieId').selectOption(movieId)
    await input('title').fill(title)
    await input('activeFrom').fill(time(-300))
    await input('enabled').check()
    await save()
    await action(title, 'Sửa')
    await input('description').fill('Lịch chiếu')
    await save()
    await line('Lịch chiếu').waitFor()
    await user.goto('/')
    await user.locator('.hero h1', { hasText: title }).waitFor()
    await user.locator('.hero p', { hasText: 'Lịch chiếu' }).waitFor()
    await db.comment.create({ data: { movieId, userId: member, body: title } })
    await db.movieReport.create({
      data: { movieId, reporterId: member, type: 'METADATA', description: title },
    })
    await db.rating.create({ data: { movieId, userId: member, score: 6 } })
    await go('ratings')
    await action(member, 'Gỡ điểm')
    await line(member).getByText('Đã gỡ').waitFor()
    await go('comments')
    await action(title, 'Ẩn')
    await line(title).getByText('Đã ẩn').waitFor()
    await go('reports')
    await line(title).locator('textarea').fill('Đang xem')
    await action(title, 'Cập nhật báo cáo')
    await line(title).locator('td').getByText('Đang xử lý', { exact: true }).first().waitFor()
    await go('users')
    await action(email(member), 'Khóa')
    await line(email(member)).getByText('Đã khóa').waitFor()
    await page.setViewportSize({ width: 390, height: 850 })
    await fit()
    await go('notifications')
    await btn('Soạn thông báo').click()
    await input('title').fill(title)
    await input('body').fill('Kiểm thử lịch giao')
    await input('userIds').selectOption(admin)
    await btn('Lưu nháp').click()
    await line(title).locator('input').fill(time(4))
    await action(title, 'Lên lịch')
    await line(title).getByText('Đã lên lịch').waitFor()
    app.get(Delivery).start()
    await line(title).getByText('Đã gửi').waitFor()
    await action(title, 'Lịch sử giao')
    await page.getByRole('cell', { name: 'Đã nhận', exact: true }).waitFor()
    await go('movies')
    await action(slug, 'Xóa')
    await action(slug, 'Khôi phục')
    await line(slug).getByText('Bản nháp').waitFor()
    await go('audit-logs')
    await input('actorId').fill(admin)
    await btn('Lọc').click()
    await line(admin).waitFor()
    await fit()
    await go('')
    await page.locator('.metrics strong').first().waitFor()
    assert.ok(Number(await page.locator('.metrics strong').first().innerText()) >= 2)
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    await server?.close()
    await app.close()
    await cleanup()
    for (const file of files) await unlink(file).catch(() => undefined)
    await db.$disconnect()
  }
})
