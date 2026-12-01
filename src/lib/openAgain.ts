import { brokenCopies } from './shell'

/**
 * Loads the app again, from the network if the copy on this phone is no use. Only that copy of the app goes:
 * what you have written is kept elsewhere.
 */
export async function openAgain() {
  try {
    if (navigator.onLine) for (const name of await brokenCopies()) await caches.delete(name)
  } catch {
    // There is no copy to look at.
  }
  location.reload()
}
