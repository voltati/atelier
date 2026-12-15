const guarded = new WeakSet();
export async function protect(page) {
  const context = page.context();
  if (!guarded.has(context)) {
    guarded.add(context);
    await context.route('**/*', route => /^(GET|HEAD|OPTIONS)$/.test(route.request().method())
      ? route.fallback() : route.abort());
    await context.routeWebSocket('**/*', socket => socket.close());
    await context.addInitScript(disableForms);
  }
  await page.evaluate(disableForms);
}
function disableForms() {
  window.__qaFragment = hash => new URLSearchParams('id='+hash.slice(1).replaceAll('+','%2B').replaceAll('&','%26')).get('id');
  window.open = () => null;
  HTMLFormElement.prototype.submit = () => {};
  window.addEventListener('submit', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}
export async function safeControl(locator) {
  const handle = locator.asElement?.() ?? await locator.elementHandle({timeout:2000});
  if (!handle || !await handle.evaluate(el => {
    if (el.closest('a[href],area[href],label,[data-wa-copy]')) return false;
    const owner = el.closest('button,input');
    return !owner || !owner.form || owner.type === 'button';
  })) throw Error('Unsafe or missing QA control');
  return handle;
}

export async function visit(page,url,options) {
  await protect(page);
  const expected = new URL(url);
  await page.context().route('**/*', route => {
    const req = route.request();
    if (req.isNavigationRequest()) {
      if (new URL(req.url()).origin !== expected.origin) return route.abort();
      if (req.frame()===page.mainFrame() && req.url().split('#')[0]!==expected.href.split('#')[0]) return route.abort();
    }
    return route.fallback();
  });
  const response = await page.goto(url,options);
  if (!response?.ok() || page.url() !== expected.href)
    throw Error('Requested '+expected.href+' reached '+page.url()+' HTTP '+response?.status());
  return response;
}
