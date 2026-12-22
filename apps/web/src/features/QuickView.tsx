import { Link } from 'react-router-dom'
import { detail, type Detail } from '../services/models'
import { useData } from '../services/session'
import { Bookmark, Poster, Result } from '../ui'
import { Facts, WatchButton } from './catalog'

export default function QuickView({ slug }: { slug: string }) {
  const query = useData<Detail>('/movies/' + encodeURIComponent(slug))
  return (
    <div className="quick">
      <Result query={query}>
        {film => <>
          <Poster film={film} wide priority />
          <div className="stack">
            <strong>{film.title}</strong>
            <Facts film={film} />
            <p>{film.synopsis}</p>
            <div className="row">
              <WatchButton film={film} />
              <Link className={'btn' + (film.playable ? '' : ' primary')} to={detail(film.slug)}>Chi tiết</Link>
              <Bookmark id={film.id} />
            </div>
          </div>
        </>}
      </Result>
    </div>
  )
}