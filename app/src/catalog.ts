import type { Kanji } from './types'

export const catalog = [
  {
    id: 'pilot-0001',
    glyph: '日',
    meaning: 'dia',
    words: [{ surface: '日曜日', reading: 'にちようび', meaning: 'domingo' }],
  },
  {
    id: 'pilot-0002',
    glyph: '人',
    meaning: 'pessoa',
    words: [{ surface: '日本人', reading: 'にほんじん', meaning: 'pessoa japonesa' }],
  },
  {
    id: 'pilot-0003',
    glyph: '食',
    meaning: 'comer',
    words: [{ surface: '食べる', reading: 'たべる', meaning: 'comer' }],
  },
  {
    id: 'pilot-0004',
    glyph: '水',
    meaning: 'água',
    words: [{ surface: '水曜日', reading: 'すいようび', meaning: 'quarta-feira' }],
  },
  {
    id: 'pilot-0005',
    glyph: '時',
    meaning: 'tempo',
    words: [{ surface: '時間', reading: 'じかん', meaning: 'tempo; hora' }],
  },
  {
    id: 'pilot-0006',
    glyph: '学',
    meaning: 'estudar',
    words: [{ surface: '学生', reading: 'がくせい', meaning: 'estudante' }],
  },
  {
    id: 'pilot-0007',
    glyph: '生',
    meaning: 'vida',
    words: [{ surface: '生まれる', reading: 'うまれる', meaning: 'nascer' }],
  },
  {
    id: 'pilot-0008',
    glyph: '行',
    meaning: 'ir',
    words: [{ surface: '行く', reading: 'いく', meaning: 'ir' }],
  },
] as const satisfies readonly Kanji[]

export const catalogVersion = 'pilot-1'
