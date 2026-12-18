/**
 * Nigeria's real chart.
 *
 * Read from the Spotify Nigeria daily chart (the public kworb mirror of Spotify's own chart data)
 * and enriched from the Apple Music catalogue with official artwork, an official 30-second preview
 * and a store link for each record. Nothing here is invented and nothing comes from a fan upload:
 * every row is a song that is actually charting in Nigeria, and every audio URL is the rights
 * holder's own preview file, which does not expire.
 *
 * The list is a dated snapshot rather than a live feed — Zite ships with no chart API keys — so
 * it is stamped below, and it is capped at two songs per artist so one album release cannot fill
 * the page. Positions are the real chart positions; a few rows are skipped where the storefront
 * has not indexed the release yet.
 */

export type TrendingSong = {
  /** Position on the Spotify Nigeria daily chart when the snapshot was taken. */
  rank: number
  title: string
  artist: string
  album: string
  /** Plays recorded on the chart day. */
  streams: number
  spotifyId: string
  artwork: string
  /** Official 30-second preview supplied by the rights holder. */
  preview: string
  /** Apple Music page for the full song. */
  storeUrl: string
}

export const trendingSnapshot = {
  chart: 'Spotify Nigeria · Daily Top 200',
  pulled: '2026-12-06',
}

export const nigeriaTrending: TrendingSong[] = [
  {
    rank: 1,
    title: 'Loner',
    artist: 'Zinoleesky',
    album: 'Euphoria',
    streams: 298531,
    spotifyId: '4eoMiy8Cyo6r8OC3PUhQVr',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/0a/17/52/0a17522e-801b-fe11-c788-099df0070079/1200220532223.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/87/59/d4/8759d45b-28a8-81da-2438-4e182aba7688/mzaf_4170491363033127142.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/loner-feat-kizz-daniel/6837477329?i=6837477333&uo=4',
  },
  {
    rank: 2,
    title: 'Banku Riddim',
    artist: 'Zinoleesky',
    album: 'Euphoria',
    streams: 298080,
    spotifyId: '2QUmX2ANSVh93ziymqNvRc',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/0a/17/52/0a17522e-801b-fe11-c788-099df0070079/1200220532223.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/a0/53/ca/a053cacd-86e1-7ee6-e19b-52b500ee78e5/mzaf_7999624383562337375.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/banku-riddim/6837477329?i=6837477332&uo=4',
  },
  {
    rank: 11,
    title: 'Ire',
    artist: 'Abefe',
    album: 'Industry Chef - EP',
    streams: 218223,
    spotifyId: '39jIGChMetgMu5zadSdteW',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/12/1f/eb/121feb6c-a76d-4ce9-1071-cf5b533974b5/711641163848.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/9f/af/cc/9fafcc35-fc4a-8a19-3660-c70627a88353/mzaf_3726532259995829237.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/ire/6830738020?i=6830738214&uo=4',
  },
  {
    rank: 12,
    title: 'BACK 2 U',
    artist: 'Seyi Vibez',
    album: 'SWAGUU',
    streams: 205751,
    spotifyId: '29lRRXMfpgZCVKib8gFLEU',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/b3/b9/68/b3b96832-237f-14b2-96d7-57b02edddcfd/199316742930_cover.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/f5/80/db/f580db7b-3600-6d9d-7aad-f57bbb9d6112/mzaf_15308402751601833173.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/back-2-u/6803950183?i=6803950471&uo=4',
  },
  {
    rank: 14,
    title: 'Gratitude',
    artist: 'Asake',
    album: 'M$NEY',
    streams: 202451,
    spotifyId: '7hiRlw64LXcHpGAVJ6eUzv',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/31/e4/eb/31e4ebf4-97bd-c193-59c7-1b72ed7ab53a/ticket.wlorjbae.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/9f/05/52/9f0552e5-8d75-cb72-f6bd-098ef8441cf2/mzaf_214968037439787785.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/gratitude/1891869190?i=1891869198&uo=4',
  },
  {
    rank: 16,
    title: 'miss u ii (nriri)',
    artist: 'FOLA',
    album: '9',
    streams: 176925,
    spotifyId: '61gqqjEpcuuPgZBnONp8vb',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/84/bd/07/84bd0709-6d90-1be4-4212-babf5729a85d/199316770292_cover.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/14/2d/80/142d8075-66f2-cff4-b572-33154108d4cf/mzaf_18315918706785175694.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/miss-u-ii-nriri/6810267024?i=6810267047&uo=4',
  },
  {
    rank: 17,
    title: 'waf',
    artist: 'FOLA',
    album: '9',
    streams: 172676,
    spotifyId: '7KnCGA0gIxaBlLcqzcqwVZ',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/84/bd/07/84bd0709-6d90-1be4-4212-babf5729a85d/199316770292_cover.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/ba/85/99/ba8599db-a64c-d09c-2189-25978d5c1d81/mzaf_5863693939976246797.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/waf/6810267024?i=6810267364&uo=4',
  },
  {
    rank: 18,
    title: 'Oh No',
    artist: 'Rema',
    album: 'Oh No - Single',
    streams: 172614,
    spotifyId: '2aLQ89nVUJgLjn3tlmjaxN',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/7a/70/db/7a70dba9-1df6-e379-e6fa-19feda48d7a1/26UM1IM04727.rgb.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/12/87/72/12877291-d5e0-4f1b-94ce-081197cd5d79/mzaf_1425010020632461659.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/oh-no/6805176799?i=6805176803&uo=4',
  },
  {
    rank: 20,
    title: 'Style',
    artist: 'Zaylevelten',
    album: 'BBL #Leaks',
    streams: 166196,
    spotifyId: '3BAX31tSxJHNbxcEh3Hjum',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/b6/c9/de/b6c9dece-10b5-f6f0-f5ab-fdade7b6dd1f/711641387831.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/75/50/ef/7550efd4-f525-6416-fdf5-3631891e3691/mzaf_6179729784307880041.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/style-feat-txmmyily/6838872171?i=6838872173&uo=4',
  },
  {
    rank: 21,
    title: 'Velvet',
    artist: 'Rema',
    album: 'E-Mortal Boy',
    streams: 160552,
    spotifyId: '46eFAhTemPWwNG0Z8yIsKl',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/f1/d1/4c/f1d14c12-278f-5613-f9e2-82ab14c4d837/ticket.autyeqvi.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/f9/2d/9c/f92d9cd5-1ed3-eb11-03fb-964ae69f5663/mzaf_11107607004727419378.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/us/album/velvet/6831560084?i=6831560105&uo=4',
  },
  {
    rank: 22,
    title: 'B4 B4',
    artist: 'Davido',
    album: 'Oriadé',
    streams: 156720,
    spotifyId: '37BTNKEaW6aUvsKH3O2UUt',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a8/fb/21/a8fb21ed-2106-199e-75dc-f01099c29394/196874507544.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/01/c6/74/01c6746d-8b7e-2e09-3b6e-9ff72e986e2b/mzaf_10770702976218578546.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/b4-b4/6784220944?i=6784221149&uo=4',
  },
  {
    rank: 28,
    title: 'WHITE LAMBO',
    artist: 'Shoday',
    album: 'WHITE LAMBO - Single',
    streams: 132595,
    spotifyId: '1tTWlIdLDCWepo55CRkU0w',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/06/17/d3/0617d3a2-c139-e8ae-d8a4-2fb2e9e642fc/1200220379910.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/44/65/75/44657571-22d4-fd9a-a5cf-a6233fd83f22/mzaf_11505260183618290763.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/white-lambo/6827187813?i=6827188027&uo=4',
  },
  {
    rank: 29,
    title: 'Back Outside',
    artist: 'BNXN',
    album: 'Back Outside - Single',
    streams: 129598,
    spotifyId: '5WTj1jVzufTuSzFMyjy60M',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/b1/01/2f/b1012fc6-2d02-67a6-c102-5adc145747a7/199316555752_cover.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/c6/db/75/c6db7560-5806-38d3-852d-09d7b41a543f/mzaf_12902087230640253701.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/back-outside/1890335503?i=1890335505&uo=4',
  },
  {
    rank: 32,
    title: 'MCBH',
    artist: 'Asake',
    album: 'M$NEY',
    streams: 115200,
    spotifyId: '36PS8XCemqmPvigIL8S40B',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/31/e4/eb/31e4ebf4-97bd-c193-59c7-1b72ed7ab53a/ticket.wlorjbae.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/bd/df/1b/bddf1b1b-5594-c149-6593-9bba2d072139/mzaf_17070653293854010703.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/mcbh/1891869190?i=1891869441&uo=4',
  },
  {
    rank: 34,
    title: 'Mushin',
    artist: 'Terry Apala',
    album: 'Mushin - Single',
    streams: 113279,
    spotifyId: '0iZLftbCJZfG7pFbmBurdW',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music114/v4/46/f8/4c/46f84c22-9132-8d7f-e827-572a60d6a63f/cover.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/8d/86/35/8d8635e1-9b94-773b-0970-ed6964ea404b/mzaf_12090729722877571049.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/mushin/1501482321?i=1501482323&uo=4',
  },
  {
    rank: 37,
    title: 'Jogodo',
    artist: 'Wizkid',
    album: 'REAL, Vol. 1',
    streams: 106227,
    spotifyId: '2njWzPDRRhsXOUhiA42e62',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/f0/d9/fb/f0d9fbd9-4fb2-0b9f-4178-97c2b865f22d/199316437584_cover.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/82/42/7a/82427aaa-0012-28f2-a1d7-f4dc58b7aa16/mzaf_8312211163811258783.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/jogodo/1867908237?i=1867908454&uo=4',
  },
  {
    rank: 39,
    title: 'Elumelu',
    artist: 'Young Jonn',
    album: 'Dear London',
    streams: 105062,
    spotifyId: '7aCW8Q337ACIFUmziqKGQd',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/2a/e6/9b/2ae69baa-c381-a487-7f32-97b658ddcdd4/1200220095742.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/0d/7b/15/0d7b1513-5453-7235-7bde-493f5e948613/mzaf_9948091564628381159.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/elumelu/6810768354?i=6810768359&uo=4',
  },
  {
    rank: 41,
    title: 'Money',
    artist: 'Abefe',
    album: 'Industry Chef - EP',
    streams: 104123,
    spotifyId: '1Cb84es20YlhMP5VkB6o3O',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/12/1f/eb/121feb6c-a76d-4ce9-1071-cf5b533974b5/711641163848.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/89/0d/78/890d78bb-d49f-b483-f5bb-434dedc50779/mzaf_2893689408090158619.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/money/6830738020?i=6830738230&uo=4',
  },
  {
    rank: 44,
    title: 'ROCKSTAR/RANGE ROVER',
    artist: 'scottyolorin',
    album: 'ROCKSTAR/RANGE ROVER - Single',
    streams: 102076,
    spotifyId: '6Ij5Y32zabDFN4C5QAJpeH',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a7/ad/ab/a7adab5e-c97d-a2c0-91a0-79726add50e5/photo-output_1_tf3l5BM-copy-884d30e6.png/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/4a/33/4d/4a334d39-dbb4-e935-8d7f-eead2096a572/mzaf_13603564126881020820.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/rockstar-range-rover/6834671755?i=6834671756&uo=4',
  },
  {
    rank: 46,
    title: 'Eja Meja',
    artist: 'BNXN',
    album: 'Eja Meja (feat. Asake) - Single',
    streams: 99036,
    spotifyId: '5Ca1fyuX04EKHCc8Cnb791',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/53/76/89/53768931-0cd0-1dfb-b513-835ee1980745/199316683578_cover.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/f0/b1/3e/f0b13efa-90fd-8227-060f-2d2ec8f98ded/mzaf_16033116745463791140.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/eja-meja-feat-asake/6788498989?i=6788498990&uo=4',
  },
  {
    rank: 50,
    title: '23',
    artist: 'Burna Boy',
    album: 'Twice As Tall',
    streams: 94642,
    spotifyId: '7EqoATlXAKNwzv45LAlqRt',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a6/cd/68/a6cd68db-7fe1-f0bb-a604-9978b52aa42e/075679804952.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/c1/c7/a1/c1c7a131-6c00-b572-e9b9-336e0119517f/mzaf_16461198328668235623.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/us/album/23/1527617123?i=1527617256&uo=4',
  },
  {
    rank: 56,
    title: 'Bottles on me',
    artist: 'Zaylevelten',
    album: 'BBL #Leaks',
    streams: 90051,
    spotifyId: '0LqhCJGBiqVqfKQa9Oos44',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/b6/c9/de/b6c9dece-10b5-f6f0-f5ab-fdade7b6dd1f/711641387831.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/59/91/dd/5991dd03-2bbb-9860-ff75-a448cdc87d63/mzaf_16946174774395636161.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/bottles-on-me/6838872171?i=6838872175&uo=4',
  },
  {
    rank: 58,
    title: 'Chanel',
    artist: 'Blaqbonez',
    album: 'Chanel (feat. Asake) - Single',
    streams: 88457,
    spotifyId: '6JVQBlA628faJmvQbeyBHT',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/0c/19/fc/0c19fcea-bd03-8ad3-6245-03a58ec40a00/8718521271213.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/2e/6c/e8/2e6ce88f-8cad-7327-b738-93c1b45eca16/mzaf_876636436675546416.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/chanel-feat-asake/6766887607?i=6766887609&uo=4',
  },
  {
    rank: 66,
    title: 'Glass in the Air',
    artist: 'Young Jonn',
    album: 'Dear London',
    streams: 81613,
    spotifyId: '12TeKAlLlK2fi2rYf2aeZv',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/2a/e6/9b/2ae69baa-c381-a487-7f32-97b658ddcdd4/1200220095742.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/d8/b0/61/d8b06154-fd09-5634-9d87-3cdd968c0e90/mzaf_3205472319915985844.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/glass-in-the-air/6810768354?i=6810768362&uo=4',
  },
  {
    rank: 67,
    title: 'MONEY CONSTANT',
    artist: 'DJ Maphorisa',
    album: 'SOUTH GIDI - Single',
    streams: 81205,
    spotifyId: '12jMMRyPNMTNp3CRmdWMve',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/62/36/e8/6236e8a3-c34e-fcb0-c3e7-0a41db66c6ad/196873749570.jpg/600x600bb.jpg',
    preview: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/7f/ed/16/7fed16ce-4cf0-75e0-a102-d75c42f8ed8f/mzaf_1544961722264975404.plus.aac.p.m4a',
    storeUrl: 'https://music.apple.com/ng/album/money-constant/1848130578?i=1848130579&uo=4',
  },
]

export type StreamingService = { name: string; url: string }

/** Official places to hear the full song, built from the chart entry. */
export const streamingLinks = (song: TrendingSong): StreamingService[] => {
  const search = encodeURIComponent(song.artist + ' ' + song.title)
  return [
    { name: 'Spotify', url: 'https://open.spotify.com/track/' + song.spotifyId },
    { name: 'Apple Music', url: song.storeUrl || 'https://music.apple.com/ng/search?term=' + search },
    { name: 'Boomplay', url: 'https://www.boomplay.com/search/default/' + search },
    { name: 'Audiomack', url: 'https://audiomack.com/search?q=' + search },
  ]
}
