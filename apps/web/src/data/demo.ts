import type { Catalog, Channel, EpgData, Episode, Movie, Serie } from '@leveiptv/core';

const HLS_A = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
const HLS_B = 'https://devstreaming-cdn.apple.com/videos/streaming/examples/bipbop_4x3/bipbop_4x3_variant.m3u8';
const HLS_C = 'https://test-streams.mux.dev/pts_shift/master.m3u8';
const VOD = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample';

function channel(
  id: string,
  number: number,
  name: string,
  group: string,
  url: string,
  program: string
): Channel & { program: string } {
  return { id, number, name, group, url, program };
}

const demoChannels: Array<Channel & { program: string }> = [
  channel('channel:demo-1', 1, 'Leve Hits', 'Música', HLS_A, 'Clássicos do pop'),
  channel('channel:demo-2', 2, 'Natureza HD', 'Documentários', HLS_B, 'Vida selvagem'),
  channel('channel:demo-3', 3, 'Cinema em Casa', 'Filmes', HLS_C, 'Sessão da tarde'),
  channel('channel:demo-4', 4, 'Notícias 24h', 'Notícias', HLS_A, 'Boletim das 18h'),
  channel('channel:demo-5', 5, 'Esporte Total', 'Esportes', HLS_B, 'Rodada ao vivo'),
  channel('channel:demo-6', 6, 'Kids Club', 'Infantil', HLS_C, 'Desenhos animados'),
  channel('channel:demo-7', 7, 'Culinária Leve', 'Variedades', HLS_A, 'Receitas rápidas'),
  channel('channel:demo-8', 8, 'Viagem & Cultura', 'Documentários', HLS_B, 'Cidades do mundo')
];

function movie(id: string, name: string, year: number, duration: number, plot: string, file: string): Movie {
  return {
    id,
    name,
    year,
    duration,
    plot,
    group: 'Filmes',
    url: `${VOD}/${file}.mp4`
  };
}

const demoMovies: Movie[] = [
  movie(
    'movie:demo-1',
    'Big Buck Bunny',
    2008,
    596,
    'Um coelho bonachão decide dar uma lição em três roedores travessos.',
    'BigBuckBunny'
  ),
  movie(
    'movie:demo-2',
    'Elephants Dream',
    2006,
    654,
    'Dois exploradores descobrem uma máquina surreal em um mundo estranho.',
    'ElephantsDream'
  ),
  movie(
    'movie:demo-3',
    'Sintel',
    2010,
    888,
    'Uma jovem cruza terras geladas para reencontrar seu dragão de estimação.',
    'Sintel'
  ),
  movie(
    'movie:demo-4',
    'Tears of Steel',
    2012,
    734,
    'Uma equipe tenta impedir que máquinas dominem Amsterdã.',
    'TearsOfSteel'
  ),
  movie(
    'movie:demo-5',
    'For Bigger Blazes',
    2014,
    15,
    'Curtas de demonstração em alta definição para testar o player.',
    'ForBiggerBlazes'
  ),
  movie(
    'movie:demo-6',
    'For Bigger Escapes',
    2014,
    15,
    'Uma fuga cheia de ação em um curta de demonstração.',
    'ForBiggerEscapes'
  ),
  movie(
    'movie:demo-7',
    'For Bigger Fun',
    2014,
    60,
    'Diversão garantida em um curta leve de demonstração.',
    'ForBiggerFun'
  ),
  movie(
    'movie:demo-8',
    'For Bigger Joyrides',
    2014,
    15,
    'Passeio de carro em um curta de demonstração.',
    'ForBiggerJoyrides'
  ),
  movie(
    'movie:demo-9',
    'For Bigger Meltdowns',
    2014,
    15,
    'Teste de estresse em um curta de demonstração.',
    'ForBiggerMeltdowns'
  ),
  movie(
    'movie:demo-10',
    'Subaru Outback',
    2014,
    20,
    'Demonstração de reprodução com trecho de viagem.',
    'SubaruOutbackOnStreetAndDirt'
  ),
  movie(
    'movie:demo-11',
    'Volkswagen GTI Review',
    2013,
    170,
    'Análise em vídeo de demonstração.',
    'VolkswagenGTIReview'
  ),
  movie(
    'movie:demo-12',
    'We Are Going On Bullrun',
    2012,
    47,
    'Documentário curto de demonstração.',
    'WeAreGoingOnBullrun'
  )
];

function episode(id: string, season: number, number: number, title: string, file: string, plot: string): Episode {
  return {
    id,
    season,
    episode: number,
    title,
    plot,
    duration: 596,
    url: `${VOD}/${file}.mp4`
  };
}

const demoseries: Serie[] = [
  {
    id: 'serie:demo-1',
    name: 'Aventuras na Estrada',
    year: 2023,
    group: 'Séries',
    plot: 'Uma dupla de amigos cruza o país registrando histórias, paisagens e encontros inesperados.',
    seasons: [
      {
        number: 1,
        episodes: [
          episode(
            'ep:demo-1-1',
            1,
            1,
            'O começo da viagem',
            'ForBiggerEscapes',
            'A primeira parada revela um caminho inesperado.'
          ),
          episode(
            'ep:demo-1-2',
            1,
            2,
            'Estrada de terra',
            'ForBiggerJoyrides',
            'Um atalho transforma o dia em aventura.'
          ),
          episode(
            'ep:demo-1-3',
            1,
            3,
            'Noite no acampamento',
            'BigBuckBunny',
            'Uma noite ao ar livre rende boas histórias.'
          )
        ]
      },
      {
        number: 2,
        episodes: [
          episode('ep:demo-2-1', 2, 1, 'Novos horizontes', 'Sintel', 'A dupla decide explorar o litoral.'),
          episode('ep:demo-2-2', 2, 2, 'Volta para casa', 'ElephantsDream', 'O retorno traz reflexões sobre a jornada.')
        ]
      }
    ]
  },
  {
    id: 'serie:demo-2',
    name: 'Cozinha Sem Pressa',
    year: 2024,
    group: 'Séries',
    plot: 'Receitas simples para o dia a dia, explicadas passo a passo com ingredientes acessíveis.',
    seasons: [
      {
        number: 1,
        episodes: [
          episode('ep:demo-3-1', 1, 1, 'Café da manhã completo', 'ForBiggerFun', 'Pães, frutas e café fresquinho.'),
          episode('ep:demo-3-2', 1, 2, 'Almoço em 30 minutos', 'ForBiggerBlazes', 'Um prato único para o meio do dia.')
        ]
      }
    ]
  },
  {
    id: 'serie:demo-3',
    name: 'Mundo Selvagem',
    year: 2022,
    group: 'Séries',
    plot: 'Série documental sobre animais e paisagens dos cinco continentes.',
    seasons: [
      {
        number: 1,
        episodes: [
          episode('ep:demo-4-1', 1, 1, 'Florestas tropicais', 'ForBiggerMeltdowns', 'A vida na copa das árvores.'),
          episode('ep:demo-4-2', 1, 2, 'Oceanos profundos', 'TearsOfSteel', 'Espécies que vivem onde a luz não chega.')
        ]
      }
    ]
  },
  {
    id: 'serie:demo-4',
    name: 'Pequenos Cientistas',
    year: 2024,
    group: 'Séries',
    plot: 'Experimentos fáceis para aprender ciências em casa.',
    seasons: [
      {
        number: 1,
        episodes: [
          episode('ep:demo-5-1', 1, 1, 'Vulcão de bicarbonato', 'ForBiggerBlazes', 'Uma reação química divertida.'),
          episode('ep:demo-5-2', 1, 2, 'Barco a vapor', 'ForBiggerJoyrides', 'Construindo um barco que anda sozinho.')
        ]
      }
    ]
  },
  {
    id: 'serie:demo-5',
    name: 'Histórias do Brasil',
    year: 2021,
    group: 'Séries',
    plot: 'Episódios curtos sobre personagens e acontecimentos marcantes da história brasileira.',
    seasons: [
      {
        number: 1,
        episodes: [
          episode(
            'ep:demo-6-1',
            1,
            1,
            'Caminhos do interior',
            'SubaruOutbackOnStreetAndDirt',
            'A formação das cidades interioranas.'
          ),
          episode('ep:demo-6-2', 1, 2, 'Rios e navegações', 'VolkswagenGTIReview', 'O transporte que conectou o país.')
        ]
      }
    ]
  }
];

export function demoCatalog(): Catalog {
  return {
    channels: demoChannels.map(({ program: _program, ...rest }) => rest),
    movies: demoMovies,
    series: demoseries,
    groups: {
      live: Array.from(new Set(demoChannels.map((item) => item.group ?? 'Geral'))),
      movies: ['Filmes'],
      series: ['Séries']
    },
    loadedAt: Date.now()
  };
}

export function demoEpg(): EpgData {
  const now = Date.now();
  const start = now - (now % 1_800_000);
  const programmes: EpgData['programmes'] = [];
  demoChannels.forEach((item, index) => {
    for (let slot = 0; slot < 10; slot += 1) {
      const begin = start + slot * 1_800_000;
      programmes.push({
        channel: item.id,
        start: begin,
        stop: begin + 1_800_000,
        title: slot === 0 ? item.program : `${item.program} — parte ${slot + 1}`,
        description: `Programação de demonstração do canal ${item.name}.`
      });
    }
    void index;
  });
  return {
    channels: Object.fromEntries(demoChannels.map((item) => [item.id, item.name])),
    programmes,
    fetchedAt: now
  };
}
