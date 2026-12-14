import { Global, Module } from '@nestjs/common'
import { PrismaModule } from '../../database/prisma.module.js'
import { CatalogStore } from './store.js'
import { MoviesModule } from './movies/movies.module.js'
import { GenreModule } from './genres/genres.module.js'
import { CountryModule } from './countries/countries.module.js'
import { PersonModule } from './people/people.module.js'
import { SeasonModule } from './seasons/seasons.module.js'
import { EpisodeModule } from './episodes/episodes.module.js'
import { BannerModule } from './banners/banners.module.js'

@Global()
@Module({
  imports: [PrismaModule, MoviesModule, GenreModule, CountryModule, PersonModule, SeasonModule, EpisodeModule, BannerModule],
  providers: [CatalogStore],
  exports: [CatalogStore],
})
export class CatalogModule {}
