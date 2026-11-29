// The header always shows this close to the top of the page.
export const topZone = 120
// Smaller movements are ignored, so the header does not flicker.
export const scrollStep = 8

/**
 * Whether the header is hidden after scrolling to y. The anchor is where the
 * last decision was made, so slow scrolling still adds up to a change.
 */
export const nextHeaderState = (state, y, keepVisible = false) => {
  if (keepVisible || y <= topZone) return { hidden: false, anchor: y }
  if (Math.abs(y - state.anchor) < scrollStep) return state
  return { hidden: y > state.anchor, anchor: y }
}
