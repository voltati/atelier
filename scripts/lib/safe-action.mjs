const guarded = new WeakSet();
const blockedHooks = new WeakMap();

function registerHook(context, hook) {
  if (!hook) return;
  let hooks = blockedHooks.get(context);
  if (!hooks) {
    hooks = new Set();
    blockedHooks.set(context, hooks);
  }
  hooks.add(hook);
}

function notifyBlocked(context, req, reason) {
  const hooks = blockedHooks.get(context);
  if (hooks) for (const fn of hooks) fn(req, reason);
}

export async function protect(page, { onBlocked, onExternal } = {}) {
  const context = page.context();
  registerHook(context, onBlocked);
  registerHook(context, onExternal);
  if (!guarded.has(context)) {
    guarded.add(context);
    await context.route('**/*', route => {
      const req = route.request();
      if (/^(GET|HEAD|OPTIONS)$/.test(req.method())) return route.fallback();
      notifyBlocked(context, req, 'method');
      return route.abort();
    });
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

function sameRoute(actualStr, expectedUrl, { includeHash = false } = {}) {
  let actual;
  try { actual = new URL(actualStr); } catch { return false; }
  if (actual.origin !== expectedUrl.origin) return false;
  if (actual.search !== expectedUrl.search) return false;
  if (includeHash && actual.hash !== expectedUrl.hash) return false;
  const norm = p => (p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p);
  return norm(actual.pathname) === norm(expectedUrl.pathname);
}

export async function visit(page, url, options = {}) {
  const { onBlocked, onExternal, ...gotoOptions } = options || {};
  await protect(page, { onBlocked, onExternal });
  const expected = new URL(url);
  const context = page.context();
  await context.route('**/*', route => {
    const req = route.request();
    if (req.isNavigationRequest()) {
      let target;
      try { target = new URL(req.url()); } catch { target = null; }
      if (!target || target.origin !== expected.origin) {
        notifyBlocked(context, req, 'external-navigation');
        return route.abort();
      }
      if (req.frame() === page.mainFrame() && !sameRoute(req.url(), expected)) {
        notifyBlocked(context, req, 'redirect');
        return route.abort();
      }
    }
    return route.fallback();
  });
  const response = await page.goto(url, gotoOptions);
  if (!response?.ok() || !sameRoute(page.url(), expected, { includeHash: true }))
    throw Error('Requested '+expected.href+' reached '+page.url()+' HTTP '+response?.status());
  return response;
}
