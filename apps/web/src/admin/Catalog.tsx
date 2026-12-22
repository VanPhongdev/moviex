import { episodeName } from '../services/presentation'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Modal, Pager } from '../ui'
import { useData } from '../services/session'
import {
  Button,
  Choices,
  Options,
  display,
  Result,
  Table,
  date,
  instant,
  local,
  usePage,
  useDirty,
  useWrite,
} from './common'
import { AssetField, ImagePreview } from './Media'

type Credit = { personId: string; role: string; characterName: string; movie?: Item }
type Item = {
  id: string
  title: string
  name: string
  slug: string
  kind: string
  publishState: string
  number: number
  deletedAt: string
  updatedAt: string
  movieId: string
  previousId?: string
  seasonId: string
  enabled: boolean
  activeFrom: string
  activeTo: string
  assetId: string
  description: string
  position: number
  imageId: string
  bio: string
  birthDate: string
  nationalityId: string
  originalTitle: string
  releaseDate: string
  releaseYear: number
  language: string
  quality: string
  ageRating: string
  releaseStatus: string
  featured: boolean
  synopsis: string
  durationSeconds: number
  airDate: string
  thumbnailId: string
  posterId: string
  backdropId: string
  trailerId: string
  genres: { genreId: string }[]
  countries: { countryId: string }[]
  credits: Credit[]
  seasons: Item[]
  episodes: Item[]
}
const active = (r: Item) => !r.deletedAt
const name = (r: Item) => r.name || r.title
const title = (r: Item) => name(r) + ' · ' + (r.slug || r.id)
const status = (r: Item) =>
  r.deletedAt ? 'Đã xóa' : display(r.publishState) || (r.enabled === false ? 'Tắt' : 'Hoạt động')
function Related({
  resource,
  name: field,
  selected = [],
  multiple = false,
  series = false,
  required = false,
}: {
  resource: string
  name: string
  selected?: string[]
  multiple?: boolean
  series?: boolean
  required?: boolean
}) {
  return (
    <Choices<Item>
      resource={resource}
      name={field}
      required={required}
      multiple={multiple}
      label={title}
      selected={selected}
      filter={(r) =>
        active(r) &&
        (series ? r.kind === 'TV_SERIES' : resource !== 'movies' || r.publishState === 'PUBLISHED')
      }
    />
  )
}
function MovieFields({ r }: { r: Partial<Item> }) {
  const [credits, set] = useState(() => r.credits?.map((c) => ({ ...c, key: crypto.randomUUID() })) ?? [])
  return (
    <>
      {!r.id && (
        <label>
          Loại phim
          <select name="kind">
            <Options values={['MOVIE', 'TV_SERIES']} />
          </select>
        </label>
      )}
      <label>
        Tên gốc
        <input name="originalTitle" defaultValue={r.originalTitle ?? ''} maxLength={191} />
      </label>
      <label>
        Năm phát hành
        <input
          name="releaseYear"
          type="number"
          required
          min={1888}
          max={new Date().getFullYear() + 10}
          defaultValue={r.releaseYear}
        />
      </label>
      <label>
        Ngày phát hành
        <input name="releaseDate" type="date" defaultValue={r.releaseDate?.slice(0, 10)} />
      </label>
      <label>
        Ngôn ngữ
        <input name="language" required maxLength={32} defaultValue={r.language ?? 'vi'} />
      </label>
      <label>
        Phân loại tuổi
        <select name="ageRating" defaultValue={r.ageRating}>
          <Options values={['P', 'K', 'T13', 'T16', 'T18']} />
          <option value="NR">Chưa phân loại</option>
        </select>
      </label>
      <label>
        Chất lượng
        <select name="quality" defaultValue={r.quality ?? ''}>
          <Options values={['', 'SD', 'HD', 'FHD', 'UHD', '4K', '480p', '720p', '1080p', '2160p']} />
        </select>
      </label>
      <label>
        Tiến độ
        <select name="releaseStatus" defaultValue={r.releaseStatus}>
          <Options values={['UPCOMING', 'ONGOING', 'COMPLETED']} />
        </select>
      </label>
      <label className="row">
        <input name="featured" type="checkbox" defaultChecked={r.featured} />
        Nổi bật
      </label>
      <h2 className="col-span-full">Phân loại và ê-kíp</h2>
      <label>
        Thể loại · Ctrl để chọn nhiều
        <Related multiple resource="genres" name="genreIds" selected={r.genres?.map((g) => g.genreId)} />
      </label>
      <label>
        Quốc gia · Ctrl để chọn nhiều
        <Related
          multiple
          resource="countries"
          name="countryIds"
          selected={r.countries?.map((c) => c.countryId)}
        />
      </label>
      <div className="stack col-span-full">
        <h2>Diễn viên và đoàn phim</h2>
        {credits.map((c) => (
          <div className="row filters" key={c.key}>
            <label>
              Nghệ sĩ
              <Related resource="people" name="personId" required selected={[c.personId]} />
            </label>
            <label>
              Vai trò
              <select name="role" defaultValue={c.role}>
                <Options values={['ACTOR', 'DIRECTOR', 'WRITER', 'PRODUCER', 'CREW']} />
              </select>
            </label>
            <label>
              Nhân vật
              <input name="characterName" defaultValue={c.characterName} maxLength={100} />
            </label>
            <Button
              type="button"
              onClick={() => {
                set(credits.filter((v) => v.key !== c.key))
              }}
            >
              Gỡ
            </Button>
          </div>
        ))}
        <Button
          type="button"
          disabled={credits.length >= 150}
          onClick={() => {
            set([...credits, { key: crypto.randomUUID(), personId: '', characterName: '', role: 'ACTOR' }])
          }}
        >
          Thêm phân công
        </Button>
      </div>
      <h2 className="col-span-full">Hình ảnh và trailer</h2>
      <AssetField kind="POSTER" name="posterId" value={r.posterId} />
      <AssetField kind="BACKDROP" name="backdropId" value={r.backdropId} />
      <AssetField kind="TRAILER" name="trailerId" value={r.trailerId} />
    </>
  )
}
function Filmography({ id }: { id: string }) {
  const q = useData<Item>('/admin/people/' + id, true)
  return (
    <Result query={q}>
      {(p) => (
        <div className="stack">
          <h2>Phim tham gia</h2>
          {p.credits.map((c, i) => (
            <Link key={i} to={'/admin/movies/' + c.movie?.id}>
              {c.movie?.title} · {display(c.role)} {c.characterName}
            </Link>
          ))}
        </div>
      )}
    </Result>
  )
}
function Editor({ resource, r, back }: { resource: string; r: Partial<Item>; back: () => void }) {
  const movie = resource === 'movies',
    banner = resource === 'banners',
    person = resource === 'people',
    episode = resource === 'episodes',
    season = resource === 'seasons'
  const technical = episode && r.kind === 'MOVIE'
  const dirty = useDirty(),
    w = useWrite()
  const [error, warn] = useState('')
  const path = '/admin/' + resource
  function submit(form: HTMLFormElement) {
    if (form.querySelector('progress')) return warn('Đợi tệp tải xong trước khi lưu.')
    const f = new FormData(form)
    const data: Record<string, unknown> = {}
    for (const [k, v] of f) {
      if (['personId', 'role', 'characterName', 'genreIds', 'countryIds'].includes(k)) continue
      data[k] = !v
        ? null
        : ['releaseYear', 'durationSeconds', 'position', 'number'].includes(k)
          ? Number(v)
          : ['activeFrom', 'activeTo'].includes(k)
            ? instant(String(v))
            : v
    }
    if (data.durationSeconds === r.durationSeconds) delete data.durationSeconds
    if (movie) {
      if (data.releaseDate && Number(String(data.releaseDate).slice(0, 4)) !== data.releaseYear)
        return warn('Ngày phát hành phải cùng năm phát hành.')
      if (
        !form.querySelector('select[name=genreIds]') ||
        !form.querySelector('select[name=countryIds]') ||
        form.querySelectorAll('[name=role]').length !== f.getAll('personId').length
      )
        return warn('Vui lòng tải đủ danh mục liên quan.')
      data.featured = f.has('featured')
      data.genreIds = f.getAll('genreIds')
      data.countryIds = f.getAll('countryIds')
      data.credits = f.getAll('personId').map((personId, i) => ({
        personId,
        role: f.getAll('role')[i],
        characterName: f.getAll('characterName')[i],
      }))
    }
    if (banner) {
      data.enabled = f.has('enabled')
      if (data.activeTo && String(data.activeTo) <= String(data.activeFrom))
        return warn('Ngày kết thúc phải sau ngày bắt đầu.')
    }
    warn('')
    w.run('Lưu thay đổi', path + (r.id ? '/' + r.id : ''), r.id ? 'PATCH' : 'POST', data, () => {
      dirty.saved()
      back()
    })
  }
  const form = (
    <form
      className="stack"
      ref={dirty.ref}
      onChange={dirty.refresh}
      onClick={() => queueMicrotask(dirty.refresh)}
      onInvalid={e => {
        warn('Kiểm tra các trường được đánh dấu trước khi lưu.')
        const input = e.target as HTMLInputElement
        input.setAttribute('aria-invalid', 'true')
        input.addEventListener('input', () => input.removeAttribute('aria-invalid'), { once: true })
      }}
      onSubmit={(e) => {
        e.preventDefault()
        submit(e.currentTarget)
      }}
    >
      <div className="editorStatus">
        {movie && <h2>Thông tin phim</h2>}
        <span role="status">{dirty.pending && 'Chưa lưu'}</span>
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="duo">
        {!technical &&
          (movie || episode || season || banner ? (
            <label>
              Tiêu đề
              <input required name="title" maxLength={191} defaultValue={r.title} />
            </label>
          ) : (
            <label>
              Tên
              <input name="name" required maxLength={191} defaultValue={r.name} />
            </label>
          ))}
        {((movie && !r.id) || resource === 'genres' || resource === 'countries') && (
          <label>
            Slug
            <input
              required
              name="slug"
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              maxLength={150}
              defaultValue={r.slug}
            />
          </label>
        )}
        {(((season || episode) && !r.id) || banner) && (
          <label>
            {episode ? 'Mùa phim' : 'Phim'}
            <Related
              required
              series={!banner}
              resource={episode ? 'seasons' : 'movies'}
              name={episode ? 'seasonId' : 'movieId'}
              selected={[r.movieId || '']}
            />
          </label>
        )}
        {(season || episode) && !technical && (
          <label>
            Số thứ tự
            <input required type="number" name="number" min={1} max={100000} defaultValue={r.number} />
          </label>
        )}
        {(movie || episode) && (
          <>
            <label>
              Tóm tắt
              <textarea name="synopsis" required={movie} maxLength={10000} defaultValue={r.synopsis ?? ''} />
            </label>
            {!technical && (
              <label>
                Thời lượng (giây)
                <input
                  name="durationSeconds"
                  type="number"
                  min={1}
                  max={86400}
                  defaultValue={r.durationSeconds ?? ''}
                />
              </label>
            )}
          </>
        )}
        {movie && <MovieFields r={r} />}
        {episode && (
          <>
            <label>
              Ngày phát sóng
              <input name="airDate" type="date" defaultValue={r.airDate?.slice(0, 10)} />
            </label>
            <AssetField kind="THUMBNAIL" name="thumbnailId" value={r.thumbnailId} />
          </>
        )}
        {person && (
          <>
            <label>
              Ngày sinh
              <input name="birthDate" type="date" defaultValue={r.birthDate?.slice(0, 10)} />
            </label>
            <label>
              Quốc tịch
              <Related name="nationalityId" resource="countries" selected={[r.nationalityId || '']} />
            </label>
            <label>
              Tiểu sử
              <textarea name="bio" maxLength={8000} defaultValue={r.bio ?? ''} />
            </label>
            <AssetField name="imageId" kind="PORTRAIT" value={r.imageId} />
            {r.id && <Filmography id={r.id} />}
          </>
        )}
        {banner && (
          <>
            <label>
              Mô tả
              <textarea name="description" maxLength={2000} defaultValue={r.description ?? ''} />
            </label>
            <label>
              Vị trí
              <input
                required
                type="number"
                name="position"
                min={0}
                max={100000}
                defaultValue={r.position ?? 0}
              />
            </label>
            <label className="row">
              <input type="checkbox" name="enabled" defaultChecked={r.enabled} />
              Bật banner
            </label>
            <label>
              Bắt đầu (GMT+7)
              <input
                required
                name="activeFrom"
                type="datetime-local"
                step="1"
                defaultValue={local(r.activeFrom)}
              />
            </label>
            <label>
              Kết thúc (GMT+7)
              <input name="activeTo" type="datetime-local" step="1" defaultValue={local(r.activeTo)} />
            </label>
            <AssetField name="assetId" kind="BANNER" value={r.assetId} />
          </>
        )}
      </div>
      {!error && w.feedback}
      <div className="row">
        <Button className="primary" disabled={w.busy}>
          Lưu
        </Button>
        <Button type="button" onClick={() => dirty.close(back)}>
          Quay lại
        </Button>
      </div>
    </form>
  )
  return movie ? (
    form
  ) : (
    <Modal title={r.id ? 'Chỉnh sửa' : 'Tạo mới'} close={() => dirty.close(back)}>
      {form}
    </Modal>
  )
}
export function MovieEditor() {
  const { id } = useParams()
  const query = useData<Item>('/admin/movies/' + id + '/preview', true, id !== 'new')
  const navigate = useNavigate()
  const back = () => navigate('/admin/movies')
  return id === 'new' ? (
    <Editor resource="movies" r={{}} back={back} />
  ) : (
    <Result query={query}>
      {(r) => (
        <>
          <div className="box stack">
            <h2>
              {r.title} · {status(r)}
            </h2>
            <div className="row">
              {[r.posterId, r.backdropId].map((v) => v && <ImagePreview key={v} id={v} />)}
            </div>
            <p>
              {[r.originalTitle, r.releaseYear, r.ageRating, r.language === 'vi' ? 'Tiếng Việt' : r.language].filter(Boolean).join(' · ')}
            </p>
            <p>{r.synopsis}</p>
            {r.seasons.map((s) => (
              <div key={s.id}>
                <strong>
                  {s.title} · {status(s)}
                </strong>
                {s.episodes.map((e) => (
                  <Link className="block" key={e.id} to={'/admin/media?episode=' + e.id}>
                    {episodeName({ number: e.number ?? 0, title: e.title })} · {status(e)} → Nguồn phát
                  </Link>
                ))}
              </div>
            ))}
          </div>
          {!r.deletedAt && <Editor resource="movies" r={r} back={back} />}
        </>
      )}
    </Result>
  )
}
export function Catalog({ resource, label }: { resource: string; label: string }) {
  const [edit, set] = useState<Partial<Item>>()
  const [q, find] = useState(''),
    [filter, choose] = useState(''),
    [page, go] = useState(1)
  const w = useWrite(),
    navigate = useNavigate()
  const path = '/admin/' + resource
  const movie = resource === 'movies',
    episode = resource === 'episodes',
    season = resource === 'seasons'
  const query = usePage<Item>(resource + (filter ? '?filter=' + filter : ''), q, page, 12)
  function open(r: Partial<Item>) {
    if (movie) navigate(path + '/' + (r.id || 'new'))
    else set(r)
  }
  return (
    <>
      <div className="row filters">
        <label>
          Tìm kiếm
          <input
            type="search"
            placeholder="Tên, slug hoặc mã"
            value={q}
            onChange={(e) => {
              find(e.target.value)
              go(1)
            }}
          />
        </label>
        <label>
          Bộ lọc
          <select
            value={filter}
            onChange={(e) => {
              choose(e.target.value)
              go(1)
            }}
          >
            <option value="">Tất cả</option>
            <option value="deleted">Đã xóa</option>
            {movie || episode || season ? <Options values={['PUBLISHED','DRAFT','MOVIE','TV_SERIES']} /> :
              <option value="active">Hoạt động</option>}
            {resource === 'banners' && <option value="disabled">Tắt</option>}
          </select>
        </label>
        <Button className="primary ml-auto" onClick={() => open({})}>
          Thêm {label.toLowerCase()}
        </Button>
      </div>
      {edit && <Editor resource={resource} r={edit} back={() => set(undefined)} />}
      {w.feedback}
      <Result query={query}>
        {(data) => {
          return (
            <>
              <Table
                heads={['Nội dung', 'Thông tin', 'Trạng thái', 'Cập nhật', 'Thao tác']}
                rows={data.items.map((r) => {
                  const url = path + '/' + r.id,
                    published = r.publishState === 'PUBLISHED'
                  const prev = episode && r.number > 0 ? r.previousId : null
                  return [
                    <>
                      <strong>{name(r)}</strong>
                      <small>{r.id}</small>
                    </>,
                    resource === 'banners' ? (
                      <>
                        {r.assetId && <ImagePreview id={r.assetId} />}#{r.position} · {date(r.activeFrom)} –{' '}
                        {date(r.activeTo)}
                        <p>{r.description}</p>
                      </>
                    ) : (
                      <>
                        {r.slug || display(r.kind) || r.birthDate?.slice(0, 10)}
                        <small>
                          {r.movieId || r.seasonId || display(r.kind)} {r.number}
                        </small>
                      </>
                    ),
                    status(r),
                    date(r.updatedAt),
                    r.deletedAt ? (
                      <Button
                        disabled={w.busy}
                        onClick={() => w.run('Khôi phục ' + name(r), url + '/restore')}
                      >
                        Khôi phục
                      </Button>
                    ) : season && r.kind === 'MOVIE' ? (
                      'Mùa kỹ thuật'
                    ) : (
                      <div className="row">
                        <Button onClick={() => open(r)}>{movie ? 'Xem / sửa' : 'Sửa'}</Button>
                        {episode && (
                          <Link className="btn" to={'/admin/media?episode=' + r.id}>
                            Nguồn phát
                          </Link>
                        )}
                        {prev && (
                          <Button
                            disabled={w.busy}
                            onClick={() =>
                              w.run(
                                'Đổi chỗ với tập trước',
                                '/admin/seasons/' + r.seasonId + '/episodes/order',
                                'PUT',
                                { episodeIds: [r.id, prev] },
                              )
                            }
                          >
                            Lên trước
                          </Button>
                        )}
                        {r.publishState && (
                          <Button
                            disabled={w.busy}
                            onClick={() =>
                              w.run(
                                (published ? 'Gỡ công khai ' : 'Công khai ') + name(r),
                                url + (published ? '/unpublish' : '/publish'),
                              )
                            }
                          >
                            {published ? 'Gỡ công khai' : 'Công khai'}
                          </Button>
                        )}
                        {!(episode && r.kind === 'MOVIE') && (
                          <Button disabled={w.busy} onClick={() => w.run('Xóa ' + name(r), url, 'DELETE')}>
                            Xóa
                          </Button>
                        )}
                      </div>
                    ),
                  ]
                })}
              />
              <small>{data.total} kết quả</small>
              <Pager page={page} go={go} totalPages={data.totalPages} />
            </>
          )
        }}
      </Result>
    </>
  )
}
