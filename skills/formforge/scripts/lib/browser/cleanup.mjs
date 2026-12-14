const trackedClosers = new Set();

export function registerCleanup(fn) {
  trackedClosers.add(fn);
}

export async function cleanupAllBrowserResources() {
  for (const fn of [...trackedClosers]) {
    try {
      await fn();
    } catch {
      // Best-effort shutdown
    }
    trackedClosers.delete(fn);
  }
}
