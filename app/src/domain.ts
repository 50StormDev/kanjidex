import type {
  AppState,
  Kanji,
  KanjiStatus,
  QueueItem,
  Rating,
  ReviewEvent,
  Skill,
  SkillProgress,
} from './types'

export const MAX_NEW_PER_DAY = 10
export const SKILLS: readonly Skill[] = ['meaning', 'reading']
const INTERVALS = [1, 3, 7, 14, 30]
const DAY_MS = 24 * 60 * 60 * 1000

export function createInitialState(): AppState {
  return { progress: {}, reviewEvents: [], session: null }
}

export function createTodayQueue(
  catalog: readonly Kanji[],
  state: AppState,
  now = new Date(),
  maxNew = MAX_NEW_PER_DAY,
): QueueItem[] {
  const nowTime = now.getTime()
  const due: QueueItem[] = []
  const partiallyLearned: QueueItem[] = []
  const introducedToday = new Set(
    Object.entries(state.progress)
      .filter(([, progress]) => tokyoDate(progress.introducedAt) === tokyoDate(now))
      .map(([kanjiId]) => kanjiId),
  )
  const newItems: QueueItem[] = []
  let newCount = introducedToday.size

  for (const kanji of catalog) {
    const progress = state.progress[kanji.id]
    if (!progress) {
      if (newCount < maxNew) {
        newCount += 1
        newItems.push(...SKILLS.map((skill) => ({ kanjiId: kanji.id, skill })))
      }
      continue
    }

    for (const skill of SKILLS) {
      const skillProgress = progress.skills[skill]
      if (skillProgress && new Date(skillProgress.dueAt).getTime() <= nowTime) {
        due.push({ kanjiId: kanji.id, skill })
      } else if (!skillProgress) {
        partiallyLearned.push({ kanjiId: kanji.id, skill })
      }
    }
  }

  due.sort((left, right) => {
    const leftDate = state.progress[left.kanjiId].skills[left.skill]?.dueAt ?? ''
    const rightDate = state.progress[right.kanjiId].skills[right.skill]?.dueAt ?? ''
    return leftDate.localeCompare(rightDate)
  })

  return [...due, ...partiallyLearned, ...newItems]
}

export function startOrResumeSession(state: AppState, catalog: readonly Kanji[], now = new Date()): AppState {
  if (state.session && state.session.index < state.session.items.length) return state
  const items = createTodayQueue(catalog, state, now)
  if (!items.length) return { ...state, session: null }
  return { ...state, session: { startedAt: now.toISOString(), items, index: 0, paused: false } }
}

export function toggleSessionPause(state: AppState): AppState {
  if (!state.session || state.session.index >= state.session.items.length) return state
  return { ...state, session: { ...state.session, paused: !state.session.paused } }
}

export function answerCurrentItem(
  state: AppState,
  answer: {
    item: QueueItem
    rating: Rating
    correct: boolean
    hinted?: boolean
    occurredAt?: Date
    eventId: string
    deviceId: string
  },
): AppState {
  const session = state.session
  const current = session?.items[session.index]
  if (!session || !current || session.paused || current.kanjiId !== answer.item.kanjiId || current.skill !== answer.item.skill) {
    return state
  }
  if (state.reviewEvents.some((event) => event.id === answer.eventId)) return state

  const occurredAt = answer.occurredAt ?? new Date()
  const progress = state.progress[current.kanjiId] ?? { introducedAt: occurredAt.toISOString(), skills: {} }
  const previous = progress.skills[current.skill]
  const rating = answer.correct ? answer.rating : 'again'
  const intervalDays = nextInterval(previous?.intervalDays ?? 0, rating)
  const nextDueAt = new Date(occurredAt.getTime() + intervalDays * DAY_MS).toISOString()
  const hinted = answer.hinted ?? false
  const skillProgress: SkillProgress = {
    intervalDays,
    dueAt: nextDueAt,
    correctReviews: (previous?.correctReviews ?? 0) + (answer.correct && !hinted ? 1 : 0),
    firstCorrectAt: previous?.firstCorrectAt ?? (answer.correct && !hinted ? occurredAt.toISOString() : undefined),
  }
  const event: ReviewEvent = {
    id: answer.eventId,
    kanjiId: current.kanjiId,
    skill: current.skill,
    rating,
    correct: answer.correct,
    hinted,
    occurredAt: occurredAt.toISOString(),
    nextDueAt,
    deviceId: answer.deviceId,
  }
  const skills = { ...progress.skills, [current.skill]: skillProgress }
  const capturedAt = progress.capturedAt
    ?? (skills.meaning?.correctReviews && skills.reading?.correctReviews ? occurredAt.toISOString() : undefined)

  return {
    ...state,
    progress: {
      ...state.progress,
      [current.kanjiId]: {
        ...progress,
        capturedAt,
        skills,
      },
    },
    reviewEvents: [...state.reviewEvents, event],
    session: { ...session, index: session.index + 1 },
  }
}

export function getKanjiStatus(state: AppState | null, kanjiId: string, now = new Date()): KanjiStatus {
  const progress = state?.progress[kanjiId]
  if (!progress) return 'unknown'
  const meaning = progress.skills.meaning
  const reading = progress.skills.reading
  if (!meaning?.correctReviews && !reading?.correctReviews) return 'discovered'
  if (!meaning?.correctReviews || !reading?.correctReviews) return 'discovered'
  const latestMeaning = latestIndependentReview(state, kanjiId, 'meaning')
  const latestReading = latestIndependentReview(state, kanjiId, 'reading')
  if (!latestMeaning?.correct || !latestReading?.correct) return 'discovered'

  const firstCorrectAt = Math.max(
    new Date(meaning.firstCorrectAt ?? 0).getTime(),
    new Date(reading.firstCorrectAt ?? 0).getTime(),
  )
  const thirtyDays = 30 * DAY_MS
  const contextualMasteryReview = state.reviewEvents.some((event) =>
    event.kanjiId === kanjiId
      && event.skill === 'reading'
      && event.correct
      && !event.hinted
      && new Date(event.occurredAt).getTime() >= firstCorrectAt + thirtyDays,
  )
  if (contextualMasteryReview && now.getTime() >= firstCorrectAt + thirtyDays) return 'mastered'

  const sevenDays = 7 * DAY_MS
  const meaningCorrect = state.reviewEvents.filter((event) => event.kanjiId === kanjiId && event.skill === 'meaning' && event.correct && !event.hinted)
  const readingCorrect = state.reviewEvents.filter((event) => event.kanjiId === kanjiId && event.skill === 'reading' && event.correct && !event.hinted)
  if (
    meaningCorrect.some((event) => readingCorrect.some((other) =>
      Math.abs(new Date(event.occurredAt).getTime() - new Date(other.occurredAt).getTime()) >= sevenDays,
    ))
  ) return 'consolidated'
  return 'learned'
}

function latestIndependentReview(state: AppState, kanjiId: string, skill: Skill) {
  return state.reviewEvents
    .filter((event) => event.kanjiId === kanjiId && event.skill === skill && !event.hinted)
    .reduce<ReviewEvent | undefined>((latest, event) =>
      !latest || event.occurredAt > latest.occurredAt ? event : latest,
    undefined)
}

export function tokyoDate(value: Date | string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(value))
}

function nextInterval(previous: number, rating: Rating): number {
  if (rating === 'again') return 1
  if (rating === 'hard') return Math.max(1, Math.floor(previous * 1.2))
  const currentIndex = INTERVALS.findIndex((interval) => interval > previous)
  if (currentIndex === -1) return INTERVALS[INTERVALS.length - 1]
  const nextIndex = rating === 'easy' ? Math.min(currentIndex + 1, INTERVALS.length - 1) : currentIndex
  return INTERVALS[nextIndex]
}
