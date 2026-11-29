/** Skills shown as a row of chips that wraps. */
function TagList({ tags, label, limit }) {
  if (!tags?.length) return null
  const shown = limit ? tags.slice(0, limit) : tags
  return (
    <ul className="tag-list" aria-label={label}>
      {shown.map((tag) => <li key={tag}>{tag}</li>)}
      {tags.length > shown.length && <li>+{tags.length - shown.length}</li>}
    </ul>
  )
}

export default TagList
