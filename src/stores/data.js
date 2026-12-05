// World data from the Novel Master Google Sheet.
// Starts from the bundled snapshot (offline), then the cached copy, then refreshes live.
import { defineStore, acceptHMRUpdate } from 'pinia'
import { LocalStorage } from 'quasar'
import snapshot from '@/data/snapshot.json'
import { fetchAllSheets, DATASETS } from '@/game/sheet.js'
import { tierNumber, rankNumber } from '@/game/rules.js'

const CACHE_KEY = 'dawn.sheetCache.v1'

function isValid (snap) {
  return snap?.data && DATASETS.every(k => Array.isArray(snap.data[k]))
}

export const useDataStore = defineStore('data', {
  state: () => {
    const cached = LocalStorage.getItem(CACHE_KEY)
    const use = isValid(cached) && cached.fetchedAt > snapshot.fetchedAt ? cached : snapshot
    return {
      ...use.data,
      fetchedAt: use.fetchedAt,
      source: use === snapshot ? 'snapshot' : 'cache',
      loading: false,
      error: null
    }
  },

  getters: {
    raceById: s => Object.fromEntries(s.races.map(r => [r.id, r])),
    skillById: s => Object.fromEntries(s.skills.map(r => [r.id, r])),
    sourceById: s => Object.fromEntries(s.powerSources.map(r => [r.id, r])),
    islandById: s => Object.fromEntries(s.islands.map(r => [r.id, r])),
    monsterById: s => Object.fromEntries(s.monsters.map(r => [r.id, r])),
    characterById: s => Object.fromEntries(s.characters.map(r => [r.id, r])),
    skillsBySource: s => {
      const out = {}
      for (const sk of s.skills) (out[sk.source] ??= []).push(sk)
      for (const list of Object.values(out)) list.sort((a, b) => tierNumber(a.tier) - tierNumber(b.tier) || a.id.localeCompare(b.id))
      return out
    },
    monstersByRank: s => [...s.monsters].sort((a, b) => rankNumber(a.rank) - rankNumber(b.rank))
  },

  actions: {
    async refresh () {
      this.loading = true
      this.error = null
      try {
        const snap = await fetchAllSheets()
        Object.assign(this, snap.data)
        this.fetchedAt = snap.fetchedAt
        this.source = 'live'
        LocalStorage.set(CACHE_KEY, snap)
        return true
      } catch (err) {
        this.error = err.message || String(err)
        return false
      } finally {
        this.loading = false
      }
    }
  }
})

if (import.meta.hot) import.meta.hot.accept(acceptHMRUpdate(useDataStore, import.meta.hot))
