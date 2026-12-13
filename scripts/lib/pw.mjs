import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';

const executablePath = process.env.CHROME || (existsSync(chromium.executablePath()) ? undefined :
  ['/usr/bin/chromium-browser', '/usr/bin/chromium', '/usr/bin/google-chrome'].find(path=>existsSync(path)));
export const load = createRequire(import.meta.url);
export { chromium };

export async function launch(extra = {}) {
  const args = [...new Set(['--disable-dev-shm-usage', ...(extra.args ?? [])])];
  return chromium.launch({executablePath, ...extra, args});
}

export const PHONE = {viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true};
