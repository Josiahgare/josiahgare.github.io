'use strict';

const owner = 'josiahgare';
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateFormat = new Intl.DateTimeFormat('en', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
const byId = id => document.getElementById(id);

function initTheme() {
  const key = 'josiah-portfolio-theme';
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const toggle = byId('theme');
  let choice;
  try { choice = localStorage.getItem(key); } catch { /* Storage may be disabled. */ }
  function apply() {
    const theme = ['light', 'dark'].includes(choice) ? choice : system.matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    toggle.setAttribute('aria-pressed', String(theme === 'dark'));
  }
  toggle.addEventListener('click', () => {
    choice = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(key, choice); } catch { /* Keep the preference for this visit. */ }
    apply();
  });
  system.addEventListener('change', apply);
  apply();
  toggle.hidden = false;
}

async function getProjects(year, signal) {
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const projects = new Map();
  for (let page = 1; ; page++) {
    const url = new URL(`https://api.github.com/users/${owner}/repos`);
    url.search = new URLSearchParams({type: 'owner', sort: 'created', direction: 'desc', per_page: '100', page: String(page)});
    const response = await fetch(url, { signal, credentials: 'omit', headers: { Accept: 'application/vnd.github+json' } });
    if (!response.ok) {
      const limited = response.status === 429 || (response.status === 403 && (response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after')));
      throw new Error(limited ? 'rate-limit' : 'unavailable');
    }
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('unavailable');
    for (const repo of rows) {
      const created = Date.parse(repo.created_at);
      if (created >= start && created < end && repo.private === false && repo.owner?.login?.toLowerCase() === owner && /^[\w.-]+$/.test(repo.name) && repo.name !== '.' && repo.name !== '..') projects.set(repo.id, repo);
    }
    // The API sorts by creation, so all subsequent pages are older as well.
    if (rows.length < 100 || rows.some(repo => Date.parse(repo.created_at) < start)) break;
  }
  return [...projects.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function projectCard(repo) {
  const card = element('li', undefined, 'card');
  const time = element('time', `Created ${dateFormat.format(new Date(repo.created_at))}`, 'card-date');
  time.dateTime = repo.created_at;
  const title = element('h3');
  const link = element('a', repo.name);
  link.href = `https://github.com/${owner}/${encodeURIComponent(repo.name)}`;
  title.append(link);
  const meta = element('div', undefined, 'meta');
  meta.append(element('span', repo.language || 'No language listed'), element('span', repo.fork ? 'Fork' : 'Repository'));
  card.append(time, title, element('p', repo.description || 'Open the repository to explore its files on GitHub.'), meta);
  return card;
}

function renderActivity(projects, year) {
  const counts = Array(12).fill(0);
  for (const repo of projects) counts[new Date(repo.created_at).getUTCMonth()]++;
  const max = Math.max(1, ...counts);
  const bars = counts.map((count, i) => {
    const bar = element('span', undefined, 'bar');
    bar.style.height = `${100 * count / max}%`;
    bar.title = `${months[i]}: ${count}`;
    return bar;
  });
  byId('bars').replaceChildren(...bars);
  byId('activity').setAttribute('aria-label', `Repositories created per month in ${year}. ${months.map((m, i) => `${m}: ${counts[i]}`).join(', ')}.`);
  byId('total').textContent = projects.length;
}

async function load() {
  const year = new Date().getUTCFullYear();
  document.querySelectorAll('[data-year]').forEach(node => { node.textContent = year; });
  const status = byId('status');
  byId('retry').hidden = true;
  status.textContent = 'Loading repositories from GitHub…';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const projects = await getProjects(year, controller.signal);
    byId('projects').replaceChildren(...projects.map(projectCard));
    renderActivity(projects, year);
    status.textContent = projects.length ? `${projects.length} ${projects.length === 1 ? 'repository' : 'repositories'} · Loaded from GitHub` : `No public repositories were created in ${year}. Browse all repositories on GitHub for earlier work.`;
  } catch (error) {
    status.textContent = error.message === 'rate-limit' ? 'GitHub’s request limit has been reached. Browse all repositories on GitHub, or try again later.' : 'The live feed is unavailable. Browse all repositories on GitHub, or try again.';
    byId('retry').hidden = false;
  } finally { clearTimeout(timer); }
}

initTheme();
byId('retry').addEventListener('click', load);
load();
