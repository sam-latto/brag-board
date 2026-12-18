// Built by `npm run build:api` from src/games/builtins.ts, src/games/parseShare.ts, src/games/text.ts, src/lib/dates.ts, src/lib/shortcutTestMessage.ts, src/server/share.ts, src/server/vercelShare.ts (source d36ee8b34c980b5c). Don't edit.
// src/lib/dates.ts
/** The local calendar day of a date, as YYYY-MM-DD. */
function localDay(date = /* @__PURE__ */ new Date()) {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
/** Parses YYYY-MM-DD as a local date at midnight. */
function fromDay(day) {
	const [y = 0, m = 1, d = 1] = day.split("-").map(Number);
	return new Date(y, m - 1, d);
}
function addDays(day, amount) {
	const date = fromDay(day);
	date.setDate(date.getDate() + amount);
	return localDay(date);
}
/** "Today", "Yesterday", or a weekday name for older days. */
function relativeDayName(day, today = localDay()) {
	if (day === today) return "Today";
	if (day === addDays(today, -1)) return "Yesterday";
	return fromDay(day).toLocaleDateString(void 0, { weekday: "long" });
}
// src/games/text.ts
/** Normalizes pasted text: line endings, non-breaking spaces, surrounding whitespace. */
function normalizeShareText(text) {
	return text.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").trim();
}
/** Parses an integer that may contain thousands separators ("2,007", "2.007"). */
function parseGroupedInt(raw) {
	return Number(raw.replace(/[^\d]/g, ""));
}
/** Builds an ISO date (YYYY-MM-DD), or returns null when the date doesn't exist. */
function isoDate(year, month, day) {
	const date = new Date(Date.UTC(year, month - 1, day));
	if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
	return date.toISOString().slice(0, 10);
}
var MONTHS = [
	"jan",
	"feb",
	"mar",
	"apr",
	"may",
	"jun",
	"jul",
	"aug",
	"sep",
	"oct",
	"nov",
	"dec"
];
/**
* Turns a month name and day with no year ("Dec 17") into an ISO date.
* Picks the year that puts the date closest to `today`, so "Dec 31" posted on
* Jan 1 belongs to the previous year.
*/
function isoDateWithoutYear(monthName, day, today) {
	const month = MONTHS.indexOf(monthName.slice(0, 3).toLowerCase()) + 1;
	if (month === 0) return null;
	const year = today.getFullYear();
	const candidates = [
		year - 1,
		year,
		year + 1
	].map((y) => isoDate(y, month, day)).filter((d) => d !== null);
	if (candidates.length === 0) return null;
	const todayMs = Date.UTC(year, today.getMonth(), today.getDate());
	const distance = (iso) => Math.abs(Date.parse(iso) - todayMs);
	return candidates.reduce((best, d) => distance(d) < distance(best) ? d : best);
}
/** Formats seconds as m:ss, or h:mm:ss for an hour or more. */
function formatDuration(totalSeconds) {
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor(totalSeconds % 3600 / 60);
	const seconds = totalSeconds % 60;
	const ss = String(seconds).padStart(2, "0");
	return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${ss}` : `${minutes}:${ss}`;
}
// src/games/builtins.ts
/** The day of Wordle #0. Puzzle n is n days later (Wordle 2,007 is Dec 17, 2026). */
var WORDLE_DAY_ZERO = "2021-06-19";
/** For games whose puzzle id is already its date. */
var dateIsPuzzleId = (puzzleId) => /^\d{4}-\d{2}-\d{2}$/.test(puzzleId) ? puzzleId : null;
/** The games every group starts with, in the order the grid shows them. */
var BUILTIN_GAMES = [
	{
		id: "wordle",
		name: "Wordle",
		url: "https://www.nytimes.com/games/wordle",
		direction: "lower",
		ruleLabel: "Fewest guesses",
		puzzleDate: (puzzleId) => /^\d+$/.test(puzzleId) ? addDays(WORDLE_DAY_ZERO, Number(puzzleId)) : null,
		parse(text) {
			const m = /\bWordle\s+(\d[\d,.]*)\s+([1-6X])\/6(\*)?/i.exec(text);
			if (!m) return null;
			const [, puzzle = "", guesses = "", hard] = m;
			const failed = guesses.toUpperCase() === "X";
			const hardMode = hard === "*";
			return {
				gameId: "wordle",
				puzzleId: String(parseGroupedInt(puzzle)),
				value: failed ? null : Number(guesses),
				failed,
				display: {
					main: failed ? "X" : guesses,
					suffix: hardMode ? "/6*" : "/6"
				},
				note: hardMode ? "hard mode" : void 0
			};
		}
	},
	{
		id: "nyt-mini",
		name: "NYT Mini",
		url: "https://www.nytimes.com/crosswords/game/mini",
		direction: "lower",
		ruleLabel: "Fastest time",
		puzzleDate: dateIsPuzzleId,
		parse(text) {
			const m = /\bsolved the (\d{1,2})\/(\d{1,2})\/(\d{4}) New York Times Mini Crossword in (?:(\d+):)?(\d{1,2}):(\d{2})\b/i.exec(text);
			if (!m) return null;
			const [, month, day, year, hours = "0", minutes = "0", seconds = "0"] = m;
			const puzzleId = isoDate(Number(year), Number(month), Number(day));
			if (!puzzleId) return null;
			const total = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
			return {
				gameId: "nyt-mini",
				puzzleId,
				value: total,
				failed: false,
				display: { main: formatDuration(total) }
			};
		}
	},
	{
		id: "krillion",
		name: "Krillion",
		url: "https://krillion.io",
		direction: "higher",
		ruleLabel: "Highest score",
		parse(text) {
			const m = /\bKrillion\s+#(\d+)[^\n]*\n[ \t]*(\d[\d,]*)[ \t]*$/im.exec(text);
			if (!m) return null;
			const [, puzzle = "", score = ""] = m;
			const value = parseGroupedInt(score);
			return {
				gameId: "krillion",
				puzzleId: puzzle,
				value,
				failed: false,
				display: { main: String(value) }
			};
		}
	},
	{
		id: "closest2thepin",
		name: "Closest2thePin",
		url: "https://closest2thepin.app",
		direction: "higher",
		ruleLabel: "Highest, of 300",
		puzzleDate: dateIsPuzzleId,
		parse(text, today) {
			const header = /\bClosest To The Pin\s*[·•-]\s*([A-Za-z]{3,9})\.?\s+(\d{1,2})\b/i.exec(text);
			const total = /\bTotal:\s*(\d+)\s*\/\s*(\d+)/i.exec(text);
			if (!header || !total) return null;
			const puzzleId = isoDateWithoutYear(header[1] ?? "", Number(header[2]), today);
			if (!puzzleId) return null;
			const [, score = "", max = ""] = total;
			return {
				gameId: "closest2thepin",
				puzzleId,
				value: Number(score),
				failed: false,
				display: {
					main: score,
					suffix: `/${max}`
				}
			};
		}
	},
	{
		id: "paintswirl",
		name: "PaintSwirl",
		url: "https://paintswirl.com",
		direction: "higher",
		ruleLabel: "Highest, of 300",
		parse(text) {
			const m = /\bPaintSwirl\s+#(\d+)\s*[—–:-]\s*(\d+)\s*\/\s*(\d+)/i.exec(text);
			if (!m) return null;
			const [, puzzle = "", score = "", max = ""] = m;
			return {
				gameId: "paintswirl",
				puzzleId: puzzle,
				value: Number(score),
				failed: false,
				display: {
					main: score,
					suffix: `/${max}`
				}
			};
		}
	},
	{
		id: "farflung",
		name: "Farflung",
		url: "https://farflung.game",
		direction: "higher",
		ruleLabel: "Highest, of 500 km",
		parse(text) {
			const m = /\bFarflung\s+#(\d+)\s*[·•-]\s*(\d+)\s*\/\s*(\d+)\s*km\b/i.exec(text);
			if (!m) return null;
			const [, puzzle = "", score = ""] = m;
			return {
				gameId: "farflung",
				puzzleId: puzzle,
				value: Number(score),
				failed: false,
				display: {
					main: score,
					suffix: " km"
				}
			};
		}
	},
	{
		id: "contexto",
		name: "Contexto",
		url: "https://contexto.me",
		direction: "lower",
		ruleLabel: "Fewest guesses",
		puzzleDate: dateIsPuzzleId,
		parse(text) {
			const m = /\bplayed contexto\.me (\d{1,2})\/(\d{1,2})\/(\d{4})\b([^\n]*)/i.exec(text);
			if (!m) return null;
			const [, month, day, year, rest = ""] = m;
			const puzzleId = isoDate(Number(year), Number(month), Number(day));
			if (!puzzleId) return null;
			if (/\bgave up\b/i.test(rest)) return {
				gameId: "contexto",
				puzzleId,
				value: null,
				failed: true,
				display: {
					main: "Gave up",
					kind: "word"
				}
			};
			const solved = /\bgot it in (\d+) guess/i.exec(rest);
			if (!solved) return null;
			const guesses = solved[1] ?? "";
			return {
				gameId: "contexto",
				puzzleId,
				value: Number(guesses),
				failed: false,
				display: { main: guesses }
			};
		}
	}
];
// src/games/parseShare.ts
/** Longest shared result we accept. Real ones are a few hundred characters. */
var MAX_SHARE_LENGTH = 2e3;
/**
* Works out which game a shared result is from and reads its score.
* `games` defaults to the built-in games; pass a group's games to include custom ones.
*/
function parseShare(rawText, games = BUILTIN_GAMES, today = /* @__PURE__ */ new Date()) {
	if (rawText.length > 2e3) return {
		ok: false,
		reason: "too-long"
	};
	const text = normalizeShareText(rawText);
	if (!text) return {
		ok: false,
		reason: "empty"
	};
	for (const game of games) {
		const result = game.parse(text, today);
		if (result) return {
			ok: true,
			result,
			text
		};
	}
	return {
		ok: false,
		reason: "unrecognized"
	};
}
// src/server/share.ts
var REPLIES = {
	badKey: "This Shortcut’s key doesn’t work any more. In Brag Board, go to Profile → Post from the Share menu.",
	nothing: "Nothing to post. Share a game result, or copy one first.",
	tooLong: "That’s too long to be a game result.",
	unrecognized: "Brag Board doesn’t recognize that game. Share the result from the game’s Share or Copy button.",
	tooMany: "Too many tries. Wait a minute and try again.",
	serverError: "Brag Board couldn’t post that right now. Try again in a minute, or post it in the app."
};
/** Reads the Shortcut's JSON body: { text, key, date? }. Anything missing becomes ''. */
function readShareBody(body, now = /* @__PURE__ */ new Date()) {
	const field = (name) => {
		const value = typeof body === "object" && body !== null ? body[name] : void 0;
		return typeof value === "string" ? value : "";
	};
	return {
		text: field("text"),
		key: field("key").trim(),
		today: phoneDay(field("date"), now)
	};
}
/**
* The phone's date, if it's sensible (within a day of the server's), else the server's.
* Shortcuts sends ISO 8601 like 2026-12-18T21:04:00-05:00: the date part is the local day.
*/
function phoneDay(sent, now) {
	const serverDay = now.toISOString().slice(0, 10);
	const day = /^(\d{4}-\d{2}-\d{2})/.exec(sent)?.[1];
	if (!day || Number.isNaN(fromDay(day).getTime())) return serverDay;
	return [
		addDays(serverDay, -1),
		serverDay,
		addDays(serverDay, 1)
	].includes(day) ? day : serverDay;
}
async function replyToShare(body, rpc, now = /* @__PURE__ */ new Date()) {
	const { text, key, today } = readShareBody(body, now);
	if (!key) return REPLIES.badKey;
	if (text.trim() === "Brag Board test") {
		const { data, error } = await rpc("check_posting_key", { key });
		if (error) return errorReply(error);
		return typeof data === "string" ? `Connected as ${data} ✓ Nothing was posted.` : REPLIES.badKey;
	}
	const outcome = parseShare(text, BUILTIN_GAMES, fromDay(today));
	if (!outcome.ok) {
		if (outcome.reason === "empty") return REPLIES.nothing;
		return outcome.reason === "too-long" ? REPLIES.tooLong : REPLIES.unrecognized;
	}
	const { result } = outcome;
	const game = BUILTIN_GAMES.find((g) => g.id === result.gameId);
	if (!game) return REPLIES.unrecognized;
	const day = game.puzzleDate?.(result.puzzleId) ?? today;
	if (day !== today && day !== addDays(today, -1)) return `That’s an older ${game.name}. Only today’s and yesterday’s puzzles can be posted.`;
	const { data, error } = await rpc("post_with_key", {
		key,
		game_id: result.gameId,
		puzzle_id: result.puzzleId,
		day,
		value: result.value,
		failed: result.failed,
		text: outcome.text.slice(0, MAX_SHARE_LENGTH)
	});
	if (error) return errorReply(error, game.name);
	const score = `${game.name} ${scoreText(result)}`;
	switch (data) {
		case "posted": return `Posted ${score} ✓`;
		case "posted-no-group": return `Posted ${score} ✓ None of your groups plays ${game.name} yet, so it’s not on a board.`;
		case "duplicate": return `You already posted ${game.name} ${relativeDayName(day, today).toLowerCase()}. One score per game per day.`;
		case "bad-key": return REPLIES.badKey;
		default: return REPLIES.serverError;
	}
}
function scoreText(result) {
	return `${result.display.main}${result.display.suffix ?? ""}`;
}
/** Turns a database error into a reply. Only known messages are passed on. */
function errorReply(message, gameName) {
	if (/Too many tries/.test(message)) return REPLIES.tooMany;
	if (gameName && /possible score|possible puzzle|can be failed/.test(message)) return `That doesn’t look like a real ${gameName} score, so it wasn’t posted.`;
	if (gameName && /Only today/.test(message)) return `That’s an older ${gameName}. Only today’s and yesterday’s puzzles can be posted.`;
	return REPLIES.serverError;
}
// src/server/vercelShare.ts
/**
* Longest body accepted. A result is at most 2,000 characters, but emoji take up
* to 12 bytes each once JSON-escaped, so this leaves room for a full one plus the key.
*/
var MAX_BODY_BYTES = 32768;
var bytes = (text) => new TextEncoder().encode(text).length;
async function POST(request) {
	if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return reply(REPLIES.tooLong);
	const raw = await request.text();
	if (bytes(raw) > MAX_BODY_BYTES) return reply(REPLIES.tooLong);
	let body = null;
	try {
		body = JSON.parse(raw);
	} catch {}
	return reply(await replyToShare(body, supabaseRpc()));
}
function GET() {
	return reply("Send a game result here with the Add to Brag Board Shortcut.", 405);
}
function reply(text, status = 200) {
	return new Response(text, {
		status,
		headers: {
			"Content-Type": "text/plain; charset=utf-8",
			"Cache-Control": "no-store"
		}
	});
}
/** Calls a database function with the public (anon) key, like a signed-out app would. */
function supabaseRpc(url = process.env.VITE_SUPABASE_URL, anonKey = process.env.VITE_SUPABASE_ANON_KEY, fetchImpl = fetch) {
	return async (fn, args) => {
		if (!url || !anonKey) return {
			data: null,
			error: "Not configured"
		};
		try {
			const response = await fetchImpl(`${url.replace(/\/+$/, "")}/rest/v1/rpc/${fn}`, {
				method: "POST",
				headers: {
					apikey: anonKey,
					Authorization: `Bearer ${anonKey}`,
					"Content-Type": "application/json"
				},
				body: JSON.stringify(args)
			});
			const json = await response.json().catch(() => null);
			if (response.ok) return {
				data: json,
				error: null
			};
			const message = typeof json === "object" && json !== null ? json.message : null;
			return {
				data: null,
				error: typeof message === "string" ? message : `HTTP ${response.status}`
			};
		} catch {
			return {
				data: null,
				error: "Network error"
			};
		}
	};
}
export { GET, POST, supabaseRpc };
