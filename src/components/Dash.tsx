/** An empty cell in a grid of past days: a dash, read out as what it means. */
export function Dash({ meaning = 'didn’t play' }: { meaning?: string }) {
  return (
    <>
      <span className="dash" aria-hidden="true">
        —
      </span>
      <span className="sr">{meaning}</span>
    </>
  );
}
