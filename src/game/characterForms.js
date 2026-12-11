export const MAX_CHARACTER_FORMS = 3
export const MAX_FORM_SKILLS = 12
export const MAX_SKILL_RANGE = 12
export const MAX_SKILL_RADIUS = 3

export function skillGeometry (skill) {
  const { range, radius } = skill
  return {
    ...(Number.isInteger(range) && range >= 1 && range <= MAX_SKILL_RANGE ? { range } : {}),
    ...(Number.isInteger(radius) && radius >= 1 && radius <= MAX_SKILL_RADIUS ? { radius } : {})
  }
}
export const FORM_SKILL_TYPES = [
  { label: 'โจมตี', value: 'combat' },
  { label: 'รักษา HP', value: 'heal' },
  { label: 'สนับสนุน', value: 'support' },
  { label: 'ท่าไม้ตาย', value: 'ultimate' }
]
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

export function activeCombatForm (character) {
  return character?.formsApproved ? activeCharacterForm(character) : null
}

export function combatAbilities (character) {
  return { ...character.abilities, ...activeCombatForm(character)?.abilities }
}

export function combatSkills (character) {
  const form = activeCombatForm(character)
  if (!form) return character?.skills ?? []
  return form.skills.map((skill, index) => ({
    ...skill,
    id: `form:${form.id}:${index}`,
    kind: skill.mode === 'heal' ? 'support' : (skill.mode ?? 'support'),
    tier: skill.tier ?? 1
  }))
}

export function characterPortrait (character) {
  return activeCharacterForm(character)?.portrait ?? character?.portrait
}

export function characterFullPortrait (character) {
  const form = activeCharacterForm(character)
  return form?.portrait ? form.fullPortrait : character?.fullPortrait
}
