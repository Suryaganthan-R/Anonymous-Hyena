// Summaries are shown as plain text, so Markdown bold markers are removed.
export const plainText = (text) => text?.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '$1')
