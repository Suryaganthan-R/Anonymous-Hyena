export const maxTags = 8
export const maxTagLength = 30

/**
 * Skill tags from a list or a comma separated string, without blanks or repeats.
 * Returns null when there are too many or one is too long.
 */
export const parseTags = (value) => {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : null
  if (!items || items.some((item) => typeof item !== 'string')) return null
  const tags = new Map()
  for (const item of items) {
    const tag = item.trim().replace(/\s+/g, ' ')
    if (tag.length > maxTagLength) return null
    if (tag && !tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag)
  }
  return tags.size > maxTags ? null : [...tags.values()]
}
