import {consistencyLeaders, printSection, summarizeTrends} from './trends.mjs?v=sky261215';
import {compare, extractRows, findWorkbookWinner, matchLabels, statuses} from './report.mjs?v=4';
import {archiveUrl, monthlyExports, monthTimeline, sharePointArchive} from './history.mjs?v=2';

const parserUrl = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';
const number = new Intl.NumberFormat('en-US');
const text = (tag, value, className) => {
  const element = document.createElement(tag);
  if (value !== undefined) element.textContent = value;
  if (className) element.className = className;
  return element;
};

function renderTable(headers, rows, mark = () => false, footer) {
  const container = text('div', undefined, 'kb-table-scroll');
  const table = text('table');
  const head = table.createTHead().insertRow();
  for (const label of headers) {
    const cell = text('th', label);
    cell.scope = 'col';
    head.append(cell);
  }
  const addRow = (section, values, winner = false) => {
    const row = section.insertRow();
    for (const [index, value] of values.entries()) {
      const cell = text(index === 0 ? 'th' : 'td');
      if (value?.nodeType === 1) cell.append(value);
      else cell.textContent = value ?? '';
      if (index === 0) cell.scope = 'row';
      if (winner && index === values.length - 1) cell.className = 'kb-winner';
      row.append(cell);
    }
  };
  const body = table.createTBody();
  rows.forEach((row, index) => addRow(body, row, mark(index)));
  if (footer) addRow(table.createTFoot(), footer);
  container.append(table);
  return container;
}

const duration = value => {
  if (value.seconds === null) return '—';
  const minutes = Math.floor(value.seconds / 60);
  return minutes + 'm ' + String(value.seconds % 60).padStart(2, '0') + 's';
};

async function readWorkbook(file, library) {
  if (!/\.(xlsx|csv)$/i.test(file.name)) throw Error('Choose an .xlsx or .csv export.');
  if (file.size > 25 * 1024 * 1024) throw Error('Choose a file no larger than 25 MB.');
  const csv = /\.csv$/i.test(file.name);
  const workbook = library.read(csv ? await file.text() : await file.arrayBuffer(), {type: csv ? 'string' : 'array', raw: true});
  const sheets = workbook.SheetNames.map(name => [name, library.utils.sheet_to_json(workbook.Sheets[name], {header: 1, raw: true, blankrows: true})]);
  return sheets;
}

async function readUpload(file, type, library) {
  const sheets = await readWorkbook(file, library);
  return extractRows(sheets, type);
}

function renderSummary(report, summary, winnersOnly) {
  const statusesUsed = statuses.filter(status => status !== 'Unknown' || report.summary.Unknown);
  const headings = ['Location', ...statusesUsed, 'Grand Total'];
  const cells = (row, label) => [label, ...statusesUsed.map(status => row[status]), row.total];
  const rows = report.locations.filter(row => !winnersOnly || row.winner);
  if (!rows.length) {
    summary.replaceChildren(text('p', 'No locations have reached 100% completion.'));
    return;
  }
  summary.replaceChildren(renderTable(headings, rows.map(row => cells(row, row.location)),
    index => rows[index].winner, winnersOnly ? undefined : cells(report.summary, 'Grand Total')));
}

function renderReport(output, report, files, label, historical = false) {
  const reportTitle = text('h2', label || 'KnowBe4 Training Report');
  const sources = text('p', '', 'kb-sources');sources.hidden=true;
  const metrics = text('div', undefined, 'kb-metrics');
  const data = [
    ['Completed', report.summary.Completed], ['In progress', report.summary['In Progress']],
    ['Not started', report.summary['Not Started']], ['Campaign total', report.summary.total],
    ['Average for completed training', duration(report.completedAverage), report.completedAverage.count],
    ['Average for both trainings', duration(report.bothAverage), report.bothAverage.count]
  ];
  for (const [title, value, count] of data) {
    const item = text('div');
    item.append(text('span', title), text('strong', typeof value === 'number' ? number.format(value) : value));
    if (count !== undefined) item.append(text('small', count ? number.format(count) + ' employees with recorded time' : 'No recorded times'));
    metrics.append(item);
  }
  const summary = text('div');
  const summarySection = text('section', undefined, 'kb-card');
  const toolbar = text('div', undefined, 'kb-controls kb-no-print');
  const toggle = text('button', 'Show winners only');
  toggle.type = 'button';
  toggle.setAttribute('aria-pressed', 'false');
  const print = text('button', 'Print report', 'primary');
  print.type = 'button';
  let winnersOnly = false;
  toggle.onclick = () => {
    winnersOnly = !winnersOnly;
    toggle.textContent = winnersOnly ? 'Show all locations' : 'Show winners only';
    toggle.setAttribute('aria-pressed', String(winnersOnly));
    renderSummary(report, summary, winnersOnly);
  };
  print.onclick = () => {
    renderSummary(report, summary, false);
    try { window.print(); } finally { renderSummary(report, summary, winnersOnly); }
  };
  toolbar.append(toggle, print);
  const count = report.locations.filter(row => row.winner).length;
  summarySection.append(text('h3', 'Location completion'),
    text('p', count + ' locations at 100% completion. Yellow highlights locations where everyone listed in this campaign completed training.'),
    toolbar, summary);
  renderSummary(report, summary, false);

  if (historical) {
    const employees = text('section', undefined, 'kb-card kb-no-print');
    const filter = text('select');
    filter.setAttribute('aria-label', 'Filter archived training status');
    for (const status of ['', ...statuses]) filter.add(new Option(status || 'All statuses', status));
    const search = text('input');
    search.type = 'search';
    search.placeholder = 'Search archived employees';
    search.setAttribute('aria-label', search.placeholder);
    const actions = text('div', undefined, 'kb-controls');
    const results = text('div');
    const draw = () => {
      const query = search.value.trim().toLowerCase();
      const people = report.comparison.filter(row => (!filter.value || filter.value === row.status) &&
        [row.name, row.campaignEmail, row.title, row.location].some(value => value.toLowerCase().includes(query)));
      results.replaceChildren(renderTable(
        ['Employee', 'Training status', 'Location', 'Job title', 'Campaign email'],
        people.map(row => [row.name, row.status, row.location, row.title, row.campaignEmail])
      ));
    };
    search.oninput = filter.onchange = draw;
    actions.append(filter, search);
    employees.append(text('h3', 'Employees in this export'), actions, results);
    draw();
    output.replaceChildren(reportTitle, sources, metrics, summarySection, employees);
    return;
  }

  const comparison = text('section', undefined, 'kb-card kb-no-print');
  const controls = text('div', undefined, 'kb-controls');
  const filter = text('select');
  filter.setAttribute('aria-label', 'Filter by match result');
  for (const [value, label] of [
    ['', 'All employees'], ['review', 'Needs review'], ['matched', 'On both lists'],
    ['active', 'Active List only'], ['campaign', 'Campaign only']
  ]) filter.add(new Option(label, value));
  const search = text('input');
  search.type = 'search';
  search.placeholder = 'Search by name, email, role, or location';
  search.setAttribute('aria-label', 'Search name comparison');
  const resultCount = text('p');
  resultCount.setAttribute('role', 'status');
  const grid = text('div');
  const draw = () => {
    const terms = search.value.toLowerCase().split(/[\s,]+/).filter(Boolean);
    const matches = row => {
      if (filter.value === 'review') return Boolean(row.review) || row.method === 'campaign';
      if (filter.value === 'matched') return row.method === 'email' || row.method === 'name';
      return !filter.value || row.method === filter.value;
    };
    const rows = report.comparison.filter(row => matches(row) &&
      terms.every(term => [row.name, row.activeName, row.campaignEmail, row.activeEmail, row.title, row.location]
        .some(value => value.toLowerCase().includes(term))));
    resultCount.textContent = number.format(rows.length) + ' rows';
    grid.replaceChildren(rows.length ? renderTable(
      ['Campaign name', 'Active List payroll name', 'Training status', 'Job title', 'Location', 'Campaign email', 'Active List email', 'Match result', 'Review'],
      rows.map(row => [row.name, row.activeName, row.status, row.title, row.location, row.campaignEmail, row.activeEmail, matchLabels[row.method], row.review])
    ) : text('p', 'No employees match these filters.'));
  };
  filter.onchange = search.oninput = draw;
  draw();
  controls.append(filter, search);
  comparison.append(text('h3', 'Name comparison'),
    text('p', report.activeTotal + ' active roster entries · ' + report.matched + ' on both lists · ' +
      report.activeOnly + ' Active List only · ' + report.campaignOnly + ' campaign only'),
    controls, resultCount, grid);
  const roles = text('section', undefined, 'kb-card');
  roles.append(text('h3', 'Active List only by job title'),
    text('p', 'These Active List employees have no match in this campaign export.'),
    report.roles.length ? renderTable(['Job title', 'Employees'], report.roles, undefined, ['Total', report.activeOnly])
      : text('p', 'Every Active List entry has a campaign match.'));
  output.replaceChildren(reportTitle, sources, metrics, summarySection, roles, comparison);
}

const monthLabel = new Intl.DateTimeFormat('en-US', {year: 'numeric', month: 'long', timeZone: 'UTC'});
const labelMonth = key => monthLabel.format(new Date(key + '-01T00:00:00Z'));

function monthlyReport(sheets) {
  const campaign = extractRows(sheets, 'campaign');
  let roster = null;
  const embedded = sheets.filter(([name]) => /^active[ _-]+list/i.test(name));
  if (embedded.length) roster = extractRows(embedded, 'active');
  return {report: compare(roster, campaign), hasRoster: Boolean(roster), winner: findWorkbookWinner(sheets)};
}

const summaryCache = new Map();
const overviewCache = new Map();
const recentMonths = new Map();
window.addEventListener('triton-session-ended', () => {
  overviewCache.clear();
  recentMonths.clear();
});

function currentMonth() {
  const parts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: '2-digit', timeZone: 'America/New_York'
  }).formatToParts(new Date());
  return ['year', 'month'].map(type => parts.find(part => part.type === type).value).join('-');
}
const emptyCounts = {Completed: 0, 'In Progress': 0, 'Not Started': 0, total: 0};
const saveKey = file => [file.id, file.name, file.lastModifiedDateTime, file.size].join('|');

const metricFields = [
  ['Completed', 'Completed', 'completed'], ['In progress', 'In Progress', 'in-progress'],
  ['Not started', 'Not Started', 'not-started'], ['Total', 'total', 'total']
];

function overviewMetrics(counts) {
  const stats = text('div', undefined, 'kb-metrics kb-overview-metrics');
  for (const [label, field, tone] of metricFields) {
    const tile = text('div', undefined, 'kb-metric-' + tone);
    tile.append(text('span', label), text('strong', counts ? number.format(counts[field]) : '…'));
    stats.append(tile);
  }
  if (counts?.Unknown) stats.append(text('p', counts.Unknown + ' with an unknown status.'));
  return stats;
}

const rateLabel = (completed, total) => total
  ? new Intl.NumberFormat('en-US', {style: 'percent', maximumFractionDigits: 1}).format(completed / total)
  : '—';

function locationPerformance(report) {
  const company = report.summary;
  return report.locations.filter(location => location.total && location.location !== 'Location unavailable')
    .map(location => ({...location, comparison: Math.sign(location.Completed * company.total - company.Completed * location.total)}))
    .sort((a, b) => a.Completed / a.total - b.Completed / b.total || a.location.localeCompare(b.location));
}

function performanceTable(locations) {
  return renderTable(['Location', 'Completed', 'In progress', 'Not started', 'Total', 'Completion', 'Company comparison'],
    locations.map(location => {
      const [symbol, label, tone] = location.comparison > 0 ? ['↑', 'Above', 'above']
        : location.comparison < 0 ? ['↓', 'Below', 'below'] : ['→', 'At rate', 'even'];
      const indicator = text('span', undefined, 'kb-direction kb-direction-' + tone);
      const arrow = text('span', symbol);
      arrow.setAttribute('aria-hidden', 'true');
      indicator.append(arrow, text('span', label));
      return [location.location, location.Completed, location['In Progress'], location['Not Started'],
        location.total, rateLabel(location.Completed, location.total), indicator];
    }));
}

function locationChart(locations) {
  const chart = text('div', undefined, 'kb-location-chart');
  const maxPerGroup = Math.min(5, Math.ceil(locations.length / 2));
  const top = locations.slice(-maxPerGroup).reverse();
  const bottom = locations.slice(0, Math.min(5, locations.length - top.length));
  for (const [label, rows, tone] of [['Highest completion', top, 'high'], ['Lowest completion', bottom, 'low']]) {
    if (!rows.length) continue;
    const group = text('section');
    group.append(text('h3', label));
    for (const location of rows) {
      const line = text('div', undefined, 'kb-location-chart-row');
      const name = text('span', location.location);
      const bar = text('progress', undefined, 'kb-location-bar-' + tone);
      bar.max = location.total;
      bar.value = location.Completed;
      bar.setAttribute('aria-label', location.location + ' completion');
      line.append(name, bar, text('strong', rateLabel(location.Completed, location.total)));
      group.append(line);
    }
    chart.append(group);
  }
  return chart;
}

const printLogo = new URL('./knowbe4-logo.webp', import.meta.url).href;

function sectionPrintButton(label, title, subtitle, build) {
  const button = text('button', 'Print', 'kb-section-print kb-no-print');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.onclick = async () => {
    button.disabled = true;
    try {
      await printSection(title, typeof subtitle === 'function' ? subtitle() : subtitle, build(), printLogo);
    } catch {
      button.textContent = 'Retry print';
    } finally {
      button.disabled = false;
    }
  };
  return button;
}

function sectionHeading(title, print, marker) {
  const heading = text('div', undefined, 'kb-section-banner kb-section-heading');
  const label = text('h2', title);
  if (marker) {
    const glyph = text('span', marker);
    glyph.setAttribute('aria-hidden', 'true');
    label.prepend(glyph);
  }
  heading.append(label, print);
  return heading;
}

function printOverview(entry, winners) {
  const {report, winner} = entry.detail;
  const page = text('article');
  page.append(overviewMetrics(report.summary));
  const completion = rateLabel(report.summary.Completed, report.summary.total);
  page.append(text('p', 'Company completion ' + completion + ' · ' + winners.length + ' at 100%', 'kb-print-completion'));
  const winnerBlock = text('section', undefined, 'kb-print-winners');
  const individual = text('div');
  individual.append(text('h2', 'Individual winner'), text('strong', winner || 'No winner recorded'));
  const location = text('div');
  location.append(text('h2', 'Location winners'));
  if (winners.length) {
    const list = text('ul');
    for (const row of winners) list.append(text('li', row.location + ' (' + row.Completed + '/' + row.total + ')'));
    location.append(list);
  } else location.append(text('p', 'No locations reached 100%.'));
  winnerBlock.append(individual, location);
  page.append(winnerBlock);
  const date = entry.file?.lastModifiedDateTime;
  if (date) {
    const updated = new Date(date);
    if (!Number.isNaN(updated.valueOf())) {
      page.append(text('p', 'Updated ' +
        new Intl.DateTimeFormat('en-US', {dateStyle:'medium',timeZone:'America/New_York'}).format(updated), 'kb-print-source'));
    }
  }
  return page;
}

function whenNear(element, callback) {
  if (typeof IntersectionObserver === 'undefined') {
    const timer = setTimeout(() => { if (element.isConnected) callback(); }, 0);
    return () => clearTimeout(timer);
  }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    if (element.isConnected) callback();
  }, {rootMargin: '160px'});
  observer.observe(element);
  return () => observer.disconnect();
}

const overviewObservers = new WeakMap();

function monthOverview(output, entry) {
  overviewObservers.get(output)?.();
  const counts = entry.detail?.report.summary ?? entry.counts ?? (!entry.file && !entry.checking ? emptyCounts : null);
  const banner = text('header', undefined, 'kb-month-banner');
  const heading = text('h2', labelMonth(entry.key) + ' overview');
  banner.append(heading);
  if (entry.detail) {
    const locations = entry.detail.report.locations.filter(location => location.winner).length;
    const rate = rateLabel(counts.Completed, counts.total);
    const reportDate = entry.day ? ' · Export ' + new Intl.DateTimeFormat('en-US', {
      month: 'short', day: 'numeric', timeZone: 'UTC'
    }).format(entry.day) : '';
    banner.append(text('p', rate + ' complete · ' + locations +
      (locations === 1 ? ' location at 100%' : ' locations at 100%') + reportDate));
  }
  const stats = overviewMetrics(counts);
  if (!entry.detail) {
    const message = entry.error || (entry.checking ? (entry.counts ? 'Last checked totals. Checking SharePoint for updates…' : 'Checking SharePoint for the latest report…')
      : !entry.file ? 'No SharePoint workbook is available for this month.' : 'Loading winners and roster details…');
    if (entry.error || (!entry.checking && !entry.file)) {
      output.replaceChildren(banner, stats, text('p', message));
      return;
    }
    const loading = text('div', undefined, 'kb-loading-overview');
    const bar = text('div', undefined, 'kb-loading-bar');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', 'Loading the KnowBe4 overview');
    const label = text('p', message, 'kb-loading-message');
    label.setAttribute('role', 'status');
    loading.append(label, bar);
    output.replaceChildren(banner, stats, loading);
    return;
  }
  const {report, hasRoster, winner} = entry.detail;
  const spotlight = text('div', undefined, 'kb-spotlight');
  const drawing = text('section', undefined, 'kb-card kb-award kb-award-individual');
  drawing.append(text('h3', 'Individual'));
  drawing.append(winner ? text('strong', winner, 'kb-winner-name') : text('p', 'No individual winner entered in the workbook.'));
  const pizza = text('section', undefined, 'kb-card kb-award kb-award-location');
  pizza.append(text('h3', 'Location'));
  const winners = report.locations.filter(location => location.winner);
  if (winners.length) {
    const list = text('ul', undefined, 'kb-location-winners');
    for (const location of winners) {
      const item = text('li');
      item.append(text('strong', location.location), text('span', location.Completed + ' / ' + location.total));
      list.append(item);
    }
    pizza.append(list);
  } else pizza.append(text('p', 'No locations reached 100% completion.'));
  spotlight.append(drawing, pizza);
  const deltas = text('section', undefined, 'kb-deltas');
  const period = labelMonth(entry.key) + ' · Triton Stone Group';
  let focusRows;
  const getFocus = () => focusRows ??= report.comparison.filter(row => row.method === 'campaign' || row.method === 'name')
    .sort((a, b) => Number(b.method === 'name') - Number(a.method === 'name') || a.name.localeCompare(b.name));
  const review = row => row.method === 'campaign' ? row.review || 'Campaign only — review' : row.review;
  const addDeltas = (container, withEmail) => {
    if (!hasRoster) {
      container.append(text('p', 'This workbook has no Active List for a same-month roster comparison.'));
      return;
    }
    const focus = getFocus();
    if (!focus.length) {
      container.append(text('p', 'No roster differences requiring review.'));
      return;
    }
    const headers = ['Campaign name', 'Active List name', 'Training status'];
    if (withEmail) headers.push('Campaign email', 'Active List email');
    container.append(renderTable([...headers, 'Review'], focus.map(row => {
      const cells = [row.name, row.activeName, row.status];
      if (withEmail) cells.push(row.campaignEmail, row.activeEmail);
      return [...cells, review(row)];
    })));
  };
  const deltasPrint = sectionPrintButton('Print overview and roster deltas', 'Security training overview', period, () => {
    const sheet = printOverview(entry, winners);
    sheet.append(text('h2', 'Roster deltas'));
    addDeltas(sheet, false);
    return sheet;
  });
  const deltasBody = text('div', undefined, 'kb-card kb-deltas-body');
  deltas.append(sectionHeading('Roster deltas', deltasPrint, 'Δ'), deltasBody);
  const awards = text('section', undefined, 'kb-awards');
  awards.append(text('h2', 'Campaign winners', 'kb-section-banner kb-awards-heading'), spotlight);
  let locations;
  const getLocations = () => locations ??= locationPerformance(report);
  const performance = text('section', undefined, 'kb-performance');
  const performancePrint = sectionPrintButton('Print location performance', 'Location performance', period, () => {
    const sheet = text('article');
    sheet.append(text('p', 'Company completion rate ' + rateLabel(report.summary.Completed, report.summary.total)));
    const rows = getLocations();
    if (rows.length) sheet.append(locationChart(rows), performanceTable(rows));
    else sheet.append(text('p', 'No location-level results are available.'));
    return sheet;
  });
  const performanceBody = text('div', undefined, 'kb-card');
  performance.append(sectionHeading('Location performance', performancePrint), performanceBody);
  deltasBody.append(text('p', 'Loading roster deltas when you scroll here…'));
  performanceBody.append(text('p', 'Loading location results when you scroll here…'));
  output.replaceChildren(banner, stats, awards, deltas, performance);

  const stopDeltas = whenNear(deltas, () => {
    deltasBody.replaceChildren();
    addDeltas(deltasBody, true);
  });
  const stopPerformance = whenNear(performance, () => {
    performanceBody.replaceChildren(text('p', 'Compared with the company completion rate of ' +
      rateLabel(report.summary.Completed, report.summary.total) + ' for this month.'));
    const rows = getLocations();
    if (rows.length) {
      const split = text('div', undefined, 'kb-location-layout');
      split.append(performanceTable(rows), locationChart(rows));
      performanceBody.append(split);
    } else performanceBody.append(text('p', 'No location-level results are available.'));
  });
  overviewObservers.set(output, () => { stopDeltas(); stopPerformance(); });
}

const shortMonth = new Intl.DateTimeFormat('en-US', {month: 'short', year: '2-digit', timeZone: 'UTC'});
const shortPeriod = key => shortMonth.format(new Date(key + '-01T00:00:00Z'));

function historyRange(timeline) {
  return timeline.length ? labelMonth(timeline.at(-1).key) + ' – ' + labelMonth(timeline[0].key) : 'Triton Stone Group';
}

function trendContent(timeline, metric) {
  const {monthly, seasonal} = summarizeTrends(timeline);
  const body = text('div', undefined, 'kb-trend-content');
  const numeric = monthly.filter(row => row.rate !== null);
  if (!numeric.length) {
    body.append(text('p', 'No readable campaign totals are available yet.'));
    return body;
  }
  const counts = metric === 'count';
  const metricValue = row => counts ? row.completed : row.rate;
  const describe = row => counts ? number.format(row.completed) + ' completed' : rateLabel(row.completed, row.total);
  const best = numeric.reduce((top, row) => metricValue(row) >= metricValue(top) ? row : top);
  body.append(text('p', 'Peak ' + (counts ? 'completed count' : 'completion rate') + ' · ' +
    labelMonth(best.key) + ' · ' + describe(best), 'kb-trend-peak'));
  const scroll = text('div', undefined, 'kb-trend-scroll');
  const chart = text('div', undefined, 'kb-trend-chart');
  chart.setAttribute('role', 'list');
  chart.setAttribute('aria-label', counts ? 'Completed entries by month' : 'Completion rate by month');
  const max = counts ? Math.max(1, ...numeric.map(metricValue)) : 1;
  for (const row of monthly) {
    const column = text('div', undefined, 'kb-trend-column');
    column.setAttribute('role', 'listitem');
    column.setAttribute('aria-label', labelMonth(row.key) + ', ' + (row.rate === null ? row.status : describe(row)));
    const value = text('span', row.rate === null ? '—' : counts ? number.format(row.completed) : rateLabel(row.completed, row.total), 'kb-trend-value');
    const track = text('span', undefined, 'kb-trend-track');
    if (row.rate !== null) {
      const bar = text('span', undefined, row === best ? 'kb-trend-bar kb-trend-bar-peak' : 'kb-trend-bar');
      bar.style.height = (metricValue(row) * 100 / max) + '%';
      track.append(bar);
    } else track.classList.add('kb-trend-gap');
    column.append(value, track, text('small', shortPeriod(row.key)));
    chart.append(column);
  }
  scroll.append(chart);
  body.append(scroll, text('h3', 'Completion by season'));
  const seasonCards = text('div', undefined, 'kb-season-cards');
  for (const season of seasonal) {
    const tile = text('div');
    tile.append(text('strong', season.name), text('span', rateLabel(season.completed, season.total)),
      text('small', season.months ? number.format(season.completed) + ' of ' + number.format(season.total) +
        ' · ' + season.months + (season.months === 1 ? ' month' : ' months') : 'No reported months'));
    seasonCards.append(tile);
  }
  body.append(seasonCards, text('p', 'Season rates use completed entries divided by total entries across reported months. Gaps are excluded. Each export is a snapshot, so these figures show campaign results by report month.', 'kb-trend-note'));
  body.append(text('h3', 'Never Missed a Beat'));
  const available = timeline.filter(row => row.file && Array.isArray(row.locationCounts)).length;
  const outstanding = timeline.some(row => row.file && !row.locationCounts && !row.error);
  if (outstanding) {
    body.append(text('p', 'Checking archived location results…', 'kb-trend-note'));
    return body;
  }
  const leaders = consistencyLeaders(timeline);
  body.append(text('p', 'Locations at 100% every month they appeared, with at least two reported months. Coverage is shown against ' +
    available + ' archived ' + (available === 1 ? 'report' : 'reports') + '.', 'kb-trend-note'));
  if (leaders.length) body.append(renderTable(['Location', 'Perfect months', 'Archive coverage', 'Assignments'],
    leaders.map(row => [row.location, row.perfect + ' / ' + row.reported, row.reported + ' / ' + available, number.format(row.assigned)])));
  else body.append(text('p', 'No locations meet that standard in the available reports.'));
  return body;
}

function mountHistory(panel, signal, getToken, cacheScope) {
  const card = text('section', undefined, 'kb-card kb-no-print');
  const controls = text('div', undefined, 'kb-controls');
  const refresh = text('button', 'Retry loading history');
  refresh.hidden = true;
  const connect = text('button', 'Connect', 'primary');
  const source = text('a', undefined, 'kb-sharepoint-link');
  source.title = 'Open SharePoint folder';
  source.setAttribute('aria-label', source.title);
  const folder = text('span', undefined, 'kb-sharepoint-folder');
  folder.setAttribute('aria-hidden', 'true');
  source.append(folder);
  source.href = archiveUrl.href;
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  connect.hidden = true;
  controls.append(refresh, connect);
  const status = text('p', '', 'kb-progress');
  status.setAttribute('role', 'status');
  const table = text('div', undefined, 'kb-table-scroll');
  table.hidden = true;
  const output = text('div', undefined, 'kb-output');
  let stopHistory;
  signal.addEventListener('abort', () => {
    overviewObservers.get(output)?.();
    stopHistory?.();
  }, {once: true});
  const period = text('div', undefined, 'kb-period kb-no-print');
  const monthSelect = text('select');
  const yearSelect = text('select');
  for (const [label, select] of [['Month', monthSelect], ['Year', yearSelect]]) {
    const field = text('label');
    select.setAttribute('aria-label', label);
    select.disabled = true;
    select.append(new Option('Loading…', ''));
    field.append(text('span', label), select);
    period.append(field);
  }
  
  card.setAttribute('aria-label', 'Monthly history');
  const trend = text('section', undefined, 'kb-trends kb-no-print');
  const chartBody = text('div', undefined, 'kb-card');
  const chartControls = text('div', undefined, 'kb-controls');
  const metric = text('select');
  metric.setAttribute('aria-label', 'Trend measure');
  metric.append(new Option('Completion rate', 'rate'), new Option('Completed count', 'count'));
  chartControls.append(metric);
  const chartContent = text('div');
  chartBody.append(chartControls, chartContent);
  const chartPrint = sectionPrintButton('Print completion trends', 'Completion trends', () => historyRange(timeline),
    () => trendContent(timeline, metric.value));
  trend.append(sectionHeading('Completion trends', chartPrint), chartBody);
  const historyPrint = sectionPrintButton('Print monthly history', 'Monthly history', () => historyRange(timeline), () =>
    renderTable(['Month', 'Completed', 'In progress', 'Not started', 'Total', 'Completion', 'Source status'], timeline.map(entry => {
      const totals = entry.counts;
      return [labelMonth(entry.key), totals?.Completed ?? '—', totals?.['In Progress'] ?? '—', totals?.['Not Started'] ?? '—',
        totals?.total ?? '—', totals ? rateLabel(totals.Completed, totals.total) : '—',
        totals ? 'Reported' : !entry.file ? 'No export' : entry.error ? 'Unavailable' : 'Loading'];
    })));
  card.append(sectionHeading('Monthly history', historyPrint), controls, status, table);
  panel.append(period, output, trend, card);
  trend.hidden = true;
  historyPrint.disabled = true;
  const archive = sharePointArchive(signal, cacheScope);
  const key = 'triton.knowbe4.counts.v1.' + cacheScope;
  const previewKey = key + '.latest';
  const locationKey = key + '.locations';
  const locationCache = new Map();
  try {
    for (const [version, rows] of JSON.parse(sessionStorage.getItem(locationKey) || '[]')) locationCache.set(version, rows);
  } catch {}
  function cacheFromSession() {
    try { return new Map(JSON.parse(sessionStorage.getItem(key) || '[]')); }
    catch { return new Map(); }
  }
  if (!summaryCache.has(key)) summaryCache.set(key, cacheFromSession());
  const cache = summaryCache.get(key);
  let selected, token, library, timeline = [], overviewReady = false;
  const detailKey = file => cacheScope + '|' + saveKey(file);

  function drawTrend() {
    trend.hidden = false;
    chartContent.replaceChildren(trendContent(timeline, metric.value));
    chartPrint.disabled = !timeline.some(row => row.counts?.total > 0);
  }
  metric.onchange = drawTrend;

  function syncPeriod() {
    if (!selected) return;
    const year = selected.slice(0, 4);
    const yearOptions = [...new Set(timeline.map(entry => entry.key.slice(0, 4)))];
    const optionValues = select => [...select.options].map(option => option.value).join(',');
    if (optionValues(yearSelect) !== yearOptions.join(',')) {
      yearSelect.replaceChildren(...yearOptions.map(value => new Option(value, value)));
    }
    yearSelect.value = year;
    const months = timeline.filter(entry => entry.key.startsWith(year + '-'));
    if (optionValues(monthSelect) !== months.map(entry => entry.key.slice(5)).join(',')) {
      monthSelect.replaceChildren(...months.map(entry => new Option(labelMonth(entry.key).split(' ')[0], entry.key.slice(5))));
    }
    monthSelect.value = selected.slice(5);
    monthSelect.disabled = yearSelect.disabled = !overviewReady;
  }

  function choose(entry, scroll = false) {
    if (!entry || !overviewReady) return;
    if (entry.file) entry.detail ??= overviewCache.get(detailKey(entry.file));
    show(entry);
    if (scroll) period.scrollIntoView({block: 'start'});
    void fetchEntry(entry, true);
  }

  monthSelect.onchange = () => choose(timeline.find(entry => entry.key === yearSelect.value + '-' + monthSelect.value));
  yearSelect.onchange = () => {
    const months = timeline.filter(entry => entry.key.startsWith(yearSelect.value + '-'));
    choose(months.find(entry => entry.key.slice(5) === monthSelect.value) ||
      months.find(entry => entry.file) || months[0]);
  };

  function show(entry) {
    selected = entry.key;
    syncPeriod();
    monthOverview(output, entry);
    for (const control of table.querySelectorAll('button[data-month]')) {
      control.setAttribute('aria-pressed', String(control.dataset.month === selected));
    }
  }

  function draw() {
    const history = text('table', undefined, 'kb-history-table');
    const header = history.createTHead().insertRow();
    for (const label of ['Excel', 'Month', 'Completed', 'In Progress', 'Not Started', 'Total', 'Completion rate']) {
      const cell = text('th', label);
      cell.scope = 'col';
      header.append(cell);
    }
    const body = history.createTBody();
    for (const entry of timeline) {
      const row = body.insertRow();
      const label = labelMonth(entry.key);
      const original = text('td');
      const href = entry.file?.webUrl;
      const workbookLink = href && /^https:\/\/tritonstonela(?:-my)?\.sharepoint\.com\//i.test(href);
      if (false) {
        const icon = text(workbookLink ? 'a' : 'span', undefined, 'kb-excel-icon');
        const sheet = text('span', undefined, 'kb-excel-sheet');
        const badge = text('span', 'X', 'kb-excel-badge');
        sheet.setAttribute('aria-hidden', 'true');
        badge.setAttribute('aria-hidden', 'true');
        icon.append(sheet, badge);
        if (workbookLink) {
          icon.href = href;
          icon.target = '_blank';
          icon.rel = 'noopener noreferrer';
          icon.title = 'Open ' + label + ' workbook in Excel';
        } else {
          icon.classList.add('kb-excel-missing');
          icon.setAttribute('role', 'img');
          icon.title = 'No Excel workbook for ' + label;
          const mark = text('span', undefined, 'kb-excel-prohibited');
          mark.setAttribute('aria-hidden', 'true');
          icon.append(mark);
        }
        icon.setAttribute('aria-label', icon.title);
        original.append(icon);
      }
      row.append(original);
      const month = text('th');
      month.scope = 'row';
      const open = text('button', label);
      open.dataset.month = entry.key;
      open.setAttribute('aria-pressed', String(entry.key === selected));
      open.onclick = () => choose(entry, true);
      month.append(open);
      row.append(month);
      const totals = entry.counts ?? (!entry.file ? emptyCounts : null);
      if (!totals) {
        const detail = text('td', entry.error || 'Pending');
        detail.colSpan = 5;
        row.append(detail);
        continue;
      }
      for (const val of [totals.Completed, totals['In Progress'], totals['Not Started'], totals.total]) {
        row.append(text('td', number.format(val)));
      }
      const rate = totals.total ? Math.round(totals.Completed * 100 / totals.total) : 0;
      const cell = text('td');
      if (totals.total) {
        const progress = text('progress');
        progress.max = totals.total;
        progress.value = totals.Completed;
        progress.setAttribute('aria-label', label + ' completion');
        cell.append(progress);
      }
      cell.append(text('span', rate + '%'));
      row.append(cell);
    }
    table.replaceChildren(history);
  }

  async function fetchEntry(entry, detail = false) {
    if (!entry.file || entry.detail || (entry.counts && entry.locationCounts && !detail)) return;
    if (!entry.pending) {
      entry.pending = (async () => {
        try {
          if (entry.file.size > 25 * 1024 * 1024) throw Error('Workbook exceeds 25 MB.');
          const loading = selected === entry.key ? output.querySelector('.kb-loading-message') : null;
          if (loading) loading.textContent = 'Loading results…';
          const blob = await archive.download(entry.file, token);
          const file = new File([blob], entry.file.name);
          if (loading?.isConnected) loading.textContent = 'Preparing results…';
          const sheets = await readWorkbook(file, await library);
          signal.throwIfAborted();
          entry.detail = monthlyReport(sheets);
          entry.counts = entry.detail.report.summary;
          entry.locationCounts = locationPerformance(entry.detail.report).map(({location, Completed, total}) => ({location, Completed, total}));
          cache.set(saveKey(entry.file), entry.counts);
          locationCache.set(saveKey(entry.file), entry.locationCounts);
          entry.error = '';
        } catch (error) {
          entry.error = 'Training results unavailable.';
        }
      })();
    }
    await entry.pending;
    entry.pending = null;
    if (signal.aborted) return;
    if (detail && overviewReady && !table.hidden) draw();
    if (selected === entry.key) {
      if (entry.detail) {
        overviewCache.set(detailKey(entry.file), entry.detail);
        recentMonths.set(cacheScope, entry);
        if (overviewCache.size > 6) overviewCache.delete(overviewCache.keys().next().value);
      }
      show(entry);
    }
  }

  async function loadHistory(exports, initial) {
    table.hidden = false;
    draw();
    drawTrend();
    historyPrint.disabled = false;
    const pending = exports.filter(entry => !entry.locationCounts && entry !== initial);
    if (pending.length) status.textContent = 'Checking older months…';
    for (let i = 0; i < pending.length; i++) {
      await fetchEntry(pending[i]);
      if (signal.aborted) return;
      draw();
      drawTrend();
    }
    try {
      sessionStorage.setItem(key, JSON.stringify([...cache]));
      sessionStorage.setItem(locationKey, JSON.stringify([...locationCache]));
    } catch {}
    const loaded = exports.filter(entry => entry.counts).length;
    const missing = timeline.length - exports.length;
    const unavailable = exports.filter(entry => entry.error).length;
    status.textContent = loaded + ' monthly reports loaded' +
      (missing ? ' · ' + missing + ' months without an export' : '') +
      (unavailable ? ' · ' + unavailable + ' exports could not be read' : '') + '.';
  }

  async function load(interactive = false) {
    refresh.disabled = connect.disabled = true;
    refresh.hidden = true;
    connect.hidden = true;
    status.textContent = 'Loading training history…';
    table.hidden = true;
    trend.hidden = true;
    historyPrint.disabled = true;
    stopHistory?.();
    overviewReady = false;
    monthSelect.disabled = yearSelect.disabled = true;
    const current = currentMonth();
    const recent = recentMonths.get(cacheScope);
    const cached = timeline.find(entry => entry.key === selected && entry.detail) ||
      (recent?.key === current ? recent : undefined);
    let preview;
    try { preview = JSON.parse(sessionStorage.getItem(previewKey) || 'null'); } catch {}
    const previewMonth = selected || preview?.key || current;
    monthOverview(output, cached || {key: previewMonth, checking: true,
      counts: preview?.key === previewMonth ? preview.counts : undefined});
    try {
      library = import(parserUrl);
      void library.catch(() => {});
      token = await getToken(interactive);
      const files = await archive.list(token);
      const exports = monthlyExports(files);
      if (!exports.length) {
        table.replaceChildren();
        monthOverview(output, {key: current});
        status.textContent = 'No dated KnowBe4 campaign exports were found.';
        return;
      }
      timeline = monthTimeline(exports);
      const validKeys = new Set(exports.map(entry => saveKey(entry.file)));
      for (const version of cache.keys()) if (!validKeys.has(version)) cache.delete(version);
      for (const version of locationCache.keys()) if (!validKeys.has(version)) locationCache.delete(version);
      for (const entry of exports) {
        entry.counts = cache.get(saveKey(entry.file));
        entry.locationCounts = locationCache.get(saveKey(entry.file));
      }
      const selectedWasSet = Boolean(selected);
      const initial = timeline.find(entry => entry.key === selected) || exports.find(entry => entry.key <= current) || exports[0];
      if (initial.file) initial.detail = overviewCache.get(detailKey(initial.file));
      if (initial.detail && !initial.locationCounts) {
        initial.counts ??= initial.detail.report.summary;
        initial.locationCounts = locationPerformance(initial.detail.report).map(({location, Completed, total}) => ({location, Completed, total}));
        locationCache.set(saveKey(initial.file), initial.locationCounts);
      }
      show(initial);
      status.textContent = 'Loading the selected month…';
      await fetchEntry(initial, true);
      signal.throwIfAborted();

      overviewReady = true;
      syncPeriod();
      if (!initial.error && initial.counts && !selectedWasSet) {
        try { sessionStorage.setItem(previewKey, JSON.stringify({key: initial.key, counts: initial.counts})); } catch {}
      }
      try {
        sessionStorage.setItem(key, JSON.stringify([...cache]));
        sessionStorage.setItem(locationKey, JSON.stringify([...locationCache]));
      } catch {}
      drawTrend();
      status.textContent = 'Older exports load when you scroll to Completion trends.';
      stopHistory = whenNear(trend, () => { void loadHistory(exports, initial); });
    } catch (error) {
      if (signal.aborted) return;
      const needsAccess = error.name === 'InteractionRequiredAuthError' ||
        ['interaction_required', 'consent_required', 'login_required'].includes(error.errorCode);
      connect.hidden = !needsAccess;
      refresh.hidden = needsAccess;
      status.textContent = needsAccess ? 'Connect with your Triton Microsoft account to load the archive.' : 'Training results unavailable. Please try again.';
      if (!cached) monthOverview(output, {key: selected || current, checking: true, error: status.textContent});
    } finally {
      refresh.disabled = connect.disabled = false;
    }
  }
  refresh.onclick = () => load();
  connect.onclick = () => load(true);
  void load();
}

export function mountKnowBe4(view, signal, getToken, cacheScope = 'session') {
  const stylesheet = text('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('./report.css?v=sky261215', import.meta.url).href;
  document.head.append(stylesheet);
  signal.addEventListener('abort', () => stylesheet.remove(), {once: true});
  const root = text('div', undefined, 'kb-report');
  const form = text('form', undefined, 'kb-card kb-upload kb-no-print');
  const controls = text('div', undefined, 'kb-controls');
  function field(label, type) {
    const wrapper = text('label');
    const input = text('input');
    input.type = type;
    if (type === 'file') {
      input.accept = '.xlsx,.csv';
      input.required = true;
    } else {
      input.maxLength = 100;
      input.placeholder = 'Optional';
    }
    wrapper.append(text('span', label), input);
    controls.append(wrapper);
    return input;
  }
  const active = field('Active List', 'file');
  const campaign = field('Training Status by Campaign', 'file');
  const title = field('Report title', 'text');
  const run = text('button', 'Generate report', 'primary');
  run.type = 'submit';
  controls.append(run);
  const progress = text('p', '', 'kb-progress');
  progress.setAttribute('role', 'status');
  const output = text('div', undefined, 'kb-output');
  form.append(controls, text('small', 'XLSX or CSV. Files are read in this browser tab.'), progress);
  if (getToken) {
    const switcher = text('div', undefined, 'kb-controls kb-no-print');
    const historyButton = text('button', 'Monthly history');
    const manualButton = text('button', 'Roster Match');
    const historyPanel = text('div', undefined, 'kb-history');
    const manualPanel = text('div', undefined, 'kb-history');
    let started = false;
    const select = history => {
      historyPanel.hidden = !history;
      manualPanel.hidden = history;
      historyButton.setAttribute('aria-pressed', String(history));
      manualButton.setAttribute('aria-pressed', String(!history));
      if (history && !started) {
        started = true;
        mountHistory(historyPanel, signal, getToken, cacheScope);
      }
    };
    historyButton.onclick = () => select(true);
    manualButton.onclick = () => select(false);
    const logo = text('img', undefined, 'kb-toolbar-logo');
    logo.src = new URL('./knowbe4-logo.webp', import.meta.url).href;
    logo.alt = 'KnowBe4';
    logo.width = 248;
    logo.height = 80;
    const hero = text('header', undefined, 'kb-brand-header kb-no-print');
    const brand = text('div', undefined, 'kb-brand-heading');
    brand.append(logo, text('p', 'Security training results'));
    switcher.append(historyButton, manualButton);
    hero.append(brand, switcher);
    manualPanel.append(form, output);
    root.append(hero, historyPanel, manualPanel);
    view.append(root);
    select(true);
  } else {
    root.append(form, output);
    view.append(root);
  }
  for (const field of [active, campaign, title]) {
    field.onchange = () => {
      output.replaceChildren();
      progress.textContent = '';
    };
  }
  form.onsubmit = async event => {
    event.preventDefault();
    const files = {active: active.files[0], campaign: campaign.files[0]};
    const label = title.value.trim();
    for (const control of [run, active, campaign, title]) control.disabled = true;
    progress.textContent = 'Processing both exports…';
    output.replaceChildren();
    try {
      const parser = await import(parserUrl);
      const [roster, training] = await Promise.all([
        readUpload(files.active, 'active', parser), readUpload(files.campaign, 'campaign', parser)
      ]);
      if (signal.aborted) return;
      renderReport(output, compare(roster, training), files, label);
      progress.textContent = 'Report ready.';
    } catch (error) {
      if (!signal.aborted) progress.textContent = 'Training results unavailable. Please try again.';
    } finally {
      for (const control of [run, active, campaign, title]) control.disabled = false;
    }
  };
}

export async function homeTraining(signal,getToken,cacheScope,{directory=false}={}){
  const archive=sharePointArchive(signal,cacheScope);
  const token=await getToken(false);
  const months=monthlyExports(await archive.list(token));
  const current=currentMonth(),entry=months.find(m=>m.key===current)||months.find(m=>m.key<current);
  if(!entry)return null;
  const key=cacheScope+'|'+saveKey(entry.file);
  let detail=overviewCache.get(key);
  if(!detail){
    const file=new File([await archive.download(entry.file,token)],entry.file.name);
    let sheets;
    try{
      const {parseOffThread}=await import('../workbook-worker.mjs?v=1');
      sheets=await parseOffThread('training',file,signal);
    }catch{
      signal.throwIfAborted();
      sheets=await readWorkbook(file,await import(parserUrl));
    }
    signal.throwIfAborted();
    detail=monthlyReport(sheets);
    overviewCache.set(key,detail);
  }
  return {month:entry.key,counts:detail.report.summary,...(directory?{hasRoster:detail.hasRoster,people:detail.report.comparison.map(r=>({name:r.activeName||r.name,email:r.activeEmail||r.campaignEmail,location:r.location,title:r.title,status:r.status,method:r.method,review:r.review}))}: {})};
}

