// Spec-aware parser for HTTP X-Robots-Tag headers and <meta name="robots|googlebot|bingbot"> directives.
const KNOWN_DIRECTIVES = new Set([
  'max-snippet',
  'max-image-preview',
  'max-video-preview',
  'unavailable_after',
  'noindex',
  'nofollow',
  'none',
  'noarchive',
  'nosnippet',
  'notranslate',
  'noimageindex',
  'all',
  'index',
  'follow',
  'indexifembedded',
  'nositelinkssearchbox',
  'nopagereadaloud',
]);

const MAJOR_CRAWLERS = new Set(['googlebot', 'bingbot']);
const BLOCKING_DIRECTIVES = new Set(['noindex', 'none']);

export function parseRobotsHeader(input) {
  const lines = Array.isArray(input) ? input : [input];
  const entries = [];
  for (const rawLine of lines) {
    if (!rawLine || typeof rawLine !== 'string') continue;
    let bot = null;
    for (const part of rawLine.split(',')) {
      const token = part.trim();
      if (!token) continue;
      const scoped = /^([a-z0-9_-]+)\s*:\s*(.*)$/i.exec(token);
      if (scoped) {
        const name = scoped[1].toLowerCase();
        const rest = scoped[2].trim();
        if (KNOWN_DIRECTIVES.has(name)) {
          entries.push({ bot, directive: name, value: rest });
        } else {
          bot = name;
          if (rest) {
            const [dir, ...valParts] = rest.split(':');
            const directive = dir.trim().toLowerCase();
            if (directive) {
              entries.push({ bot, directive, value: valParts.join(':').trim() });
            }
          }
        }
      } else {
        entries.push({ bot, directive: token.toLowerCase(), value: '' });
      }
    }
  }
  return entries;
}

export function parseRobotsMeta(name, content) {
  const botName = (name || '').trim().toLowerCase();
  const bot = !botName || botName === 'robots' ? null : botName;
  const entries = [];
  if (!content || typeof content !== 'string') return entries;
  for (const part of content.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const [dir, ...valParts] = token.split(':');
    const directive = dir.trim().toLowerCase();
    if (directive) {
      entries.push({ bot, directive, value: valParts.join(':').trim() });
    }
  }
  return entries;
}

export function hasUnscopedNoindex(entries) {
  return entries.some(e => e.bot === null && BLOCKING_DIRECTIVES.has(e.directive));
}

export function blocksProduction(entries) {
  return entries.some(
    e => (e.bot === null || MAJOR_CRAWLERS.has(e.bot)) && BLOCKING_DIRECTIVES.has(e.directive)
  );
}
