// Makes the phone's own Back button or swipe go back one screen, rather than leave the app.
//
// Each screen or sheet that can be gone back from adds a layer here, and the browser's history is
// kept exactly that many entries deep. Entries are added as people tap, because Chrome skips ones
// added without a tap, and pressing Back twice would then leave the app.

interface Layer {
  goBack: () => void;
}

interface EntryState {
  backDepth?: number;
}

/** What Back closes, the newest last. */
const layers: Layer[] = [];
/** Screens under the one showing that Back will reach later. */
const screensUnder = new Set<{ count: number }>();
/** How many of our entries the browser is past the first one. */
let depth = 0;
/** Waiting for the browser to finish going back over entries that are no longer needed. */
let isRemoving = false;
let isStarted = false;

const depthOf = (state: unknown): number => (state as EntryState | null)?.backDepth ?? 0;

/** Starts listening for Back. Called once, as the app opens. */
export function startPhoneBack() {
  if (isStarted) return;
  isStarted = true;
  // After a reload the entries are still there, but the app opens on its first screen: they're removed.
  depth = depthOf(window.history.state);
  // Screens set their own scroll position.
  window.history.scrollRestoration = 'manual';
  window.addEventListener('popstate', (e) => {
    const wasBack = !isRemoving && depthOf(e.state) < depth;
    isRemoving = false;
    depth = depthOf(e.state);
    if (wasBack) layers.at(-1)?.goBack();
    matchHistorySoon();
  });
  matchHistorySoon();
}

/** Adds or removes entries until there's one for each layer. */
function matchHistory() {
  if (isRemoving) return;
  let wanted = layers.length;
  if (wanted > 0) for (const { count } of screensUnder) wanted += count;
  if (wanted < depth) {
    isRemoving = true;
    window.history.go(wanted - depth);
  }
  while (depth < wanted) {
    depth += 1;
    window.history.pushState({ backDepth: depth } satisfies EntryState, '');
  }
}

let timer: number | undefined;
/** Waits for the whole screen to change, so swapping one screen for another changes nothing here. */
function matchHistorySoon() {
  window.clearTimeout(timer);
  timer = window.setTimeout(matchHistory);
}

/** Has Back call `goBack`, until the returned function is called. */
export function addBackLayer(goBack: () => void): () => void {
  const layer = { goBack };
  layers.push(layer);
  matchHistorySoon();
  return () => {
    layers.splice(layers.indexOf(layer), 1);
    matchHistorySoon();
  };
}

/** Says how many more times Back can be pressed after the screen showing closes, until the returned function is called. */
export function addScreensUnder(count: number): () => void {
  const under = { count };
  screensUnder.add(under);
  matchHistorySoon();
  return () => {
    screensUnder.delete(under);
    matchHistorySoon();
  };
}
