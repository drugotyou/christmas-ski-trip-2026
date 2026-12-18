import 'fake-indexeddb/auto'

// The test browser has no server sent events. The store only needs the shape; tests pull by hand.
class NoEvents { onopen: (() => void) | null = null; onerror: (() => void) | null = null; addEventListener() {} close() {} }
;(globalThis as any).EventSource ??= NoEvents
