import bcrypt from 'bcrypt'
import { z } from 'zod'
import type { PrismaClient } from '../src/generated/prisma/client.js'

const genres = ['Phiêu lưu', 'Tâm lý', 'Viễn tưởng', 'Hài', 'Bí ẩn']
const countries = ['Việt Nam', 'Nhật Bản', 'Hàn Quốc']
const people = ['An Vũ', 'Hạ Đan', 'Lam Nguyên', 'Mi Kha', 'Trúc Vy', 'Duy Vân']
const titles = [
  'Ga cuối trên mây', 'Mùa gió ngược', 'Bức thư từ Sao Mai', 'Tiệm sửa ký ức',
  'Hồ nước thứ bảy', 'Đồi cỏ tím', 'Hẹn nhau ở tầng trăng', 'Thành phố lặng im',
  'Bản đồ những cơn mưa', 'Phía sau rừng đèn', 'Chuyến tàu tháng mười ba', 'Nắng qua khung cửa',
]

const adminSchema = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(12).refine(value => Buffer.byteLength(value) <= 72),
})

export async function seed(db: PrismaClient, email?: string, password?: string) {
  const admin = email || password ? adminSchema.safeParse({ email, password }) : null
  if (admin && !admin.success) throw new Error('Cấu hình Admin không hợp lệ')
  const passwordHash = admin ? await bcrypt.hash(admin.data.password, 12) : undefined

  await db.$transaction(async tx => {
    if (admin && passwordHash) {
      const email = admin.data.email
      const current = await tx.user.findUnique({ where: { email }, select: { role: true } })
      if (current && current.role !== 'ADMIN') throw new Error('Email đã được sử dụng')
      if (!current) {
        await tx.user.create({ data: {
          email, passwordHash, displayName: 'Quản trị MovieX', role: 'ADMIN', verifiedAt: new Date(),
        } })
      }
    }

    for (const [i, name] of genres.entries()) {
      const id = 'demo-genre-' + i
      await tx.genre.upsert({ where: { id }, create: { id, name, slug: id }, update: {} })
    }
    for (const [i, name] of countries.entries()) {
      const id = 'demo-country-' + i
      await tx.country.upsert({ where: { id }, create: { id, name, slug: id }, update: {} })
    }
    for (const [i, name] of people.entries()) {
      const id = 'demo-person-' + i
      await tx.person.upsert({ where: { id }, create: {
        id, name, nationalityId: 'demo-country-' + i % countries.length,
      }, update: {} })
    }

    for (const [i, title] of titles.entries()) {
      const id = 'demo-movie-' + i
      const series = i % 3 === 1
      const kind = series ? 'TV_SERIES' : 'MOVIE'
      const published = i < 10
      const seasonId = id + '-season'
      const date = new Date('2025-01-01T00:00:00Z')
      await tx.movie.upsert({
        where: { id }, update: {},
        create: {
          id, slug: id, title, kind, language: 'vi', ageRating: 'P', releaseYear: 2025,
          synopsis: 'Phim hư cấu dùng cho dữ liệu mẫu MovieX. Chưa có video.',
          releaseStatus: 'COMPLETED', publishState: published ? 'PUBLISHED' : 'DRAFT',
          publishedAt: published ? date : null, featured: i < 3,
          genres: { create: [0, 1].map(offset => ({
            genreId: 'demo-genre-' + (i + offset) % genres.length,
          })) },
          countries: { create: { countryId: 'demo-country-' + i % countries.length } },
          credits: { create: [
            { personId: 'demo-person-' + i % people.length, role: 'DIRECTOR' },
            { personId: 'demo-person-' + (i + 1) % people.length, role: 'ACTOR', position: 1 },
          ] },
          seasons: { create: {
            id: seasonId, number: series ? 1 : 0, title: series ? 'Mùa 1' : 'Phim lẻ',
            episodes: { create: (series ? [1, 2, 3] : [0]).map(number => ({
              id: id + '-episode-' + number, number, title: series ? 'Tập ' + number : title,
            })) },
          } },
          banners: i < 3 ? { create: {
            id: 'demo-banner-' + i, title, description: 'Ảnh minh họa MovieX',
            position: i + 1, enabled: true, activeFrom: date,
          } } : undefined,
        },
      })
    }
    for (const key of ['SITE_NAME', 'COMMENTS_ENABLED', 'MAINTENANCE'] as const) {
      const value = key === 'SITE_NAME' ? 'MovieX' : key === 'COMMENTS_ENABLED'
      await tx.systemSetting.upsert({ where: { key }, create: { key, value }, update: {} })
    }
  }, { timeout: 30000 })
}
