// Self-contained visual proof. Include only known frame names, never site
// markup, file paths, client labels or executable code from either page.
export function openingReview({reference, rival}) {
  const options = [
    reference && '<option value="reference">Preserved opening</option>',
    rival && '<option value="rival">Rival opening</option>',
  ].filter(Boolean).join('');
  if (!options) throw Error('A comparison requires two openings');
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Atelier · Compare openings</title>
<style>
*{box-sizing:border-box}
body{margin:0;color:#f6f6f4;background:#232426;font:15px/1.35 system-ui}
main{width:min(100%,1480px);padding:16px;margin:auto}
header,.edge{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
h1{font-size:1.15rem;margin:0}select{font:inherit;background:#f6f6f4;color:#191a1c;padding:6px;border:0}
input{display:block;width:100%;margin:0;height:40px;accent-color:#ffc962;cursor:ew-resize}
.edge{color:#d8d8d6;font-size:.86rem;margin-top:12px}
#view{position:relative;display:grid;place-items:start;margin:6px auto 0;width:fit-content;max-width:100%;--cut:50%}
img{grid-area:1/1;display:block;max-width:100%;height:auto;max-height:calc(100svh - 175px);min-width:0;min-height:0}
#left{clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
#view::after{content:'';position:absolute;top:0;bottom:0;left:var(--cut);width:1px;background:#fff;box-shadow:0 0 2px #111;pointer-events:none}
#view[data-edge]::after{display:none}
@media(max-width:600px){main{padding:10px}img{max-height:none}h1{width:100%}}
</style>
<main><header><h1>Compare openings</h1>
<select id="source" aria-label="Left image">${options}</select>
<select id="device" aria-label="Screen size"><option value="phone">390 × 844</option><option value="desktop">1440 × 900</option><option value="short">320 × 568</option></select>
</header><label for="cut" class="edge"><span id="label">Earlier</span><span>Current</span></label>
<input id="cut" type="range" min="0" max="100" value="50" aria-label="Amount of the left image shown">
<div id="view"><img id="right" alt="Current opening"><img id="left" alt="Earlier opening"></div>
</main>
<script>
const find = id => document.getElementById(id);
const view = find('view'), cut = find('cut'), source = find('source'), device = find('device');
function loadPair() {
  const name = source.selectedOptions[0].textContent;
  find('label').textContent = find('left').alt = name;
  find('left').src = source.value + '/' + device.value + '.png';
  find('right').src = 'live/' + device.value + '.png';
}
function move() {
  view.style.setProperty('--cut',cut.value+'%');
  view.toggleAttribute('data-edge',cut.value==='0'||cut.value==='100');
  cut.setAttribute('aria-valuetext',cut.value+'% '+find('label').textContent);
}
source.onchange = device.onchange = () => { loadPair(); move(); };
cut.oninput = move;
loadPair(); move();
</script></html>`;
}
