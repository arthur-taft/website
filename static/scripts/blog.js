// render the post list on /blog from the generated posts.json
//
// posts that share a series are grouped into one collapsible card, listed in
// reading order. standalone posts keep their full preview card. a search box
// and tag chips at the top filter everything, and the filter state is kept in
// the url (?q=...&tag=...) so a filtered view can be linked to.
const blogList = document.getElementById('blog-list');

// the same script runs the blog on arthurtaft.net and the home page of the
// writeups site; the page says where its posts.json and list live
const postsJson = blogList.dataset.postsJson || '/blog/posts/posts.json';
const listPath = blogList.dataset.listPath || '/blog/';

const state = {
    posts: [],
    query: '',
    tag: '',
    open: new Set(),   // series cards the reader has opened
};

fetch(postsJson)
    .then(response => {
        if (!response.ok) {
            throw new Error("HTTP error " + response.status);
        }
        return response.json();
    })
    .then(init)
    .catch(error => {
        console.error("something went wrong:", error);
    });

function slugify(text) {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function init(posts) {
    state.posts = posts.map(post => ({
        ...post,
        series: post.series || '',
        tags: post.tags || [],
        haystack: [post.title, post.summary, post.series, ...(post.tags || [])]
            .join(' ').toLowerCase(),
    }));

    const params = new URLSearchParams(location.search);
    state.query = params.get('q') || '';
    state.tag = params.get('tag') || '';

    const hash = decodeURIComponent(location.hash.slice(1));
    if (hash) state.open.add(hash);

    blogList.innerHTML = '';
    blogList.append(buildControls());

    const status = el('p', 'blog-status');
    status.id = 'blog-status';
    status.setAttribute('aria-live', 'polite');
    const groups = el('div');
    groups.id = 'blog-groups';
    blogList.append(status, groups);

    render();

    if (hash) {
        const target = document.getElementById(hash);
        if (target) target.scrollIntoView();
    }
}

function buildControls() {
    const controls = el('div', 'blog-controls');

    const search = el('input', 'blog-search');
    search.type = 'search';
    search.id = 'blog-search';
    search.placeholder = 'search posts...';
    search.setAttribute('aria-label', 'search posts');
    search.value = state.query;
    search.addEventListener('input', () => {
        state.query = search.value;
        update();
    });

    // tags, most used first
    const counts = new Map();
    state.posts.forEach(post => post.tags.forEach(tag => {
        counts.set(tag, (counts.get(tag) || 0) + 1);
    }));
    const tags = [...counts.keys()].sort((a, b) =>
        counts.get(b) - counts.get(a) || a.localeCompare(b));

    const chips = el('div', 'tag-chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'filter by tag');
    tags.forEach(tag => {
        const chip = el('button', 'tag-chip');
        chip.type = 'button';
        chip.dataset.tag = tag;
        chip.append(tag, el('span', 'tag-count', String(counts.get(tag))));
        chip.addEventListener('click', () => {
            state.tag = state.tag === tag ? '' : tag;
            update();
        });
        chips.append(chip);
    });

    controls.append(search, chips);
    return controls;
}

function update() {
    const params = new URLSearchParams();
    if (state.query.trim()) params.set('q', state.query.trim());
    if (state.tag) params.set('tag', state.tag);
    const search = params.toString();
    history.replaceState(null, '', location.pathname + (search ? '?' + search : ''));
    render();
}

function matches(post) {
    if (state.tag && !post.tags.includes(state.tag)) return false;
    const words = state.query.toLowerCase().split(/\s+/).filter(Boolean);
    return words.every(word => post.haystack.includes(word));
}

function render() {
    const filtering = Boolean(state.tag || state.query.trim());

    document.querySelectorAll('.tag-chip[data-tag]').forEach(chip => {
        chip.setAttribute('aria-pressed', String(chip.dataset.tag === state.tag));
    });

    // group by series; a series sorts by its newest post
    const seriesMap = new Map();
    const standalone = [];
    state.posts.forEach(post => {
        if (!post.series) {
            standalone.push(post);
            return;
        }
        if (!seriesMap.has(post.series)) seriesMap.set(post.series, []);
        seriesMap.get(post.series).push(post);
    });

    const seriesList = [...seriesMap.entries()].map(([name, posts]) => ({
        name,
        id: slugify(name),
        posts: posts.sort((a, b) => a.series_part - b.series_part),
        latest: posts.reduce((max, p) => p.date > max ? p.date : max, ''),
    })).sort((a, b) => b.latest.localeCompare(a.latest));

    const groups = document.getElementById('blog-groups');
    groups.innerHTML = '';
    let shown = 0;

    seriesList.forEach(series => {
        const hits = series.posts.filter(matches);
        if (filtering && hits.length === 0) return;
        shown += hits.length;
        groups.append(renderSeries(series, hits, filtering));
    });

    const looseHits = standalone.filter(matches);
    if (looseHits.length > 0) {
        shown += looseHits.length;
        const section = el('section', 'standalone-posts');
        section.append(el('h3', 'blog-section-title', 'other posts'));
        looseHits.forEach(post => section.append(renderCard(post)));
        groups.append(section);
    }

    const status = document.getElementById('blog-status');
    if (!filtering) {
        status.textContent = `${state.posts.length} posts, ${seriesList.length} series`;
    } else if (shown === 0) {
        status.textContent = 'no posts match';
    } else {
        status.textContent = `${shown} of ${state.posts.length} posts match`;
    }
    if (filtering) {
        const clear = el('button', 'blog-clear', 'clear');
        clear.type = 'button';
        clear.addEventListener('click', () => {
            state.query = '';
            state.tag = '';
            document.getElementById('blog-search').value = '';
            update();
        });
        status.append(' ', clear);
    }
}

function renderSeries(series, hits, filtering) {
    const card = el('details', 'series-card');
    card.id = series.id;
    card.open = filtering || state.open.has(series.id);
    card.addEventListener('toggle', () => {
        if (filtering) return;
        if (card.open) state.open.add(series.id);
        else state.open.delete(series.id);
    });

    const summary = el('summary', 'series-summary');
    const count = filtering
        ? `${hits.length} of ${series.posts.length} posts`
        : `${series.posts.length} posts`;
    summary.append(
        el('span', 'series-name', series.name),
        el('span', 'series-meta', `${count} · updated ${series.latest}`),
    );

    const list = el('ol', 'post-rows');
    hits.forEach(post => {
        const row = el('li', 'post-row');
        const link = el('a', 'post-row-title', shortTitle(post.title, series.name));
        link.href = post.url;
        link.title = post.summary;
        row.append(el('span', 'post-row-date', post.date), link);
        list.append(row);
    });

    card.append(summary, list);
    return card;
}

// "Sysadmin 1 Lab 3: ..." reads as "Lab 3: ..." inside the Sysadmin 1 card
function shortTitle(title, seriesName) {
    if (title.toLowerCase().startsWith(seriesName.toLowerCase() + ' ')) {
        return title.slice(seriesName.length + 1);
    }
    return title;
}

function renderCard(post) {
    const postDiv = el('div', 'post-preview');
    const postLink = el('a');
    postLink.href = post.url;
    postLink.append(el('h3', '', post.title));

    postDiv.append(postLink, el('p', '', post.date), el('p', '', post.summary));
    if (post.tags.length > 0) {
        const tags = el('ul', 'post-tags');
        post.tags.forEach(tag => {
            const item = el('li');
            const chip = el('a', 'tag-chip', tag);
            chip.href = listPath + '?tag=' + encodeURIComponent(tag);
            chip.addEventListener('click', event => {
                event.preventDefault();
                state.tag = tag;
                update();
            });
            item.append(chip);
            tags.append(item);
        });
        postDiv.append(tags);
    }
    return postDiv;
}
