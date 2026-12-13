// home page terminal: after the whoami block, keep typing out commands from
// /terminal.txt (built from content/terminal.txt), one every few seconds,
// each with its output and a link to the post it came from.
//
// the whoami block itself is plain html, so with javascript off the page just
// shows that. with reduced motion on, commands appear without being typed.
const TYPE_SPEED = 70;          // ms per character, plus a little jitter
const FIRST_DELAY = 1500;       // before the first command
const HOLD = 6000;              // how long each command's output stays up

const block = document.querySelector('#home .term > .content');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

// "$ cmd" / output lines / "-> url text", blocks split by blank lines
function parse(text) {
    return text.split(/\n\s*\n/).map(chunk => {
        const entry = { cmd: '', out: [], url: '', label: '' };
        chunk.split('\n').forEach(line => {
            if (line.startsWith('//')) return;
            if (line.startsWith('$ ') && !entry.cmd) {
                entry.cmd = line.slice(2);
            } else if (line.startsWith('-> ')) {
                const [url, ...label] = line.slice(3).trim().split(/\s+/);
                entry.url = url;
                entry.label = label.join(' ') || url;
            } else if (entry.cmd) {
                entry.out.push(line);
            }
        });
        return entry;
    }).filter(entry => entry.cmd);
}

// the finished look of one command, used for the live area and for sizing it
function render(node, entry, typed) {
    node.replaceChildren();
    const cmd = el('p', 'cmd', typed === undefined ? entry.cmd : typed);
    node.append(cmd);
    if (typed !== undefined) return cmd;
    if (entry.out.length) node.append(el('p', 'out', entry.out.join('\n')));
    if (entry.url) {
        const link = el('a', 'term-link', '# read: ' + entry.label);
        link.href = entry.url;
        node.append(link);
    }
    return cmd;
}

// reserve room for the tallest command so the page below doesn't jump
function reserveHeight(live, entries) {
    const probe = el('div', 'live');
    probe.style.visibility = 'hidden';
    probe.style.position = 'absolute';
    probe.style.width = live.clientWidth + 'px';
    block.append(probe);
    let tallest = 0;
    entries.forEach(entry => {
        render(probe, entry);
        tallest = Math.max(tallest, probe.offsetHeight);
    });
    probe.remove();
    live.style.minHeight = tallest + 'px';
}

async function run(entries) {
    const live = el('div', 'live');
    live.setAttribute('aria-live', 'off');
    block.append(live);

    reserveHeight(live, entries);
    let resizeTimer;
    addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => reserveHeight(live, entries), 200);
    });

    // empty prompt with a blinking cursor while waiting
    live.replaceChildren(el('p', 'cmd cursor'));
    await sleep(FIRST_DELAY);

    for (let i = 0; ; i = (i + 1) % entries.length) {
        const entry = entries[i];
        if (!reduceMotion) {
            const cmd = render(live, entry, '');
            cmd.classList.add('cursor', 'typing');
            for (const ch of entry.cmd) {
                cmd.textContent += ch;
                await sleep(TYPE_SPEED + Math.random() * 40);
            }
            await sleep(300);
        }
        render(live, entry);
        live.append(el('p', 'cmd cursor'));
        await sleep(HOLD);
    }
}

if (block) {
    fetch('/terminal.txt')
        .then(response => {
            if (!response.ok) throw new Error('HTTP error ' + response.status);
            return response.text();
        })
        .then(text => {
            const entries = parse(text);
            if (entries.length) run(entries);
        })
        .catch(error => console.error('home terminal:', error));
}
