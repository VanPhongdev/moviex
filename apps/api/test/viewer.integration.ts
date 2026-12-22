import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { config } from 'dotenv'
import { chromium, type Browser } from 'playwright-core'
import { preview } from 'vite'
import { DevOutbox, readLetter } from '../src/modules/auth/outbox.js'
import { ConfigService } from '@nestjs/config'
import { readdir, readFile, unlink, rmdir } from 'node:fs/promises'
import { MediaWorker } from '../src/modules/media/worker.js'
import { Assets } from '../src/modules/media/assets.js'
import { disk } from '../src/modules/media/storage.js'
import { seed } from '../prisma/catalog.js'
import { pattern, caption } from '../scripts/pattern.js'
import { createClient } from '../src/database/client.js'

process.env.NODE_ENV = 'test'
config({ path: '.env.test', quiet: true })
const origin = 'http://127.0.0.1:5189'
process.env.WEB_ORIGIN = origin
const db = createClient(process.env.TEST_DATABASE_URL, 'test')
const admin = randomUUID(),
  movieId = randomUUID(),
  episodeId = randomUUID()
const title = 'Chân trời ' + movieId.slice(0, 6)
const email = randomUUID() + '@example.invalid',
  password = randomUUID()

async function cleanup() {
  const assets = await db.mediaAsset.findMany({ where: { uploadedById: admin } })
  const member = await db.user.findUnique({ where: { email } })
  const userId = { in: member ? [admin, member.id] : [admin] }
  await db.$transaction(async (tx) => {
    await tx.movieViewEvent.deleteMany({ where: { episodeId } })
    await tx.watchHistory.deleteMany({ where: { episodeId } })
    await tx.userNotification.deleteMany({ where: { userId } })
    await tx.notification.deleteMany({ where: { movieId } })
    await tx.movieReport.deleteMany({ where: { movieId } })
    await tx.bookmark.deleteMany({ where: { movieId } })
    await tx.rating.deleteMany({ where: { movieId } })
    await tx.comment.deleteMany({ where: { movieId } })
    await tx.transcodeJob.deleteMany({ where: { episodeId } })
    await tx.videoSource.deleteMany({ where: { episodeId } })
    await tx.subtitle.deleteMany({ where: { episodeId } })
    await tx.episode.deleteMany({ where: { id: episodeId } })
    await tx.season.deleteMany({ where: { movieId } })
    await tx.movie.deleteMany({ where: { id: movieId } })
    await tx.auditLog.deleteMany({ where: { actorId: admin } })
    await tx.mediaAsset.deleteMany({ where: { uploadedById: admin } })
    await tx.refreshSession.deleteMany({ where: { userId } })
    await tx.emailVerificationToken.deleteMany({ where: { userId } })
    await tx.passwordResetToken.deleteMany({ where: { userId } })
    await tx.notificationPreference.deleteMany({ where: { userId } })
    await tx.user.deleteMany({ where: { id: userId } })
  })
  for (const asset of assets) await disk.remove(asset.storageKey)
}

test('real viewer journey through Vite proxy, Nest, MySQL and FFmpeg', async () => {
  const [row] = await db.$queryRaw<{ name: string }[]>`SELECT DATABASE() AS name`
  assert.equal(row.name, 'moviex_test')
  const { createApp } = await import('../src/app.js')
  const app = await createApp()
  let browser: Browser | undefined, server: Awaited<ReturnType<typeof preview>> | undefined
  const dir = resolve('../../storage', 'mail-test-' + admin)
  class TestMailbox extends DevOutbox {
    protected directory() {
      return dir
    }
  }
  const configService = app.get(ConfigService)
  const box = new TestMailbox(configService)
  app.get(DevOutbox).deliver = box.deliver.bind(box)
  async function takeMail(kind: string) {
    const files = await readdir(dir)
    assert.equal(files.length, 1)
    const path = join(dir, files[0])
    const data = await readFile(path)
    const letter = readLetter(data, configService.getOrThrow('OUTBOX_SECRET'))
    assert.equal(letter.to, email)
    assert.ok(letter.link.startsWith(origin + '/' + kind + '#token='))
    assert.ok(!data.includes(email) && !data.includes(new URL(letter.link).hash.slice(7)))
    await unlink(path)
    return letter.link
  }
  try {
    await seed(db)
    await app.listen(0, '127.0.0.1')
    const target = await app.getUrl()
    server = await preview({
      configFile: resolve('../web/vite.config.ts'),
      root: resolve('../web'),
      preview: {
        host: '127.0.0.1',
        port: 5189,
        strictPort: true,
        proxy: { '/api': target, '/media': target },
      },
    })
    for (const path of ['/api/v1/health', '/api/v1/health/ready']) {
      const response = await fetch(origin + path)
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), { status: 'ok' })
    }
    assert.ok((await fetch(origin + '/api/docs')).ok)
    const { paths } = await (await fetch(origin + '/api/docs-json')).json()
    assert.ok(paths['/api/v1/admin/dashboard'].get && paths['/api/v1/episodes/{id}/playback'].post)
    const actor = { id: admin, role: 'ADMIN' as const, familyId: randomUUID() }
    await db.user.create({
      data: {
        id: admin,
        role: 'ADMIN',
        displayName: 'Fixture',
        email: admin + '@example.invalid',
        passwordHash: await (await import('bcrypt')).default.hash(randomUUID(), 10),
        verifiedAt: new Date(),
      },
    })
    const published = { publishState: 'PUBLISHED' as const, publishedAt: new Date() }
    await db.movie.create({
      data: {
        id: movieId,
        slug: movieId,
        title,
        releaseYear: 2026,
        language: 'vi',
        ageRating: 'P',
        kind: 'MOVIE',
        synopsis: 'Video kiểm thử',
        ...published,
        seasons: {
          create: {
            number: 0,
            title,
            ...published,
            episodes: { create: { id: episodeId, number: 0, title } },
          },
        },
      },
    })
    const assets = app.get(Assets)
    const input = await assets.upload(actor, 'VIDEO', await pattern(36), episodeId)
    assert.ok(input.job)
    await app.get(MediaWorker).once(input.job.id)
    const track = await assets.upload(actor, 'SUBTITLE', await caption())
    await db.episode.update({
      where: { id: episodeId },
      data: {
        ...published,
        subtitles: { create: { language: 'vi', label: 'Tiếng Việt', assetId: track.id, state: 'READY' } },
      },
    })
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
      headless: true,
    })
    const guest = await browser.newPage({ baseURL: origin })
    guest.setDefaultTimeout(12000)
    const calls: string[] = []
    guest.on('request', req => calls.push(new URL(req.url()).pathname))
    const source = await db.videoSource.findFirstOrThrow({
      where: { episodeId, type: 'MP4' }, include: { asset: true },
    })
    const subtitle = await db.subtitle.findFirstOrThrow({ where: { episodeId } })
    const previous = process.env.DEMO_RIGHTS_JSON
    try {
      process.env.DEMO_RIGHTS_JSON = JSON.stringify([{
        episodeId, assetId: source.assetId, checksum: source.asset.checksum, license: 'generated-pattern',
        subtitles: [{ id: subtitle.id, assetId: track.id }], expires: new Date(Date.now() + 120000).toISOString(),
      }])
      const html = await guest.goto('/movie/' + movieId)
      assert.match(html!.headers()['content-security-policy'], /frame-ancestors 'none'/)
      assert.equal(html!.headers()['x-frame-options'], 'DENY')
      await guest.getByText('Xem demo', { exact: true }).click()
      const player = guest.locator('video')
      const start = await player.evaluate(async (video: HTMLVideoElement) => {
        video.muted = true
        video.textTracks[0].mode = 'showing'
        const at = performance.now()
        await video.play()
        return performance.now() - at
      })
      await guest.waitForFunction(() => (document.querySelector('video')?.currentTime ?? 0) > 0.2)
      await guest.waitForFunction(() => !!document.querySelector('video')?.textTracks[0]?.cues?.length)
      assert.equal(await player.evaluate((v: HTMLVideoElement) => v.controls), false)
      await guest.getByLabel('Tốc độ', { exact:true }).selectOption('1.5')
      await guest.getByLabel('Phụ đề', { exact:true }).selectOption('vi')
      await guest.waitForFunction(()=>!!document.querySelector('video')?.textTracks[0]?.activeCues?.length)
      const chunk = () => calls.filter(p => /hls-.*\.js$/.test(p)).length
      assert.equal(chunk(), 0)
      const native = await player.evaluate((v: HTMLVideoElement) => !!v.canPlayType('application/vnd.apple.mpegurl'))
      await player.evaluate((v: HTMLVideoElement) => v.pause())
      const originalSize = guest.viewportSize()!
      await guest.setViewportSize({ width: 320, height: 720 })
      await guest.locator('.screen').focus()
      const picture = await player.boundingBox()
      const controls = await guest.locator('.deck').boundingBox()
      assert.ok(picture && controls && picture.height > 0)
      assert.ok(controls.y >= picture.y + picture.height - 1, 'Controls must not cover video captions')
      assert.ok(controls.y + controls.height <= 720)
      await guest.setViewportSize(originalSize)
      const at = await guest.evaluate(() => performance.now())
      await guest.getByLabel('Chất lượng').selectOption('Auto')
      await guest.waitForFunction(() => {
        const v = document.querySelector('video')
        return !!v && !v.currentSrc.endsWith('.mp4') && v.readyState >= 2
      })
      const hlsStart = await player.evaluate(async (v: HTMLVideoElement) => {
        await v.play()
        return performance.now()
      })
      await guest.waitForFunction(() => (document.querySelector('video')?.currentTime ?? 0) > 1)
      assert.equal(await player.evaluate((v: HTMLVideoElement)=>v.playbackRate),1.5)
      assert.equal(chunk(), native ? 0 : 1)
      assert.ok(calls.some(p => p.endsWith('.ts')))
      assert.ok(!calls.some(p => p.includes('/users/me') || p.endsWith('/view')))
      assert.equal(await db.watchHistory.count({ where: { episodeId } }), 0)
      assert.equal(await db.movieViewEvent.count({ where: { episodeId } }), 0)
      console.log('BENCH guest play ms', Math.round(start), 'switch HLS ms', Math.round(hlsStart - at), 'native', native, 'chunks', chunk())
    } finally {
      await guest.close()
      if (previous === undefined) delete process.env.DEMO_RIGHTS_JSON
      else process.env.DEMO_RIGHTS_JSON = previous
    }
    const page = await browser.newPage({ reducedMotion: 'reduce', baseURL: origin })
    page.setDefaultTimeout(10000)
    const errors: string[] = []
    page.on('pageerror', (e) =>
      errors.push(
        e.name + ' ' + e.message.split('http')[0].slice(0, 80) + ' ' + e.stack?.split('\n')[1]?.split('?')[0],
      ),
    )
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().split('?')[0].slice(0, 75))
    })
    const fit = async () =>
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const field = (name: string) => page.getByLabel(name, { exact: true })
    const text = (s: string) => page.getByText(s, { exact: true }).first()
    for (const route of ['/movies', '/series', '/browse', '/terms', '/privacy', '/resend-verification', '/health']) {
      await page.goto(route)
      await page.locator('main').first().waitFor()
      assert.doesNotMatch(await page.locator('body').innerText(), /404 ·|Không thể hiển thị trang/)
    }
    await page.goto('/page-inconnue')
    await page.getByText(/404 ·/).waitFor()
    await page.goto('/')
    await page.locator('.hero h1').waitFor()
    await page.locator('.track .card').first().waitFor()
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate(() => document.fonts.ready.then(() => true))
      await fit()
      await page.screenshot({ path: join('dist', 'home-' + width + '.png') })
    }
    const rail = page.locator('.track').first()
    await rail.focus()
    await page.keyboard.press('ArrowRight')
    await page.waitForFunction(() => document.querySelector('.track')!.scrollLeft > 0)
    await page.emulateMedia({ reducedMotion:'reduce' })
    await rail.evaluate(el=>el.scrollIntoView({block:'center'}))
    const tile=rail.locator('.card').nth(4).locator('h3 a')
    await tile.focus()
    const position=()=>rail.evaluate(el=>[scrollY,el.scrollLeft])
    const before=await position()
    await tile.press('Enter')
    await page.locator('.detail').waitFor()
    await page.goBack()
    await tile.waitFor()
    await page.waitForFunction(()=>document.activeElement?.matches('.track .card h3 a'))
    const after=await position()
    assert.ok(before.every((n,i)=>Math.abs(n-after[i])<=8))
    await page.locator('header a[href="/search"]').click()
    await field('Tìm phim').fill(title)
    await page.locator('.suggest a').first().waitFor()
    await button('Tìm kiếm').click()
    await field('Loại phim').focus()
    await field('Loại phim').selectOption('MOVIE')
    await page.waitForURL(/kind=MOVIE/)
    assert.ok(await field('Loại phim').evaluate(el => document.activeElement === el))
    const quick = page.getByRole('button', { name: 'Xem nhanh ' + title, exact: true })
    await quick.focus()
    await page.keyboard.press('Enter')
    await page.getByRole('button',{name:'Xem nhanh', exact:true}).click()
    await page.getByRole('dialog').getByText('Xem ngay', { exact: true }).waitFor()
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => document.activeElement?.matches('button.cover'))
    assert.equal(await page.locator('main').count(), 1)
    await page.locator('.cards a[href="/movie/' + movieId + '"]').click()
    await text('Xem ngay').click()
    await text('Đăng ký').click()
    await field('Email').fill(email)
    await field('Họ tên').fill('Khách thử nghiệm')
    await field('Mật khẩu').fill(password)
    await button('Đăng ký').click()
    await page.getByText(/Đã đăng ký/).waitFor()
    await page.goto(await takeMail('verify-email'))
    await button('Xác minh email').click()
    await page.getByText(/đã được xác minh/).waitFor()
    await page.goto('/login?next=/movie/' + movieId)
    await field('Email').fill(email)
    await field('Mật khẩu').fill(password)
    await button('Đăng nhập').click()
    await page.locator('.detail .bookmark').click()
    await page.locator('.detail .bookmark[aria-pressed=true]').waitFor()
    await field('Điểm của bạn').selectOption('8')
    await page.getByText(/Đánh giá · 8.0/).waitFor()
    await field('Bình luận').fill('Rất hay')
    await button('Gửi bình luận').click()
    await button('Sửa').click()
    await field('Bình luận').fill('Đã cập nhật')
    await button('Lưu thay đổi').click()
    await text('Đã cập nhật').waitFor()
    await page.locator('.detail').getByText('Báo cáo').click()
    await field('Mô tả').fill('Báo cáo từ kiểm thử')
    await button('Gửi báo cáo').click()
    await text('Đã gửi báo cáo').waitFor()
    const member = await db.user.findUniqueOrThrow({ where: { email } })
    await db.notification.create({
      data: {
        idempotencyKey: randomUUID(),
        movieId,
        type: 'BROADCAST',
        audience: 'SELECTED',
        title: 'Thông báo thử nghiệm',
        body: 'Đã có tập mới',
        sentAt: new Date(),
        state: 'SENT',
        deliveries: { create: { userId: member.id, state: 'DELIVERED', deliveredAt: new Date() } },
      },
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await fit()
    await text('Xem ngay').click()
    const video = page.locator('video')
    await video.evaluate((v: HTMLVideoElement) => {
      v.muted = true
      return v.play()
    })
    await video.evaluate((v: HTMLVideoElement) => {
      v.textTracks[0].mode = 'showing'
    })
    await page.waitForFunction(() => !!document.querySelector('video')?.textTracks[0]?.cues?.length)
    const autosave = await page.waitForResponse(
      (r) => r.url().endsWith('/history/' + episodeId) && r.request().method() === 'PUT',
      { timeout: 25000 },
    )
    assert.equal(autosave.status(), 200)
    await page.waitForFunction(() => document.querySelector('video')!.currentTime > 17)
    await fit()
    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/history/' + episodeId) && r.request().method() === 'PUT',
    )
    await video.evaluate((v: HTMLVideoElement) => v.pause())
    assert.equal((await saved).status(), 200)
    const second = await browser.newPage({ baseURL: origin })
    await second.goto('/login?next=/watch/' + episodeId)
    await second.getByLabel('Email', { exact: true }).fill(email)
    await second.getByLabel('Mật khẩu', { exact: true }).fill(password)
    await second.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await second.waitForFunction(() => (document.querySelector('video')?.currentTime ?? 0) > 8)
    await second.close()
    await page.reload()
    await page.waitForFunction(() => (document.querySelector('video')?.currentTime ?? 0) >= 2)
    const hls = page.waitForResponse((r) => r.url().endsWith('/master.m3u8'))
    await field('Chất lượng').selectOption('Auto')
    assert.equal((await hls).status(), 200)
    await page.waitForFunction(() => document.querySelector('video')!.readyState >= 2)
    await video.evaluate((v: HTMLVideoElement) => {
      v.muted = true
      return v.play()
    })
    await page.waitForFunction(() => document.querySelector('video')!.currentTime > 19)
    await video.evaluate((v: HTMLVideoElement) => v.pause())
    assert.equal(await page.locator('header, .bottom').count(), 0)
    await page.locator('.player h1 a').click()
    await page.locator('.bottom a[href="/my-list"]').click()
    await text(title).waitFor()
    await page.locator('.bottom a[href="/profile"]').click()
    await text(email).waitFor()
    await fit()
    // Hold the real response until we have inspected the first shelf slot.
    let release!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    const recentPath = '**/api/v1/users/me/continue-watching'
    const firstShelves = Promise.all(['/movies/trending', '/movies/latest'].map(path =>
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1' + path),
    ))
    await page.route(recentPath, async (route) => {
      await pending
      await route.continue()
    })
    try {
      await page.goto('/')
      await page.locator('.home > .railPlaceholder:first-child').waitFor()
      assert.ok((await firstShelves).every(response => response.ok()))
      assert.equal(await page.locator('.home section.rail').count(), 0)
    } finally {
      release()
    }
    await page.locator('.home > .rail:first-child .recent').first().waitFor()
    await page.locator('.home .rail[data-shelf="/movies/trending"]').waitFor()
    await page.unroute(recentPath)
    await page.goto('/history')
    await text(title).waitFor()
    await fit()
    await page.goto('/notifications')
    await text('Đã có tập mới').waitFor()
    await button('Đã đọc').click()
    await button('Đã đọc').waitFor({ state: 'hidden' })
    await button('Xóa').click()
    await text('Chưa có thông báo.').waitFor()
    await page.goto('/profile')
    await button('Đăng xuất').click()
    await button('Đăng nhập').waitFor()
    await field('Email').fill(email)
    await field('Mật khẩu').fill(password)
    await button('Đăng nhập').click()
    await text(email).waitFor()
    await page.goto('/my-list')
    await text(title).waitFor()
    await page.goto('/history')
    await text(title).waitFor()
    await button('Xóa tất cả').click()
    await button('Xác nhận xóa').click()
    await text('Không có nội dung phù hợp.').waitFor()
    await page.goto('/forgot-password')
    await field('Email').fill(email)
    await button('Quên mật khẩu').click()
    await page.getByText(/Nếu tài khoản đủ điều kiện/).waitFor()
    await page.goto(await takeMail('reset-password'))
    const replacement = randomUUID()
    await field('Mật khẩu mới').fill(replacement)
    await field('Nhập lại mật khẩu').fill(replacement)
    await button('Đặt lại mật khẩu').click()
    await page.getByText(/Đã đổi mật khẩu/).waitFor()
    await page.goto('/login?next=/profile')
    await field('Email').fill(email)
    await field('Mật khẩu').fill(replacement)
    await button('Đăng nhập').click()
    await text(email).waitFor()
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    await server?.close()
    await app.close()
    await cleanup()
    for (const file of await readdir(dir).catch(() => [])) await unlink(join(dir, file))
    await rmdir(dir).catch(() => undefined)
    await db.$disconnect()
  }
})
