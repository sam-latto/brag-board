// Draws the dashboard from the numbers in the page. Game names come from people,
// so all text goes in as text, never as HTML.
const { stats: statsByRange, madeAt } = JSON.parse(document.getElementById('data').textContent);
const root = document.getElementById('dashboard');
const tooltip = document.getElementById('tooltip');

// ---------------------------------------------------------------- helpers

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value);
  }
  node.append(...children.filter((child) => child !== null));
  return node;
}

function svg(tag, attributes, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

const number = (n) => Number(n).toLocaleString('en-US');
const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : 'n/a');
const plural = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
/** "Dec 28", from the "2026-12-28" the database sends. */
const shortDay = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const sum = (list) => list.reduce((total, n) => total + Number(n), 0);

function showTooltip(target, text) {
  tooltip.textContent = text;
  tooltip.hidden = false;
  const at = target.getBoundingClientRect();
  const box = tooltip.getBoundingClientRect();
  const left = Math.min(Math.max(at.left + at.width / 2 - box.width / 2, 8), innerWidth - box.width - 8);
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${Math.max(at.top - box.height - 6, 8)}px`;
}
const hideTooltip = () => (tooltip.hidden = true);

// ---------------------------------------------------------------- pieces

const tile = (label, value, note) =>
  el(
    'div',
    { class: 'tile' },
    el('p', {}, label),
    el('p', { class: 'value' }, value),
    el('p', { class: 'note' }, note),
  );

const card = (title, note, ...content) =>
  el('section', { class: 'card' }, el('h3', {}, title), note ? el('p', { class: 'note' }, note) : null, ...content);

const nothing = (text) => el('p', { class: 'note' }, text);

/** `columns` are { title, isNumber, value(row) }. */
function table(columns, rows) {
  const cell = (tag, column, content) => el(tag, column.isNumber ? { class: 'num' } : {}, content);
  return el(
    'table',
    {},
    el('thead', {}, el('tr', {}, ...columns.map((c) => cell('th', c, c.title)))),
    el('tbody', {}, ...rows.map((row) => el('tr', {}, ...columns.map((c) => cell('td', c, String(c.value(row))))))),
  );
}

/** Labelled horizontal bars: { label, value, amount, hint }. With `whole`, each is a share of it. */
function bars(rows, whole) {
  const most = whole ?? Math.max(...rows.map((r) => r.value), 1);
  return el(
    'div',
    { class: 'bars' },
    ...rows.flatMap((r) => [
      el('span', {}, r.label),
      el(
        'div',
        {
          class: whole === undefined ? 'track' : 'track whole',
          onmouseenter: (e) => showTooltip(e.currentTarget, r.hint),
          onmouseleave: hideTooltip,
        },
        el('div', { class: r.value ? 'fill' : 'fill none', style: `width: ${(r.value / (most || 1)) * 100}%` }),
      ),
      el('span', { class: 'amount' }, r.amount),
    ]),
  );
}

/** A round number at or above n that halves to a whole number. */
function niceTop(n) {
  if (n <= 2) return 2;
  const size = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 6, 8, 10].map((step) => step * size).find((top) => top >= n && top % 2 === 0) ?? n;
}

/** One column per day, with a tooltip on each and the same numbers as a table. */
function dailyChart(title, note, days, valueOf, describe) {
  if (days.length === 0) return card(title, note, nothing('Nothing recorded yet.'));
  const [width, height, left, bottom, topGap] = [520, 190, 34, 24, 10];
  const plotHeight = height - bottom - topGap;
  const top = niceTop(Math.max(...days.map(valueOf)));
  const slot = (width - left) / days.length;
  const barWidth = Math.min(24, Math.max(slot - 2, 1));
  const y = (value) => topGap + plotHeight * (1 - value / top);
  const chart = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'group', 'aria-label': title });

  for (const tick of [0, top / 2, top]) {
    const stroke = tick === 0 ? 'var(--axis)' : 'var(--grid)';
    chart.append(svg('line', { x1: left, x2: width, y1: y(tick), y2: y(tick), stroke }));
    chart.append(svg('text', { x: left - 8, y: y(tick) + 4, 'text-anchor': 'end' }, number(tick)));
  }
  days.forEach((day, i) => {
    const x = left + slot * i;
    const text = `${shortDay(day.day)}: ${describe(valueOf(day))}`;
    const hit = svg('rect', {
      class: 'hit',
      x,
      y: topGap,
      width: slot,
      height: plotHeight,
      tabindex: 0,
      role: 'img',
      'aria-label': text,
    });
    hit.addEventListener('mouseenter', () => showTooltip(hit, text));
    hit.addEventListener('focus', () => showTooltip(hit, text));
    hit.addEventListener('mouseleave', hideTooltip);
    hit.addEventListener('blur', hideTooltip);
    chart.append(hit);
    const value = valueOf(day);
    if (value > 0) {
      const [barLeft, barTop, base] = [x + (slot - barWidth) / 2, y(value), y(0)];
      const r = Math.min(4, barWidth / 2, base - barTop);
      const path = `M${barLeft},${base}V${barTop + r}q0,${-r} ${r},${-r}h${barWidth - 2 * r}q${r},0 ${r},${r}V${base}Z`;
      chart.append(svg('path', { class: 'col', d: path, 'pointer-events': 'none' }));
    }
  });
  const last = days.length - 1;
  for (const i of new Set([0, Math.round(last / 2), last])) {
    const anchor = days.length < 8 ? 'middle' : i === 0 ? 'start' : i === last ? 'end' : 'middle';
    const x = left + slot * (anchor === 'start' ? i : anchor === 'end' ? i + 1 : i + 0.5);
    chart.append(svg('text', { x, y: height - 6, 'text-anchor': anchor }, shortDay(days[i].day)));
  }

  const columns = [
    { title: 'Day', value: (d) => shortDay(d.day) },
    { title, isNumber: true, value: (d) => number(valueOf(d)) },
  ];
  const asTable = el(
    'details',
    {},
    el('summary', {}, 'Show as a table'),
    el('div', { class: 'scroll' }, table(columns, [...days].reverse())),
  );
  return card(title, note, chart, asTable);
}

// ---------------------------------------------------------------- the page

const EVENTS = {
  unreadable: 'Result not recognized',
  'post-failed': 'Score didn’t save',
  'screenshot-failed': 'Screenshot didn’t upload',
  'load-failed': 'Groups didn’t load',
  'group-failed': 'Creating or joining a group',
  'sign-up-failed': 'Signing up',
  crashed: 'App error',
};
const ROUTES = { share: 'Android Share menu', paste: 'Copied and pasted', shortcut: 'iPhone Shortcut' };
const PLATFORMS = { iphone: 'iPhone or iPad', android: 'Android', other: 'Computer or other' };

function growth(s, days) {
  const change = s.active_7 - s.active_7_before;
  const versus = change === 0 ? 'same as' : `${number(Math.abs(change))} ${change > 0 ? 'more' : 'fewer'} than`;
  return el(
    'div',
    { class: 'tiles' },
    tile('Active in the last 7 days', number(s.active_7), `${versus} the 7 days before`),
    tile('Active today', number(s.active_today), `${number(s.active_30)} in the last 30 days`),
    tile('Total users', number(s.users), `${number(s.new_users)} new in the last ${days} days`),
    tile('Active groups', number(s.active_groups), `of ${number(s.groups)}, with 2 or more people active this week`),
  );
}

function comingBack(s, tracked) {
  const o = s.opens_per_person;
  const personDays = o.once + o.twice + o.three_to_five + o.more;
  const bucket = (label, value) => ({
    label,
    value,
    amount: percent(value, personDays),
    hint: `${number(value)} of ${plural(personDays, 'daily visit')}`,
  });
  const returned = s.retention.map((r) => ({
    label: `${plural(r.after_days, 'day')} or more later`,
    value: r.joined ? r.came_back / r.joined : 0,
    amount: r.joined ? percent(r.came_back, r.joined) : 'Too early',
    hint: r.joined
      ? `${number(r.came_back)} of ${plural(r.joined, 'person', 'people')} who joined long enough ago`
      : 'Nobody joined long enough ago yet',
  }));
  const opens = (n) => plural(n, 'open');
  return el(
    'div',
    { class: 'cards' },
    dailyChart(
      'People active',
      'Posted a score or opened the app that day',
      s.daily,
      (d) => d.active,
      (n) => `${plural(n, 'person', 'people')} active`,
    ),
    dailyChart('App opens', 'Coming back within 5 minutes counts as the same open', tracked, (d) => d.opens, opens),
    card(
      'How many times a day people check',
      personDays ? `${o.average} opens on average, on days someone opens the app` : null,
      personDays
        ? bars(
            [
              bucket('Once', o.once),
              bucket('Twice', o.twice),
              bucket('3 to 5 times', o.three_to_five),
              bucket('6 or more', o.more),
            ],
            personDays,
          )
        : nothing('No opens recorded yet.'),
    ),
    card('Still active after joining', 'Of everyone who joined long enough ago, since launch', bars(returned, 1)),
  );
}

function gettingStarted(s) {
  const step = (label, value) => ({
    label,
    value,
    amount: percent(value, s.users),
    hint: `${number(value)} of ${plural(s.users, 'user')}`,
  });
  return el(
    'div',
    { class: 'cards' },
    card(
      'First steps',
      'Share of all users, since launch',
      bars(
        [
          step('Signed up', s.users),
          step('In a group', s.first_steps.in_group),
          step('Posted a score', s.first_steps.posted),
          step('Posted on 2 or more days', s.first_steps.posted_two_days),
        ],
        s.users,
      ),
    ),
    dailyChart(
      'New users',
      null,
      s.daily,
      (d) => d.signups,
      (n) => plural(n, 'new user'),
    ),
  );
}

function whatTheyUse(s) {
  const routes = Object.entries(ROUTES).map(([route, label]) => {
    const value = Number(s.routes[route] ?? 0);
    return { label, value, amount: number(value), hint: plural(value, 'score') };
  });
  const gameRows = s.games.map((g) => ({
    label: g.name,
    value: g.posts,
    amount: number(g.posts),
    hint: `${plural(g.posts, 'score')} from ${plural(g.people, 'person', 'people')}`,
  }));
  return el(
    'div',
    { class: 'cards' },
    dailyChart(
      'Scores posted',
      null,
      s.daily,
      (d) => d.posts,
      (n) => plural(n, 'score'),
    ),
    card('Scores by game', null, gameRows.length ? bars(gameRows) : nothing('No scores in this period.')),
    card(
      'How scores get posted',
      null,
      sum(routes.map((r) => r.value)) ? bars(routes) : nothing('Nothing recorded yet.'),
    ),
  );
}

function isItWorking(s, tracked) {
  const failedPosts = sum(
    s.failures.filter((f) => f.event === 'unreadable' || f.event === 'post-failed').map((f) => f.total),
  );
  const tries = failedPosts + sum(Object.values(s.routes));
  const columns = [
    { title: 'What failed', value: (f) => EVENTS[f.event] ?? f.event },
    { title: 'Game', value: (f) => f.game ?? 'Not known' },
    { title: 'Posting from', value: (f) => ROUTES[f.route] ?? '' },
    { title: 'Device', value: (f) => PLATFORMS[f.platform] ?? f.platform },
    { title: 'Last seen', value: (f) => shortDay(f.last_day) },
    { title: 'Times', isNumber: true, value: (f) => number(f.total) },
  ];
  const where = card(
    'Where it fails',
    'The app never records who a failure happened to',
    s.failures.length ? table(columns, s.failures) : nothing('No failures recorded in this period.'),
  );
  where.classList.add('wide');
  return el(
    'div',
    { class: 'cards' },
    card(
      'Posting attempts that failed',
      'The result wasn’t recognized, or the score didn’t save',
      tries
        ? bars(
            [
              {
                label: 'Failed',
                value: failedPosts,
                amount: percent(failedPosts, tries),
                hint: `${number(failedPosts)} of ${plural(tries, 'attempt')}`,
              },
            ],
            tries,
          )
        : nothing('Nothing recorded yet.'),
    ),
    dailyChart(
      'Failures',
      'All kinds',
      tracked,
      (d) => d.failures,
      (n) => plural(n, 'failure'),
    ),
    where,
  );
}

function draw(days) {
  const s = statsByRange[days];
  // Before counting began, opens and failures are unknown, not zero.
  const tracked = s.tracking_since ? s.daily.filter((d) => d.day >= s.tracking_since) : [];
  const updated = new Date(madeAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
  const since = s.tracking_since
    ? `Opens, failures and ways of posting are counted from ${shortDay(s.tracking_since)}.`
    : 'Opens, failures and ways of posting aren’t being counted yet. They start once the app update is live.';
  const section = (title, content) => [el('h2', {}, title), content];
  hideTooltip();
  root.replaceChildren(
    el(
      'header',
      { class: 'top' },
      el(
        'div',
        {},
        el('h1', {}, 'Brag Board dashboard'),
        el('p', { class: 'note' }, `Updated ${updated}. Open it again for the latest. ${since}`),
      ),
      el(
        'div',
        { class: 'ranges', role: 'group', 'aria-label': 'Period' },
        ...Object.keys(statsByRange).map((range) =>
          el(
            'button',
            { type: 'button', 'aria-pressed': String(Number(range) === days), onclick: () => draw(Number(range)) },
            `${range} days`,
          ),
        ),
      ),
    ),
    ...section('Is it growing?', growth(s, days)),
    ...section('Do people come back?', comingBack(s, tracked)),
    ...section('Do new people get going?', gettingStarted(s)),
    ...section('What do they use?', whatTheyUse(s)),
    ...section('Is it working?', isItWorking(s, tracked)),
  );
}

draw(30);
