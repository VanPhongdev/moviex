import bcrypt from 'bcrypt'
import { z } from 'zod'
import type { PrismaClient } from '../src/generated/prisma/client.js'

const genres = ['Phiêu lưu', 'Tâm lý', 'Viễn tưởng', 'Hài', 'Bí ẩn']
const extraGenres = ['Hành động', 'Tình cảm', 'Kinh dị', 'Hoạt hình']
const extraByMovie = [0, 1, 0, 3, 2, 1, 3, 0, 2, 3]
const countries = ['Việt Nam', 'Nhật Bản', 'Hàn Quốc']
const people = ['An Vũ', 'Hạ Đan', 'Lam Nguyên', 'Mi Kha', 'Trúc Vy', 'Duy Vân']
const titles = [
  'Ga cuối trên mây', 'Mùa gió ngược', 'Bức thư từ Sao Mai', 'Tiệm sửa ký ức',
  'Hồ nước thứ bảy', 'Đồi cỏ tím', 'Hẹn nhau ở tầng trăng', 'Thành phố lặng im',
  'Bản đồ những cơn mưa', 'Phía sau rừng đèn', 'Chuyến tàu tháng mười ba', 'Nắng qua khung cửa',
]

const stories = [
  'Khi nhật thực phủ bóng thành phố, một người lữ hành lên chuyến tàu cuối cùng đến nhà ga trên mây để tìm lại người em đã biến mất.',
  'Trở về làng biển giữa mùa gió ngược, An lần theo những đoạn băng cũ để tìm ra sự thật về chuyến ra khơi của cha.',
  'Một lá thư đến từ trạm không gian đã mất liên lạc đưa cả phi hành đoàn vào cuộc tìm kiếm giữa các vì sao.',
  'Trong con hẻm nhỏ, người thợ đồng hồ có thể sửa lại một ký ức với cái giá là một ký ức khác.',
  'Mỗi sáng, một chiếc thuyền không người lại cập bến hồ. Một nhà khảo sát quyết định lần theo dấu nước.',
  'Hai chị em trở về đồi hoa của bà và cùng nhau thực hiện một lời hứa từ thời thơ ấu.',
  'Hai người xa lạ chỉ có thể gặp nhau trên mái nhà vào những đêm trăng tròn.',
  'Một thám tử lần theo tiếng gọi duy nhất giữa thành phố bỗng mất đi mọi âm thanh.',
  'Chiếc ô cũ hé lộ những con đường chỉ hiện ra trong mưa, dẫn Mai về miền ký ức đã quên.',
  'Một cậu bé đi qua khu rừng đèn để tìm ngọn lửa soi đường cho gia đình mình.',
]
const placeholder = 'Phim hư cấu dùng cho dữ liệu mẫu MovieX. Chưa có video.'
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

    for (const [i, name] of [...genres, ...extraGenres].entries()) {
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
      const synopsis = stories[i] ?? placeholder
      if (stories[i]) await tx.movie.updateMany({ where: { id, slug: id, title, synopsis: placeholder }, data: { synopsis } })
      const film = await tx.movie.upsert({
        where: { id }, update: {},
        create: {
          id, slug: id, title, kind, language: 'vi', ageRating: 'P', releaseYear: 2025,
          synopsis,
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
      if (stories[i] && film.slug === id && film.title === title && film.synopsis === synopsis) {
        const genreId = 'demo-genre-' + (genres.length + extraByMovie[i])
        await tx.movieGenre.upsert({ where: { movieId_genreId: { movieId: id, genreId } },
          create: { movieId: id, genreId }, update: {} })
      }
    }
    for (const key of ['SITE_NAME', 'COMMENTS_ENABLED', 'MAINTENANCE'] as const) {
      const value = key === 'SITE_NAME' ? 'MovieX' : key === 'COMMENTS_ENABLED'
      await tx.systemSetting.upsert({ where: { key }, create: { key, value }, update: {} })
    }
  }, { timeout: 30000 })
}
