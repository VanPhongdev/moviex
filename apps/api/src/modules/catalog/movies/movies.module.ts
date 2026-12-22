import { Body, Controller, Delete, Get, Module, Param, Patch, Post, Put, Query } from '@nestjs/common'
import { ApiOkResponse } from '@nestjs/swagger'
import { Current, type Principal } from '../../auth/policy.js'
import { AdminPage, Browse, CreditsInput, EditMovie, MovieInput, Page, Search } from '../catalog.dto.js'
import { Admin, Catalog, Paginated, Updated } from '../http.js'
import { MovieAdmin } from './admin.service.js'
import { PublicMovies } from './public.service.js'

@Catalog('movies')
@Controller('movies')
class MoviesController {
  constructor(private readonly movies: PublicMovies) {}

  @Get() @Paginated('Phim đã công khai')
  list(@Query() query: Browse) { return this.movies.list(query, 'all') }

  @Get('trending') @Paginated('Lượt xem trong 7 ngày')
  trending(@Query() query: Browse) { return this.movies.list(query, 'trending') }

  @Get('latest') @Paginated('Mới công bố')
  latest(@Query() query: Browse) { return this.movies.list(query, 'latest') }

  @Get('featured') @Paginated('Phim nổi bật')
  featured(@Query() query: Browse) { return this.movies.list(query, 'featured') }

  @Get('search') @Paginated('Tìm theo tên phim, diễn viên hoặc đạo diễn')
  search(@Query() query: Browse) { return this.movies.list(query, 'all') }

  @Get('suggestions') @Paginated('Gợi ý theo q')
  suggestions(@Query() query: Search) { return this.movies.list(query, 'suggestions') }

  @Get(':slug/related') @Paginated('Có chung ít nhất một thể loại')
  related(@Param('slug') slug: string, @Query() query: Page) { return this.movies.list(query, 'related', slug) }

  @Get(':slug') @ApiOkResponse({ description: 'Metadata, điểm, credit, mùa và tập công khai' })
  detail(@Param('slug') slug: string) { return this.movies.detail(slug) }
}

@Admin('movies')
@Controller('admin/movies')
class AdminMoviesController {
  constructor(private readonly movies: MovieAdmin) {}

  @Get() @Paginated('Tất cả trạng thái, kể cả thùng rác')
  list(@Query() query: AdminPage) { return this.movies.list(query) }

  @Get(':id')
  get(@Param('id') id: string) { return this.movies.get(id) }

  @Get(':id/preview')
  preview(@Param('id') id: string) { return this.movies.get(id) }

  @Post()
  create(@Current() actor: Principal, @Body() body: MovieInput) { return this.movies.create(actor, body) }

  @Patch(':id')
  edit(@Current() actor: Principal, @Param('id') id: string, @Body() body: EditMovie) {
    return this.movies.edit(actor, id, body)
  }

  @Put(':id/credits')
  credits(@Current() actor: Principal, @Param('id') id: string, @Body() body: CreditsInput) {
    return this.movies.edit(actor, id, body)
  }

  @Delete(':id')
  remove(@Current() actor: Principal, @Param('id') id: string) { return this.movies.state(actor, id, 'delete') }

  @Post(':id/restore') @Updated()
  restore(@Current() actor: Principal, @Param('id') id: string) { return this.movies.state(actor, id, 'restore') }

  @Post(':id/publish') @Updated()
  publish(@Current() actor: Principal, @Param('id') id: string) { return this.movies.state(actor, id, 'publish') }

  @Post(':id/unpublish') @Updated()
  unpublish(@Current() actor: Principal, @Param('id') id: string) { return this.movies.state(actor, id, 'unpublish') }
}

@Module({ controllers: [MoviesController, AdminMoviesController], providers: [PublicMovies, MovieAdmin], exports: [PublicMovies] })
export class MoviesModule {}
