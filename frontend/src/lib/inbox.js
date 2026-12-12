// The freelancer's inbox, without an account. This browser keeps a long random secret. Answer
// links carry only its SHA-256 (the drop id), so clients can add answers but cannot read any.
// Links made here and answers seen are kept in this browser only.

import { useCallback, useEffect, useState } from 'react'
import { fetchDropId, readInbox } from '@/lib/api'

const ID_KEY = 'briefready-inbox'
const ITEMS_KEY = 'briefready-inbox-items'
const NOTIFY_KEY = 'briefready-notify'
// Answers the freelancer removed. The server keeps them until they expire, so without this list
// they would come back the next time the inbox is checked.
const REMOVED_KEY = 'briefready-inbox-removed'
const CHANGE = 'briefready-inbox-change'
const POLL_MS = 15000

function makeId() {
  const bytes = crypto.getRandomValues(new Uint8Array(18))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function inboxId() {
  let id = localStorage.getItem(ID_KEY)
  if (!id || !/^[A-Za-z0-9_-]{20,64}$/.test(id)) {
    id = makeId()
    localStorage.setItem(ID_KEY, id)
  }
  return id
}

// The private link opens a read-only page for this inbox on any device. It never changes that
// device's own inbox, so a link from someone else cannot collect your reviews.
const SHARED_PREFIX = '#inbox='

export function privateLink() {
  return `${location.origin}${location.pathname}${SHARED_PREFIX}${inboxId()}`
}

export function sharedSecret(hash = location.hash) {
  const secret = hash.startsWith(SHARED_PREFIX) ? hash.slice(SHARED_PREFIX.length) : ''
  return /^[A-Za-z0-9_-]{20,64}$/.test(secret) ? secret : ''
}

// Must match drop_id() in backend/app/services/inbox.py.
export async function dropId() {
  if (crypto.subtle) {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(inboxId())))
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 40)
  }
  return fetchDropId(inboxId())
}

function loadItems() {
  try {
    const items = JSON.parse(localStorage.getItem(ITEMS_KEY) ?? '[]')
    return Array.isArray(items) ? items : []
  } catch {
    return []
  }
}

export function removedIds() {
  try {
    const ids = JSON.parse(localStorage.getItem(REMOVED_KEY) ?? '[]')
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
}

function forget(id) {
  localStorage.setItem(REMOVED_KEY, JSON.stringify([id, ...removedIds().filter((each) => each !== id)].slice(0, 300)))
}

function saveItems(items) {
  localStorage.setItem(ITEMS_KEY, JSON.stringify(items.slice(0, 100)))
  window.dispatchEvent(new Event(CHANGE))
}

export function addInboxItem(item) {
  const items = loadItems()
  if (items.some((each) => each.id === item.id)) return
  saveItems([{ read: false, time: Date.now(), ...item }, ...items])
}

export function notifyWanted() {
  return localStorage.getItem(NOTIFY_KEY) === 'on' && 'Notification' in window && Notification.permission === 'granted'
}

export async function setNotify(on) {
  if (on && 'Notification' in window && Notification.permission !== 'granted') {
    const answer = await Notification.requestPermission()
    if (answer !== 'granted') {
      localStorage.setItem(NOTIFY_KEY, 'off')
      return false
    }
  }
  localStorage.setItem(NOTIFY_KEY, on ? 'on' : 'off')
  window.dispatchEvent(new Event(CHANGE))
  return on
}

async function checkForAnswers() {
  const items = loadItems()
  const since = items.filter((item) => item.kind === 'answers').reduce((latest, item) => Math.max(latest, item.created ?? 0), 0)
  const entries = await readInbox(inboxId(), since)
  const known = new Set([...items.map((item) => item.id), ...removedIds()])
  const fresh = entries.filter((entry) => !known.has(entry.id))
  if (!fresh.length) return []
  saveItems([
    ...fresh.map((entry) => ({ id: entry.id, kind: 'answers', business: entry.business, answers: entry.answers, created: entry.created, time: entry.created * 1000, read: false })),
    ...items,
  ])
  if (notifyWanted()) {
    fresh.forEach((entry) => new Notification('New answers on BriefReady', { body: `${entry.business || 'Your client'} answered your questions.`, tag: entry.id }))
  }
  return fresh
}

export function useInbox() {
  const [items, setItems] = useState(loadItems)
  const [notify, setNotifyState] = useState(notifyWanted)

  useEffect(() => {
    const sync = () => {
      setItems(loadItems())
      setNotifyState(notifyWanted())
    }
    const poll = () => {
      if (document.visibilityState === 'visible') checkForAnswers().catch(() => {})
    }
    window.addEventListener(CHANGE, sync)
    window.addEventListener('storage', sync)
    window.addEventListener('focus', poll)
    poll()
    const timer = setInterval(poll, POLL_MS)
    return () => {
      window.removeEventListener(CHANGE, sync)
      window.removeEventListener('storage', sync)
      window.removeEventListener('focus', poll)
      clearInterval(timer)
    }
  }, [])

  const markAllRead = useCallback(() => saveItems(loadItems().map((item) => ({ ...item, read: true }))), [])
  const remove = useCallback((id) => {
    forget(id)
    saveItems(loadItems().filter((item) => item.id !== id))
  }, [])

  return { items, unread: items.filter((item) => !item.read).length, notify, setNotify, markAllRead, remove }
}
