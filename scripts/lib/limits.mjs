export const qa = { payload:650, chrome:156, tap:36, controls:4, lcp:2500, target:2000,
  advisoryFiles:['DESIGN.md','BRIEF.md','og.jpg','favicon.svg','robots.txt','sitemap.xml','apple-touch-icon.png'] };
export const thresholds = `| Check | Blocking | Advisory |
|---|---|---|
| Mobile LCP | ≥ ${qa.lcp} ms | ≥ ${qa.target} ms |
| Initial transfer (rounded) | — | > ${qa.payload} KiB |
| Visible non-inline tap target | < 24px | Primary height < 44px |
| Fixed chrome / short bar controls / target side | — | > ${qa.chrome}px / > ${qa.controls} / < ${qa.tap}px (aim 44px) |
| Files | Missing 404 in build QA | Missing 404 in lint, ${qa.advisoryFiles.join(', ')} |
| Metadata | Title outside 1–70 | Description, OG image tag |
| Live | Overflow, collisions, broken requests, failed action or return, serious/critical axe issues | Other axe findings |`;
