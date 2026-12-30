export type Direction = 'higher' | 'lower';

/** How a score is shown: the big part, plus an optional small suffix ("/6", " km"). */
export interface ScoreDisplay {
  main: string;
  suffix?: string;
  /** 'word' when the score is a word rather than a number, e.g. Contexto's "Gave up". */
  kind?: 'word';
}

/** A shared game result after it has been read. */
export interface ParsedResult {
  gameId: string;
  /** Identifies the day's puzzle: a puzzle number ("2007") or an ISO date ("2026-12-17"). */
  puzzleId: string;
  /** The number used for ranking. Null when the player failed or gave up. */
  value: number | null;
  failed: boolean;
  display: ScoreDisplay;
  /** Short extra note shown next to the poster, e.g. "hard mode". */
  note?: string;
}

export interface GameDefinition {
  id: string;
  name: string;
  url?: string;
  /** The site `url` opens, shown wherever it can be tapped. Only for games people added: we chose the others. */
  site?: string;
  direction: Direction;
  /** Shown on the game's page and when picking games, e.g. "Fewest guesses". */
  ruleLabel: string;
  /** How to write an average of its scores, if a plain number won't do. */
  averageStyle?: 'time' | { suffix: string };
  /** People often get the best score there is, so a record says little and a group's history shows none. */
  perfectIsCommon?: true;
  /**
   * Reads a shared result. Returns null when the text isn't from this game.
   * `today` is used only to fill in a missing year.
   */
  parse(text: string, today: Date): ParsedResult | null;
  /**
   * The day a puzzle belongs to (YYYY-MM-DD), for games where that can be
   * worked out from the puzzle id. Games without it are filed under the day
   * they're posted.
   */
  puzzleDate?(puzzleId: string): string | null;
}
