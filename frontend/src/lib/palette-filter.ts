/** Item ids keep two same-named milestones apart in cmdk; they are never searchable. */
const ID_SUFFIX = /\s#\w+$/

export const paletteValue = (title: string, id: string) => `${title} #${id}`

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/**
 * Every typed word must start a word of the item's name or keywords. cmdk's default also accepts
 * letters scattered through the text, so "test" used to match "The other side…". Names rank above
 * keywords (a milestone's parent contract is a keyword), and names that open with the search first.
 */
export function paletteFilter(value: string, search: string, keywords: string[] = []): number {
  const typed = words(search)
  if (!typed.length) return search.trim() ? 0 : 1
  const name = words(value.replace(ID_SUFFIX, ''))
  const extra = keywords.flatMap(words)
  let score = name.join(' ').startsWith(typed.join(' ')) ? 1 : 0.8
  for (const t of typed) {
    if (name.some((w) => w.startsWith(t))) continue
    if (!extra.some((w) => w.startsWith(t))) return 0
    score *= 0.5
  }
  return score
}
