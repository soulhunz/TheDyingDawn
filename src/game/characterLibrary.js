function openLibrary() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('the-dying-dawn-characters', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('characters', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withCharacters(mode, operation) {
  const db = await openLibrary()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('characters', mode)
      const request = operation(transaction.objectStore('characters'))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error ?? new Error('Character transaction aborted'))
    })
  } finally {
    db.close()
  }
}

export const listCharacters = () => withCharacters('readonly', store => store.getAll())
export const saveCharacter = character => withCharacters('readwrite', store => store.put(character))
export const removeCharacter = id => withCharacters('readwrite', store => store.delete(id))
