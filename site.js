const byId = (id) => document.getElementById(id);
const lengthOf = (value) => Array.from(value).length;
const lengthLabel = (value) => `${lengthOf(value).toLocaleString('ko-KR')}자`;
const fields = ['성별', '나이', '외모', '몸매', '직업', '무기', '기술', '성격', '행동', '말투', '특징'];
const worldText = kimetsuWorld.map(([title, body]) => `${title}\n${body}`).join('\n\n');
const routes = { world: '세계관', characters: '캐릭터', lore: '세부 설정 로어북' };
const lists = { characters: kimetsuCharacters, lore: kimetsuLore };
const filters = { characters: { query: '', group: '', life: '' }, lore: { query: '', group: '', life: '' } };
const tabs = [...document.querySelectorAll('.tabs a')];
const detail = byId('detail');
const search = byId('search');
const group = byId('group');
const life = byId('life');
let currentPage;
let noticeTimer;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function showNotice(message) {
  const notice = byId('notice');
  window.clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.hidden = false;
  noticeTimer = window.setTimeout(() => { notice.hidden = true; }, 2800);
}

async function copyText(value) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
    } else {
      const previousFocus = document.activeElement;
      const input = element('textarea');
      input.value = value;
      input.setAttribute('readonly', '');
      input.style.cssText = 'position:fixed;opacity:0;inset:0 auto auto 0';
      document.body.append(input);
      input.select();
      const copied = document.execCommand('copy');
      input.remove();
      previousFocus?.focus();
      if (!copied) throw new Error('Clipboard unavailable');
    }
    showNotice('클립보드에 복사했습니다.');
  } catch {
    showNotice('복사 권한을 확인하거나 텍스트를 선택해 주세요.');
  }
}

function copyButton(label, text, primary = false) {
  const button = element('button', label, primary ? 'copy primary' : 'copy');
  button.type = 'button';
  button.addEventListener('click', () => copyText(text));
  return button;
}

function statusBadge(status) {
  const tone = { 사망: 'dead', 생존: 'alive' }[status] || 'pending';
  return element('span', status, `status ${tone}`);
}

function entryHash(page, name) {
  return `#${page}/${encodeURIComponent(name)}`;
}

function route() {
  const [path, encodedName] = window.location.hash.slice(1).split('/');
  const page = path === 'lorebook' ? 'lore' : Object.hasOwn(routes, path) ? path : 'world';
  try {
    return { page, name: encodedName && decodeURIComponent(encodedName) };
  } catch {
    return { page };
  }
}

function normalized(value) {
  return value.normalize('NFKC').toLocaleLowerCase('ko-KR').replace(/\s+/g, '');
}

function searchPriority(item, query) {
  if (!query) return 0;
  const name = normalized(item.name);
  if (name === query) return 0;
  if (name.includes(query)) return 1;
  if (item.keywords.some((keyword) => normalized(keyword).includes(query))) return 2;
  const descriptions = [item.short, item.body, item.past, ...fields.map((field) => item[field])];
  return descriptions.some((value) => value && normalized(value).includes(query)) ? 3 : -1;
}

function configureFilters(page) {
  const state = filters[page];
  const groups = [...new Set(lists[page].map((item) => item.group))];
  group.replaceChildren(new Option('전체', ''), ...groups.map((name) => new Option(name, name)));
  search.value = state.query;
  group.value = state.group;
  life.value = state.life;
  byId('life-field').hidden = page !== 'characters';
}

function displayDescription(title, content) {
  const section = element('section', undefined, 'description');
  section.append(element('h4', title));
  section.append(typeof content === 'string' ? element('p', content) : content);
  return section;
}

function renderSquarePortrait(name, label, className, src) {
  const portrait = element('figure', undefined, 'portrait-column ' + className);
  portrait.append(element('figcaption', label));
  if (src) {
    const frame = element('a', undefined, 'portrait profile-frame');
    frame.href = src;
    frame.target = '_blank';
    frame.rel = 'noopener';
    const image = element('img');
    image.alt = name + ' ' + label;
    image.decoding = 'async';
    image.addEventListener('error', () => {
      frame.replaceWith(element('p', '이미지를 불러올 수 없습니다', 'portrait profile-frame original-empty'));
    }, { once: true });
    image.src = src;
    frame.append(image);
    portrait.append(frame);
  } else {
    portrait.append(element('p', '이미지 없음', 'portrait profile-frame original-empty'));
  }
  return portrait;
}

function renderPortraits(name) {
  const portraits = element('div', undefined, 'portrait-pair');
  const profileSrc = globalThis.kimetsuProfileImages?.[name];
  portraits.append(renderSquarePortrait(name, '프로필 사진', 'profile-portrait', profileSrc));

  if (name === '츠유리 카나오' || name === '칸자키 아오이') {
    const halfBodySrc = 'images/half/' + encodeURIComponent(name) + '.png';
    portraits.append(renderSquarePortrait(name, '반신 사진', 'half-body-portrait', halfBodySrc));
  }

  const figure = element('figure', undefined, 'portrait-column original-portrait');
  figure.append(element('figcaption', '원본 이미지'));
  const original = globalThis.kimetsuOriginalImages?.[name];
  if (!original) {
    figure.append(element('p', '이미지 없음', 'portrait original-empty'));
  } else {
    const frame = element('a', undefined, 'portrait original-frame');
    frame.href = original.src;
    frame.target = '_blank';
    frame.rel = 'noopener';
    const image = element('img');
    image.src = original.src;
    image.alt = name + ' 원본 이미지';
    if (original.width && original.height) {
      image.width = original.width;
      image.height = original.height;
    }
    image.decoding = 'async';
    image.addEventListener('error', () => {
      frame.replaceWith(element('p', '이미지를 불러올 수 없습니다', 'portrait original-empty'));
    }, { once: true });
    frame.append(image);
    figure.append(frame);

    const source = element('a', original.credit + ' · ' + original.kind, 'original-credit');
    source.href = original.source;
    source.target = '_blank';
    source.rel = 'noopener';
    figure.append(source);
  }
  portraits.append(figure);
  return portraits;
}

function renderDetail(item, isCharacter) {
  detail.replaceChildren();
  if (!item) {
    detail.append(element('h3', '일치하는 항목이 없습니다.'));
    detail.firstChild.id = 'detail-title';
    return;
  }

  const heading = element('h3', item.name);
  heading.id = 'detail-title';
  heading.tabIndex = -1;
  const identity = element('div', undefined, 'identity');
  const labels = element('div', undefined, 'actions');
  if (item.rank) labels.append(element('span', `${item.rank}위`, 'tag'));
  labels.append(element('span', item.group, 'tag'));
  if (isCharacter) labels.append(statusBadge(item.status));
  const intro = element('div');
  intro.append(labels, heading, element('p', item.short, 'subtitle'));
  if (isCharacter) identity.append(renderPortraits(item.name));
  identity.append(intro);

  const tags = element('ul', undefined, 'tags');
  tags.setAttribute('aria-label', '키워드');
  tags.append(...item.keywords.map((keyword) => element('li', keyword, 'tag')));
  const keywordArea = element('div', undefined, 'keyword-area');
  keywordArea.append(tags);
  if (item.added) keywordArea.append(element('span', '창작설정 추가됨', 'tag added'));
  const actions = element('div', undefined, 'actions');
  detail.append(identity, keywordArea, actions);
  const headerText = `${item.name}\n${item.short}\n키워드\n${item.keywords.join(', ')}`;

  if (!isCharacter) {
    actions.append(copyButton('항목 전체 복사', `${headerText}\n\n${item.body}`, true), copyButton('설명 복사', item.body), element('span', lengthLabel(item.body), 'measure'));
    detail.append(displayDescription('상세 설정', item.body));
    return;
  }

  const descriptions = fields.filter((key) => Object.hasOwn(item, key));
  const basicText = descriptions.map((key) => `${key}: ${item[key]}`).join('\n');
  const fullText = `${headerText}\n생존 상태: ${item.status}\n\n기본 설명\n${basicText}${item.past ? `\n\n과거 추가 설명\n${item.past}` : ''}`;
  actions.append(copyButton('항목 전체 복사', fullText, true), copyButton('기본 설명 복사', basicText), element('span', lengthLabel(basicText), 'measure'));
  const definitions = element('dl', undefined, 'fields');
  for (const key of descriptions) {
    definitions.append(element('dt', key), element('dd', item[key]));
  }
  detail.append(displayDescription('기본 설명', definitions));
  if (item.past) {
    const past = displayDescription('과거 추가 설명', item.past);
    const pastActions = element('div', undefined, 'actions');
    pastActions.append(copyButton('과거 설명 복사', item.past), element('span', lengthLabel(item.past), 'measure'));
    past.append(pastActions);
    detail.append(past);
  }
}

function renderCatalog(page, name) {
  const isCharacter = page === 'characters';
  const state = filters[page];
  const query = normalized(state.query.trim());
  const items = lists[page]
    .filter((item) => (!state.group || state.group === item.group) && (!state.life || state.life === item.status))
    .map((item) => ({ item, priority: searchPriority(item, query) }))
    .filter(({ priority }) => priority >= 0)
    .sort((left, right) => left.priority - right.priority)
    .map(({ item }) => item);
  const selected = items.find((item) => item.name === name) || items[0];
  byId('results').textContent = `${items.length.toLocaleString('ko-KR')}개 항목`;
  const entries = byId('entries');
  const previousScroll = entries.scrollTop;
  const fragment = document.createDocumentFragment();
  for (const item of items) {
    const li = element('li');
    const link = element('a');
    link.href = entryHash(page, item.name);
    if (item === selected) link.setAttribute('aria-current', 'true');
    const title = element('span', undefined, 'entry-name');
    if (item.rank) title.append(element('span', `${item.rank}위`, 'rank'));
    title.append(element('span', item.name));
    if (item.status === '사망' || item.status === '확정 대기') title.append(statusBadge(item.status));
    link.append(title, element('span', item.short, 'entry-short'));
    li.append(link);
    fragment.append(li);
  }
  entries.replaceChildren(fragment);
  entries.scrollTop = previousScroll;
  renderDetail(selected, isCharacter);
}

function renderRoute() {
  const { page, name } = route();
  const pageChanged = page !== currentPage;
  currentPage = page;
  byId('world').hidden = page !== 'world';
  byId('catalog').hidden = page === 'world';
  for (const tab of tabs) {
    if (tab.dataset.page === page) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  if (page === 'world') return;
  byId('catalog-title').textContent = routes[page];
  if (pageChanged) {
    configureFilters(page);
    byId('entries').scrollTop = 0;
  }
  renderCatalog(page, name);
}

function onFilter() {
  if (currentPage === 'world') return;
  filters[currentPage] = { query: search.value, group: group.value, life: life.value };
  byId('entries').scrollTop = 0;
  renderCatalog(currentPage, route().name);
}

for (const [title, body] of kimetsuWorld) {
  const section = element('section');
  section.append(element('h3', title), ...body.split('\n\n').map((part) => element('p', part)));
  byId('world-text').append(section);
}
byId('world-length').textContent = lengthLabel(worldText);
byId('character-count').textContent = kimetsuCharacters.length;
byId('lore-count').textContent = kimetsuLore.length;
byId('copy-world').addEventListener('click', () => copyText(worldText));
document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  byId('main').focus();
});
search.addEventListener('input', onFilter);
group.addEventListener('change', onFilter);
life.addEventListener('change', onFilter);
byId('entries').addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (window.location.hash !== link.hash) window.history.pushState(null, '', link.hash);
  renderRoute();
  byId('detail-title')?.focus({ preventScroll: true });
  if (window.matchMedia('(max-width: 760px)').matches) detail.scrollIntoView({ block: 'start' });
});
window.addEventListener('hashchange', renderRoute);
renderRoute();
