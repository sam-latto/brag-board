/** An empty cell in a grid of past days: a dash, read out as "didn’t play". */
export function DidntPlay() {
  return (
    <>
      <span className="dash" aria-hidden="true">
        —
      </span>
      <span className="sr">didn’t play</span>
    </>
  );
}
