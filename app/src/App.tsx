import { useEffect, useMemo, useState } from 'react'
import { catalog } from './catalog'
import {
  answerCurrentItem,
  createTodayQueue,
  getKanjiStatus,
  startOrResumeSession,
  toggleSessionPause,
} from './domain'
import { loadState, subscribeToStateChanges, updateState } from './storage'
import type { AppState, QueueItem, Rating } from './types'
import './App.css'

type Tab = 'today' | 'catalog' | 'immersion' | 'progress'

const tabs: { id: Tab; label: string }[] = [
  { id: 'today', label: 'Hoje' },
  { id: 'catalog', label: 'KanjiDex' },
  { id: 'immersion', label: 'Imersão' },
  { id: 'progress', label: 'Progresso' },
]

function App() {
  const [state, setState] = useState<AppState | null>(null)
  const [tab, setTab] = useState<Tab>('today')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [answerSelection, setAnswerSelection] = useState<{ key: string; value: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const refresh = () => {
      loadState()
        .then((next) => {
          if (active) setState(next)
        })
        .catch(() => {
          if (active) setError('Não foi possível abrir o armazenamento local neste navegador.')
        })
    }
    refresh()
    const unsubscribe = subscribeToStateChanges(refresh)
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const question = useMemo(() => {
    if (!state?.session) return null
    const item = state.session.items[state.session.index]
    if (!item) return null
    const kanji = catalog.find((entry) => entry.id === item.kanjiId)
    if (!kanji) return null
    const word = kanji.words[0]
    const allChoices = item.skill === 'meaning'
      ? [...new Set(catalog.map((entry) => entry.meaning))]
      : [...new Set(catalog.flatMap((entry) => entry.words.map((entryWord) => entryWord.reading)))]
    const correctAnswer = item.skill === 'meaning' ? kanji.meaning : word.reading
    const distractors = allChoices.filter((choice) => choice !== correctAnswer).slice(0, 3)
    const options = [...distractors, correctAnswer]
    const offset = (kanji.glyph.codePointAt(0) ?? 0) % options.length
    const choices = [...options.slice(offset), ...options.slice(0, offset)]
    return { item, kanji, word, choices }
  }, [state])

  async function commit(update: (current: AppState) => AppState) {
    setSaving(true)
    setError('')
    try {
      const next = await updateState(update)
      setState(next)
    } catch {
      setError('Não foi possível salvar. Seu progresso ainda não foi confirmado.')
    } finally {
      setSaving(false)
    }
  }

  async function startSession() {
    await commit((current) => startOrResumeSession(current, catalog))
  }

  async function pauseSession() {
    await commit(toggleSessionPause)
  }

  async function submitRating(rating: Rating, correct: boolean) {
    if (!state || !question) return
    const answer = {
      item: question.item,
      rating,
      correct,
      eventId: crypto.randomUUID(),
      deviceId: getDeviceId(),
    }
    await commit((current) => answerCurrentItem(current, answer))
  }

  const filteredCatalog = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return catalog.filter((kanji) => {
      const matchesTerm = !term || [
        kanji.glyph,
        kanji.meaning,
        ...kanji.words.flatMap((word) => [word.surface, word.reading, word.meaning]),
      ].some((value) => value.toLocaleLowerCase().includes(term))
      return matchesTerm && (filter === 'all' || getKanjiStatus(state, kanji.id) === filter)
    })
  }, [filter, search, state])

  if (!state) {
    return (
      <main className="app-shell">
        <p role={error ? 'alert' : 'status'}>{error || 'Carregando seu espaço de estudo…'}</p>
      </main>
    )
  }

  const session = state.session
  const currentItem = session?.items[session.index]
  const questionKey = question ? `${question.item.kanjiId}:${question.item.skill}` : ''
  const selectedAnswer = answerSelection?.key === questionKey ? answerSelection.value : null
  const completedSession = Boolean(session && !currentItem)
  const dueQueue = createTodayQueue(catalog, state)
  const availableNewCount = new Set(dueQueue.filter((item) => !state.progress[item.kanjiId]).map((item) => item.kanjiId)).size
  const capturedCount = catalog.filter((kanji) => state.progress[kanji.id]?.capturedAt).length

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#today" onClick={() => setTab('today')} aria-label="MakiDex, início">
          <span className="brand-mark" aria-hidden="true">巻</span>
          <span><strong>MakiDex</strong><small>by Maki Education</small></span>
        </a>
        <span className="offline-label"><span aria-hidden="true" /> Estudo local</span>
      </header>

      <nav className="tabs" aria-label="Navegação principal">
        {tabs.map(({ id, label }) => (
          <button
            aria-current={tab === id ? 'page' : undefined}
            className={tab === id ? 'tab active' : 'tab'}
            key={id}
            onClick={() => setTab(id)}
            type="button"
          >
            {label}
          </button>
        ))}
      </nav>

      {error && <p className="notice error" role="alert">{error}</p>}

      {tab === 'today' && (
        <section className="page" aria-labelledby="today-heading">
          <div className="page-heading">
            <div>
              <p className="eyebrow">SUA TRILHA, UM PASSO POR VEZ</p>
              <h1 id="today-heading">Hoje</h1>
              <p className="muted">Revise primeiro. Aprenda no seu ritmo.</p>
            </div>
            <div className="daily-goal">
              <span className="goal-number">{Math.min(10, availableNewCount)}</span>
              <span>novos disponíveis</span>
              <small>limite de 10 por dia</small>
            </div>
          </div>

          <div className="stat-strip" aria-label="Resumo da coleção piloto">
            <div><strong>{capturedCount}<span>/{catalog.length}</span></strong><small>capturados no piloto</small></div>
            <div><strong>{state.reviewEvents.length}</strong><small>respostas registradas</small></div>
            <div><strong>{dueQueue.length}</strong><small>etapas na fila de hoje</small></div>
          </div>

          {question && session && !session.paused ? (
            <StudyCard
              item={question.item}
              kanji={question.kanji}
              word={question.word}
              choices={question.choices}
              selectedAnswer={selectedAnswer}
              saving={saving}
              onSelect={(value) => setAnswerSelection({ key: questionKey, value })}
              onRate={submitRating}
              onPause={pauseSession}
              progress={`${session.index + 1} / ${session.items.length}`}
            />
          ) : session?.paused && currentItem ? (
            <section className="study-card paused-card">
              <p className="eyebrow">SESSÃO PAUSADA</p>
              <h2>Seu lugar está salvo.</h2>
              <p className="muted">Retome quando estiver pronto; sua fila continua aqui.</p>
              <button className="primary-button" onClick={pauseSession} disabled={saving} type="button">Retomar sessão</button>
            </section>
          ) : completedSession ? (
            <section className="study-card completion-card" aria-live="polite">
              <span className="completion-mark" aria-hidden="true">✓</span>
              <p className="eyebrow">SESSÃO CONCLUÍDA</p>
              <h2>Bom trabalho. O progresso ficou salvo.</h2>
              <p className="muted">As próximas revisões aparecem quando vencerem.</p>
              <button className="secondary-button" onClick={startSession} disabled={saving || dueQueue.length === 0} type="button">
                {dueQueue.length ? 'Ver fila atualizada' : 'Fila concluída por hoje'}
              </button>
            </section>
          ) : (
            <section className="study-card start-card">
              <p className="eyebrow">{dueQueue.length ? 'PRONTO PARA COMEÇAR?' : 'PAUSA TAMBÉM FAZ PARTE'}</p>
              <h2>{dueQueue.length ? 'Sua próxima sessão está pronta.' : 'Nada vencido por enquanto.'}</h2>
              <p className="muted">
                {dueQueue.length
                  ? 'A fila prioriza revisões vencidas e depois inclui até 10 kanji novos.'
                  : 'Volte quando suas próximas revisões vencerem.'}
              </p>
              <button className="primary-button" onClick={startSession} disabled={saving || dueQueue.length === 0} type="button">
                {dueQueue.length ? 'Começar sessão' : 'Tudo em dia'}
              </button>
            </section>
          )}

          <p className="pilot-note">
            Catálogo piloto com {catalog.length} itens demonstrativos. Não representa a lista completa de 2.136 jōyō kanji nem níveis JLPT oficiais.
          </p>
        </section>
      )}

      {tab === 'catalog' && (
        <section className="page" aria-labelledby="catalog-heading">
          <div className="page-heading">
            <div>
              <p className="eyebrow">EXPLORE SEM BLOQUEIOS</p>
              <h1 id="catalog-heading">KanjiDex</h1>
              <p className="muted">Busque por kanji, leitura ou significado.</p>
            </div>
            <span className="catalog-count">{filteredCatalog.length} de {catalog.length} do piloto</span>
          </div>
          <div className="search-row">
            <label className="search-field">
              <span className="sr-only">Buscar no catálogo</span>
              <span aria-hidden="true">⌕</span>
              <input
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Ex.: 食, たべる, comer"
                type="search"
                value={search}
              />
            </label>
            <label className="filter-field">
              <span className="sr-only">Filtrar por domínio</span>
              <select onChange={(event) => setFilter(event.target.value)} value={filter}>
                <option value="all">Todos os estados</option>
                <option value="unknown">Desconhecidos</option>
                <option value="discovered">Descobertos</option>
                <option value="learned">Aprendidos</option>
                <option value="consolidated">Consolidados</option>
                <option value="mastered">Dominados</option>
              </select>
            </label>
          </div>
          <div className="kanji-grid">
            {filteredCatalog.map((kanji) => (
              <article className="kanji-card" key={kanji.id}>
                <span className={`status-dot status-${getKanjiStatus(state, kanji.id)}`} aria-hidden="true" />
                <strong className="kanji-glyph">{kanji.glyph}</strong>
                <h2>{kanji.meaning}</h2>
                <p>{kanji.words[0].surface} · {kanji.words[0].reading}</p>
                <small>{kanji.words[0].meaning}</small>
                <span className="status-label">{statusLabel(getKanjiStatus(state, kanji.id))}</span>
              </article>
            ))}
            {filteredCatalog.length === 0 && <p className="empty-state">Nenhum kanji encontrado. Tente outra busca.</p>}
          </div>
          <p className="pilot-note">Os dados são uma amostra de demonstração, sem classificação JLPT; fontes e licenças do catálogo completo ainda precisam ser verificadas.</p>
        </section>
      )}

      {(tab === 'immersion' || tab === 'progress') && (
        <section className="page coming-soon" aria-labelledby="coming-soon-heading">
          <p className="eyebrow">EM DESENVOLVIMENTO</p>
          <h1 id="coming-soon-heading">{tab === 'immersion' ? 'Imersão' : 'Progresso'}</h1>
          <p className="muted">
            {tab === 'immersion'
              ? 'A importação de texto autorizado e o vocabulário aprovado ainda não estão disponíveis.'
              : 'Métricas de retenção, metas N3 e simulados serão adicionados em uma próxima etapa.'}
          </p>
          <button className="secondary-button" onClick={() => setTab('today')} type="button">Voltar para Hoje</button>
        </section>
      )}
    </main>
  )
}

function StudyCard({
  item,
  kanji,
  word,
  choices,
  selectedAnswer,
  saving,
  onSelect,
  onRate,
  onPause,
  progress,
}: {
  item: QueueItem
  kanji: (typeof catalog)[number]
  word: (typeof catalog)[number]['words'][number]
  choices: string[]
  selectedAnswer: string | null
  saving: boolean
  onSelect: (answer: string) => void
  onRate: (rating: Rating, correct: boolean) => void
  onPause: () => void
  progress: string
}) {
  const correctAnswer = item.skill === 'meaning' ? kanji.meaning : word.reading
  const answered = selectedAnswer !== null
  const correct = selectedAnswer === correctAnswer
  return (
    <section className="study-card" aria-live="polite">
      <div className="card-topline">
        <span className="eyebrow">{item.skill === 'meaning' ? 'SIGNIFICADO' : 'LEITURA EM PALAVRA'}</span>
        <span className="progress-count">{progress}</span>
      </div>
      <div className="prompt">
        <span className="prompt-kanji">{kanji.glyph}</span>
        <p>{item.skill === 'meaning' ? 'Qual é o significado principal deste kanji?' : `Como se lê ${word.surface}?`}</p>
        {item.skill === 'reading' && <small>Leitura contextual, sem pistas</small>}
      </div>
      <div className="answer-list" role="group" aria-label="Opções de resposta">
        {choices.map((choice) => (
          <button
            aria-pressed={selectedAnswer === choice}
            className={`answer-option${selectedAnswer === choice ? (correct ? ' is-correct' : ' is-wrong') : ''}`}
            disabled={answered || saving}
            key={choice}
            onClick={() => onSelect(choice)}
            type="button"
          >
            <span className="option-radio" aria-hidden="true" />
            {choice}
          </button>
        ))}
      </div>
      {answered && (
        <div className={`answer-feedback ${correct ? 'success' : 'try-again'}`} role="status">
          {correct
            ? `Isso! ${word.surface} (${word.reading}) — ${word.meaning}.`
            : `A resposta era ${correctAnswer}. ${word.surface} (${word.reading}) — ${word.meaning}.`}
        </div>
      )}
      <div className="rating-row">
        <button className="pause-button" disabled={saving} onClick={onPause} type="button">Pausar</button>
        {!answered ? (
          <span className="muted rating-hint">Escolha uma resposta para continuar</span>
        ) : correct ? (
          <>
            <span className="muted rating-hint">Como foi?</span>
            <button className="rating-button" disabled={saving} onClick={() => onRate('hard', true)} type="button">Difícil</button>
            <button className="rating-button selected-rating" disabled={saving} onClick={() => onRate('good', true)} type="button">Bom</button>
            <button className="rating-button" disabled={saving} onClick={() => onRate('easy', true)} type="button">Fácil</button>
          </>
        ) : (
          <button className="primary-button" disabled={saving} onClick={() => onRate('again', false)} type="button">Entendi · continuar</button>
        )}
      </div>
    </section>
  )
}

function statusLabel(status: string) {
  switch (status) {
    case 'discovered': return 'Descoberto'
    case 'learned': return 'Aprendido'
    case 'consolidated': return 'Consolidado'
    case 'mastered': return 'Dominado'
    default: return 'Desconhecido'
  }
}

function getDeviceId() {
  const storageKey = 'makidex-device-id'
  const deviceId = crypto.randomUUID()
  try {
    const existing = localStorage.getItem(storageKey)
    if (existing) return existing
    localStorage.setItem(storageKey, deviceId)
  } catch {
    return deviceId
  }
  return deviceId
}

export default App
