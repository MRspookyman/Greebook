/**
 * The app as each phone keeps it, to open without a connection: one page and the files it asks for.
 *
 * The hosting answers with the page itself to whatever it doesn't have. While a new version is going up, one of
 * its files may not be there yet: kept as if it were the code, the app would never open again. So nothing is kept
 * unless it is what it should be, and a phone where that already happened can be mended.
 *
 * The service worker uses this file too, so nothing here may need a window.
 */

export const isPagePath = (path: string) => path.endsWith('.html')

export const isPage = (response: Response) => response.headers.get('content-type')?.includes('text/html') ?? false

/** The files of its own that a page needs to start. */
export const filesOf = (html: string): string[] => [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(([, path]) => path)

/** Whether what came for this address is what it should be: code that is code, and a page of this same version. */
export async function isRight(url: string, response: Response, version: ReadonlySet<string>): Promise<boolean> {
  if (response.status >= 400) return false
  if (!isPagePath(new URL(url).pathname)) return !isPage(response)
  return filesOf(await response.clone().text()).every((path) => version.has(path))
}

/** The copies of the app on this phone that can't open it, if any. `except`: one still being put together. */
export async function brokenCopies(except?: string): Promise<string[]> {
  const broken: string[] = []
  for (const name of await caches.keys()) {
    if (!name.includes('-precache-') || name === except) continue
    const copy = await caches.open(name)
    const pages: Response[] = []
    const good = new Set<string>()
    let wrong = false
    for (const request of await copy.keys()) {
      const response = await copy.match(request)
      const { pathname } = new URL(request.url)
      if (!response) continue
      if (isPagePath(pathname)) pages.push(response)
      else if (isPage(response)) wrong = true
      else good.add(pathname)
    }
    for (const page of pages) wrong ||= filesOf(await page.text()).some((path) => !good.has(path))
    if (wrong) broken.push(name)
  }
  return broken
}
