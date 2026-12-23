(() => {
  'use strict';
  const owner = 'WolfConfigs';
  const sources = [
    { repo: 'ETLegacyConfigs', game: 'ET:Legacy' },
    { repo: 'ETProConfigs', game: 'ETPro' },
    { repo: 'RTCWConfigs', game: 'RTCW' }
  ];
  const supported = /\.(cfg|zip|rar|7z)$/i;
  const byId = id => document.getElementById(id);
  const search = byId('search');
  const game = byId('game');
  const count = byId('count');
  const results = byId('results');
  const more = byId('more');
  const dialog = byId('preview');
  const previewTitle = byId('previewTitle');
  const previewText = byId('previewText');
  const close = byId('close');
  const PAGE_SIZE = 48;
  let inventory = [];
  let filtered = [];
  let shown = 0;
  let failures = [];

  const encodePath = path => path.split('/').map(encodeURIComponent).join('/');
  const fileName = path => path.split('/').pop();
  const rawLink = file => `https://raw.githubusercontent.com/${owner}/${file.repo}/${encodeURIComponent(file.branch)}/${encodePath(file.path)}`;
  const githubLink = file => `https://github.com/${owner}/${file.repo}/blob/${encodeURIComponent(file.branch)}/${encodePath(file.path)}`;

  async function getRepoFiles(source) {
    // GitHub's Git Trees endpoint includes files in nested folders.
    const url = `https://api.github.com/repos/${owner}/${source.repo}/git/trees/main?recursive=1`;
    const response = await fetch(url, { headers: { 'Accept': 'application/vnd.github+json' } });
    if (!response.ok) throw new Error(`${source.repo}: GitHub API HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.tree)) throw new Error(`${source.repo}: Invalid GitHub response`);
    if (data.truncated) failures.push(`${source.repo}: GitHub truncated its file list`);
    return data.tree
      .filter(entry => entry.type === 'blob' && supported.test(entry.path))
      .map(entry => ({ repo: source.repo, game: source.game, branch: 'main', path: entry.path, size: entry.size ?? null }));
  }

  const element = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  function card(file) {
    const article = element('article', 'card');
    const title = element('h3', '', fileName(file.path));
    title.style.overflowWrap = 'anywhere';
    article.append(title);
    const sub = element('p', 'muted', `${file.game} · ${file.path}`);
    sub.style.overflowWrap = 'anywhere';
    article.append(sub);
    const actions = element('div', 'actions');
    const download = element('a', 'btn', 'Download');
    download.href = rawLink(file);
    download.target = '_blank';
    download.rel = 'noopener noreferrer';
    actions.append(download);
    if (/\.cfg$/i.test(file.path)) {
      const preview = element('button', 'btn alt', 'Preview');
      preview.type = 'button';
      preview.addEventListener('click', () => showPreview(file));
      actions.append(preview);
    }
    const view = element('a', '', 'View on GitHub →');
    view.href = githubLink(file);
    view.target = '_blank';
    view.rel = 'noopener noreferrer';
    actions.append(view);
    article.append(actions);
    return article;
  }

  function render(reset = false) {
    if (reset) { results.replaceChildren(); shown = 0; }
    const next = Math.min(shown + PAGE_SIZE, filtered.length);
    const fragment = document.createDocumentFragment();
    for (let i = shown; i < next; i++) fragment.append(card(filtered[i]));
    results.append(fragment);
    shown = next;
    more.hidden = shown >= filtered.length;
    const status = `${filtered.length} matching files (${shown} displayed) · ${inventory.length} files indexed`;
    count.textContent = failures.length ? `${status} · Warning: ${failures.join('; ')}` : status;
    if (!filtered.length) results.append(element('p', 'muted', 'No matching config files found.'));
  }

  function applyFilters() {
    const term = search.value.trim().toLocaleLowerCase();
    const selected = game.value;
    filtered = inventory.filter(file =>
      (!selected || file.game === selected) &&
      (`${file.path} ${file.repo} ${file.game}`.toLocaleLowerCase().includes(term))
    );
    render(true);
  }

  async function showPreview(file) {
    previewTitle.textContent = fileName(file.path);
    previewText.textContent = 'Loading preview...';
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    try {
      // Preview only plain-text CFG files, not archives.
      const response = await fetch(rawLink(file));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await response.text();
      previewText.textContent = text.length > 200000 ? text.slice(0, 200000) + '\n\n[Preview limited to 200,000 characters]' : text;
    } catch (error) {
      previewText.textContent = `Could not load preview: ${error.message}`;
    }
  }

  search.addEventListener('input', applyFilters);
  game.addEventListener('change', applyFilters);
  more.addEventListener('click', () => render());
  close.addEventListener('click', () => {
    if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
  });

  async function initialize() {
    count.textContent = 'Loading files from GitHub...';
    const settled = await Promise.allSettled(sources.map(getRepoFiles));
    settled.forEach((result, index) => {
      if (result.status === 'fulfilled') inventory.push(...result.value);
      else failures.push(`${sources[index].repo}: ${result.reason.message || 'Unable to load'}`);
    });
    inventory.sort((a, b) => a.path.localeCompare(b.path, undefined, { sensitivity: 'base' }));
    applyFilters();
    if (!inventory.length && failures.length) {
      results.replaceChildren(element('p', 'muted', 'GitHub data could not be loaded. Check your connection or try again later.'));
    }
  }
  initialize();
})();
