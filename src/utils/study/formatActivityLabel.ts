export function formatActivityLabel(
  activity: string,
  isPractice = false,
): string {
  const label = activity
    .replace(/\d+$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim()

  if (label !== 'Vocabulary') return label
  return isPractice ? 'Vocabulary Practice' : 'Vocabulary Test'
}
