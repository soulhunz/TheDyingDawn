export const MAX_CHARACTER_FORMS = 3
export const MAX_FORM_SKILLS = 12
export const CHARACTER_CARD_STATS = [
  { key: 'hp', label: 'HP สูงสุด' },
  { key: 'ac', label: 'AC' },
  { key: 'speed', label: 'ความเร็ว' },
  { key: 'initiative', label: 'Initiative' },
  { key: 'proficiency', label: 'โบนัสความชำนาญ' },
  { key: 'passivePerception', label: 'Passive Perception' }
]

export function activeCharacterForm (character) {
  return character?.forms?.find(form => form.id === character.activeFormId) ?? null
}

export function characterPortrait (character) {
  return activeCharacterForm(character)?.portrait ?? character?.portrait
}

export function characterFullPortrait (character) {
  const form = activeCharacterForm(character)
  return form?.portrait ? form.fullPortrait : character?.fullPortrait
}
