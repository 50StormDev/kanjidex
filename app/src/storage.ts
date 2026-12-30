import { createInitialState } from './domain'
import type { AppState } from './types'

const DATABASE_NAME = 'makidex-local'
const STORE_NAME = 'app-state'
const STATE_KEY = 'current'
const STATE_CHANNEL = 'makidex-state'
let databasePromise: Promise<IDBDatabase> | undefined
let stateChannel: BroadcastChannel | undefined

export async function loadState(): Promise<AppState> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly')
    const request = transaction.objectStore(STORE_NAME).get(STATE_KEY)
    request.onsuccess = () => resolve((request.result as AppState | undefined) ?? createInitialState())
    request.onerror = () => reject(request.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

export async function updateState(update: (state: AppState) => AppState): Promise<AppState> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const request = store.get(STATE_KEY)
    let updatedState: AppState | undefined
    let changed = false
    let updateError: unknown

    request.onsuccess = () => {
      const current = (request.result as AppState | undefined) ?? createInitialState()
      try {
        updatedState = update(current)
        changed = updatedState !== current
        if (changed) store.put(updatedState, STATE_KEY)
      } catch (error) {
        updateError = error
        transaction.abort()
      }
    }
    transaction.oncomplete = () => {
      if (!updatedState) {
        reject(new Error('The state update did not produce a result'))
        return
      }
      if (changed) publishStateChange()
      resolve(updatedState)
    }
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(updateError ?? transaction.error)
  })
}

export function subscribeToStateChanges(onChange: () => void): () => void {
  const channel = getStateChannel()
  if (!channel) return () => undefined
  channel.addEventListener('message', onChange)
  return () => channel.removeEventListener('message', onChange)
}

function publishStateChange() {
  getStateChannel()?.postMessage('updated')
}

function getStateChannel() {
  if (typeof BroadcastChannel === 'undefined') return undefined
  stateChannel ??= new BroadcastChannel(STATE_CHANNEL)
  return stateChannel
}

function openDatabase(): Promise<IDBDatabase> {
  if (!('indexedDB' in window)) return Promise.reject(new Error('IndexedDB is unavailable'))
  if (databasePromise) return databasePromise

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('The local database is blocked'))
  })
  return databasePromise
}
