/** What a link may say about where it was shared. */
const KEPT = ['utm_source', 'utm_medium', 'utm_campaign'];

/**
 * The address that analytics may see: the page and where the link was shared, nothing else.
 * The switchboard keeps the visitor's question after the `#`, and we promise not to send it.
 */
export function visitAddress(address: string) {
  const { origin, pathname, searchParams } = new URL(address);
  const kept = new URLSearchParams([...searchParams].filter(([name]) => KEPT.includes(name)));
  return `${origin}${pathname}${kept.size ? `?${kept}` : ''}`;
}
