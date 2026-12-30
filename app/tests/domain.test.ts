import assert from 'node:assert/strict'
import test from 'node:test'
import { catalog } from '../src/catalog.ts'
import {
  answerCurrentItem,
  createInitialState,
  createTodayQueue,
  getKanjiStatus,
  startOrResumeSession,
  tokyoDate,
} from '../src/domain.ts'
import { validateCatalog } from '../src/validateCatalog.ts'
import type { AppState, QueueItem } from '../src/types.ts'

const now = new Date('2026-12-30T03:00:00.000Z')

function answer(
  state: AppState,
  item: QueueItem,
  correct: boolean,
  rating: 'again' | 'hard' | 'good' | 'easy' = 'good',
  id = crypto.randomUUID(),
) {
  return answerCurrentItem(state, {
    item,
    correct,
    rating,
    occurredAt: now,
    eventId: id,
    deviceId: 'test-device',
  })
}

test('the Today queue puts due reviews before up to ten new kanji', () => {
  const state = createInitialState()
  state.progress[catalog[0].id] = {
    introducedAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
    skills: {
      meaning: {
        intervalDays: 1,
        dueAt: new Date(now.getTime() - 1000).toISOString(),
        correctReviews: 1,
      },
      reading: {
        intervalDays: 3,
        dueAt: new Date(now.getTime() + 86400000).toISOString(),
        correctReviews: 1,
      },
    },
  }

  const queue = createTodayQueue(catalog, state, now, 2)

  assert.deepEqual(queue.slice(0, 1), [{ kanjiId: catalog[0].id, skill: 'meaning' }])
  assert.equal(queue.filter((item) => !state.progress[item.kanjiId]).length, 4)
  assert.equal(queue.length, 5)
})

test('a new kanji is learned only after meaning and contextual reading are independently correct', () => {
  let state = startOrResumeSession(createInitialState(), catalog, now)
  const meaning = state.session!.items[0]
  const reading = state.session!.items[1]
  state = answer(state, meaning, true)
  assert.equal(getKanjiStatus(state, meaning.kanjiId), 'discovered')
  state = answer(state, reading, true)
  assert.equal(getKanjiStatus(state, meaning.kanjiId), 'learned')
  assert.ok(state.progress[meaning.kanjiId].capturedAt)

  const failedReading = {
    ...state.reviewEvents.at(-1)!,
    id: 'later-failed-reading',
    correct: false,
    occurredAt: new Date(now.getTime() + 86400000).toISOString(),
  }
  const regressed = { ...state, reviewEvents: [...state.reviewEvents, failedReading] }
  assert.equal(getKanjiStatus(regressed, meaning.kanjiId), 'discovered')
  assert.ok(regressed.progress[meaning.kanjiId].capturedAt)
})

test('incorrect answers regress to one day and hinted answers do not count as independent', () => {
  let state = startOrResumeSession(createInitialState(), catalog, now)
  const item = state.session!.items[0]
  state = answer(state, item, false, 'good')
  assert.equal(state.progress[item.kanjiId].skills.meaning?.intervalDays, 1)
  assert.equal(state.reviewEvents.at(-1)?.rating, 'again')

  const next = state.session!.items[state.session!.index]
  state = answerCurrentItem(state, {
    item: next,
    correct: true,
    hinted: true,
    rating: 'easy',
    occurredAt: now,
    eventId: crypto.randomUUID(),
    deviceId: 'test-device',
  })
  assert.equal(state.progress[next.kanjiId].skills[next.skill]?.correctReviews, 0)
})

test('successful ratings advance through the configured review intervals', () => {
  const item = { kanjiId: catalog[0].id, skill: 'meaning' as const }
  const state: AppState = {
    progress: {
      [item.kanjiId]: {
        introducedAt: now.toISOString(),
        skills: {
          meaning: {
            intervalDays: 3,
            dueAt: now.toISOString(),
            correctReviews: 1,
          },
        },
      },
    },
    reviewEvents: [],
    session: { startedAt: now.toISOString(), items: [item], index: 0, paused: false },
  }

  const updated = answer(state, item, true, 'good')
  assert.equal(updated.progress[item.kanjiId].skills.meaning?.intervalDays, 7)
})

test('review event UUIDs are idempotent', () => {
  const initial = startOrResumeSession(createInitialState(), catalog, now)
  const item = initial.session!.items[0]
  const id = 'event-1'
  const once = answer(initial, item, true, 'good', id)
  const twice = answer(once, item, true, 'good', id)
  assert.equal(twice.reviewEvents.length, 1)
  assert.equal(twice.progress[item.kanjiId].skills.meaning?.correctReviews, 1)
})

test('new-item limits and calendar dates use Asia/Tokyo', () => {
  const queue = createTodayQueue(catalog, createInitialState(), now)
  assert.equal(new Set(queue.map((item) => item.kanjiId)).size, catalog.length)
  const cappedQueue = createTodayQueue(catalog, createInitialState(), now, 2)
  assert.equal(new Set(cappedQueue.map((item) => item.kanjiId)).size, 2)
  assert.equal(tokyoDate('2026-12-29T15:30:00.000Z'), '2026-12-30')
})

test('pilot seed entries have stable ids, unique glyphs, and complete word data', () => {
  assert.deepEqual(validateCatalog(catalog), [])
  assert.ok(validateCatalog([
    { ...catalog[0], id: 'duplicate' },
    { ...catalog[1], id: 'duplicate', glyph: catalog[0].glyph, words: [] },
  ]).length > 0)
})
