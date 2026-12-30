export type Skill = 'meaning' | 'reading'
export type Rating = 'again' | 'hard' | 'good' | 'easy'
export type KanjiStatus = 'unknown' | 'discovered' | 'learned' | 'consolidated' | 'mastered'

export interface Word {
  surface: string
  reading: string
  meaning: string
}

export interface Kanji {
  id: string
  glyph: string
  meaning: string
  words: readonly Word[]
}

export interface QueueItem {
  kanjiId: string
  skill: Skill
}

export interface SkillProgress {
  intervalDays: number
  dueAt: string
  correctReviews: number
  firstCorrectAt?: string
}

export interface KanjiProgress {
  introducedAt: string
  capturedAt?: string
  skills: Partial<Record<Skill, SkillProgress>>
}

export interface ReviewEvent {
  id: string
  kanjiId: string
  skill: Skill
  rating: Rating
  correct: boolean
  hinted: boolean
  occurredAt: string
  nextDueAt: string
  deviceId: string
}

export interface StudySession {
  startedAt: string
  items: QueueItem[]
  index: number
  paused: boolean
}

export interface AppState {
  progress: Record<string, KanjiProgress>
  reviewEvents: ReviewEvent[]
  session: StudySession | null
}
