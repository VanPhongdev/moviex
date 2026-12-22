export const films = [
  {
    slug: 'big-buck-bunny', title: 'Big Buck Bunny', year: 2008, number: 0,
    path: '3/37/Big_Buck_Bunny_with_VTT_acid_test.webm', sha1: 'ae1aac12ea382b4c8c9e47c407a2a3246fa218d8',
    size: 56976536, license: 'by/3.0', credit: 'Blender Foundation · www.bigbuckbunny.org',
  },
  {
    slug: 'sintel', title: 'Sintel', year: 2010, number: 0,
    path: '7/79/Sintel_movie_-_Blender_Fondation.ogv', sha1: 'bd0dd75423e2d559fe112d85f123486308a265a8',
    size: 237796024, license: 'by/3.0', credit: 'Blender Foundation · www.sintel.org',
  },
  {
    slug: 'tears-of-steel', title: 'Tears of Steel', year: 2012, number: 0,
    path: 'c/cb/Tears_of_Steel_1080p.webm', sha1: 'cf4e06a2d7e60e41cff98fa8163a0a0a5b03d3d9',
    size: 571346576, license: 'by/3.0', credit: 'Blender Foundation · mango.blender.org',
  },
  {
    slug: 'coffee-run', title: 'Coffee Run', year: 2020, number: 0,
    path: '3/3f/Coffee_Run_-_Blender_Open_Movie-full_movie.webm', sha1: '80327755a3c4fe9f61aa636fb36afb14a4b9df25',
    size: 29260881, license: 'by/4.0', credit: 'Blender Foundation · Blender Animation Studio',
  },
  {
    slug: 'llama-drama', title: 'Llama Drama', year: 2013, number: 1,
    path: '3/3d/Caminandes_-_Short_Movie.ogv', sha1: 'bff254ebb6a9b77ba3af9857ac28bdfc15de8b9a',
    size: 58688586, license: 'by/3.0', credit: 'Pablo Vazquez, Beorn Leonard, Francesco Siddi · caminandes.com',
  },
  {
    slug: 'gran-dillama', title: 'Gran Dillama', year: 2013, number: 2,
    path: '8/8b/Caminandes%2C_Gran_Dillama_-_Blender_Foundation.webm', sha1: '1fd6b0526bc2bf5ed6291fa58d9e48b08806cf99',
    size: 68626328, license: 'by-sa/3.0', credit: 'Caminandes team · caminandes.com',
  },
  {
    slug: 'llamigos', title: 'Llamigos', year: 2016, number: 3,
    path: 'a/ab/Caminandes_3_-_Llamigos_-_Blender_Animated_Short.webm', sha1: '9e2f3d5340e661947844ecd78874d42513d2fa49',
    size: 59968030, license: 'by/3.0', credit: 'Blender Foundation · Pablo Vazquez · Caminandes 3: Llamigos',
  },
]

export type Film = (typeof films)[number]
export const sourcePage = (film: Film) => 'https://commons.wikimedia.org/wiki/File:' + film.path.split('/').at(-1)
export const licenseUrl = (film: Film) => 'https://creativecommons.org/licenses/' + film.license + '/'
