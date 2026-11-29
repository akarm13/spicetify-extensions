import assert from 'node:assert/strict';
import test from 'node:test';

/**
 * Just enough DOM for the key popover's keyboard handling: a tree, focus that fires focusout and
 * focusin at the document the way a browser does (synchronously, inside `focus()`), and document
 * listeners with a capture phase.
 */
class FakeNode {}
class FakeElement extends FakeNode {
  constructor(tagName) {
    super();
    this.tagName = String(tagName).toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.dataset = {};
    this.attrs = new Map();
    this.classes = new Set();
    this.hidden = false;
    this.disabled = false;
    this.tabIndex = -1;
    this._text = '';
    this.style = { setProperty() {} };
    this.classList = {
      add: (...c) => c.forEach((x) => this.classes.add(x)),
      remove: (...c) => c.forEach((x) => this.classes.delete(x)),
      contains: (c) => this.classes.has(c),
    };
  }
  set className(value) {
    this.classes = new Set(
      String(value || '')
        .split(/\s+/)
        .filter(Boolean),
    );
  }
  get className() {
    return [...this.classes].join(' ');
  }
  set textContent(value) {
    this._text = String(value ?? '');
    this.children = [];
  }
  get textContent() {
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set innerHTML(_value) {}
  get isConnected() {
    return documentStub.body.contains(this);
  }
  setAttribute(k, v) {
    this.attrs.set(k, String(v));
  }
  getAttribute(k) {
    return this.attrs.get(k) ?? null;
  }
  removeAttribute(k) {
    this.attrs.delete(k);
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...nodes) {
    nodes.forEach((node) => this.appendChild(node));
  }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentNode = null;
  }
  addEventListener() {}
  contains(other) {
    for (let node = other; node; node = node.parentNode) if (node === this) return true;
    return false;
  }
  closest(selector) {
    assert.equal(selector, '[data-camelot]');
    for (let node = this; node; node = node.parentNode) if (node.dataset?.camelot) return node;
    return null;
  }
  // Only ever asked for the popover's focusable controls.
  querySelectorAll() {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if ((child.tagName === 'BUTTON' && !child.disabled) || child.tabIndex >= 0) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }
  getBoundingClientRect() {
    return { top: 100, bottom: 120, left: 100, right: 140, width: 40, height: 20 };
  }
  focus() {
    const previous = documentStub.activeElement;
    if (previous === this) return;
    documentStub.activeElement = this;
    if (previous) documentStub.fire('focusout', { target: previous, relatedTarget: this });
    documentStub.fire('focusin', { target: this, relatedTarget: previous });
  }
}

const documentStub = {
  body: new FakeElement('body'),
  activeElement: null,
  listeners: [],
  createElement: (tag) => new FakeElement(tag),
  createElementNS: (_ns, tag) => new FakeElement(tag),
  addEventListener(type, fn, options) {
    this.listeners.push({ type, fn, capture: Boolean(options?.capture) });
  },
  fire(type, init) {
    const event = {
      type,
      defaultPrevented: false,
      stopped: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {},
      stopImmediatePropagation() {
        this.stopped = true;
      },
      ...init,
    };
    for (const capture of [true, false]) {
      for (const listener of this.listeners) {
        if (listener.type !== type || listener.capture !== capture || event.stopped) continue;
        listener.fn(event);
      }
    }
    return event;
  },
};

globalThis.Node = FakeNode;
globalThis.Element = FakeElement;
globalThis.document = documentStub;
globalThis.window = { innerWidth: 1200, innerHeight: 800, addEventListener() {} };
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
globalThis.Spicetify = { LocalStorage: { get: () => null, set() {}, remove() {} } };

const { CONFIG } = await import('../src/config.ts');
const { createChip } = await import('../src/ui/chip.ts');
const { disposeKeyPopover, initKeyPopover } = await import('../src/ui/popover.ts');

test('Tab walks through the key popover and out the other side instead of being trapped on the chip', (t) => {
  CONFIG.keyPopover = true;
  CONFIG.camelot = true;
  initKeyPopover();
  t.after(() => disposeKeyPopover());

  const before = new FakeElement('button');
  const chip = createChip('8A', '8A', {
    interactive: true,
    camelot: '8A',
    tempo: 124,
    source: 'audio-attributes-v2',
  });
  documentStub.body.append(before, chip);

  const popover = () => documentStub.body.children.find((n) => n.id === 'crate-popover');
  const isOpen = () => Boolean(popover()) && !popover().hidden;
  const tab = (target, shiftKey = false) =>
    documentStub.fire('keydown', { key: 'Tab', target, shiftKey });

  // Focusing the chip opens the popover; Tab goes into it.
  before.focus();
  chip.focus();
  assert.equal(isOpen(), true);
  assert.equal(chip.getAttribute('aria-expanded'), 'true');
  const controls = popover().querySelectorAll();
  assert.ok(controls.length >= 5, 'copy, four moves and Show matches');
  assert.equal(tab(chip).defaultPrevented, true);
  assert.equal(documentStub.activeElement, controls[0]);

  // Tab past the last control: closed, focus back on the chip, and it stays closed.
  const last = controls.at(-1);
  last.focus();
  assert.equal(isOpen(), true);
  assert.equal(tab(last).defaultPrevented, true);
  assert.equal(documentStub.activeElement, chip);
  assert.equal(isOpen(), false, 'returning focus to the chip must not reopen the popover');
  assert.equal(chip.getAttribute('aria-expanded'), null);

  // So the next Tab is the browser's own and moves on past the chip.
  assert.equal(tab(chip).defaultPrevented, false);
  assert.equal(isOpen(), false);

  // The suppression is one-shot: coming back to the chip opens the popover as before.
  before.focus();
  chip.focus();
  assert.equal(isOpen(), true);

  // Shift+Tab from the first control: closed, on the chip, not reopened, and Shift+Tab moves on.
  const first = popover().querySelectorAll()[0];
  first.focus();
  assert.equal(tab(first, true).defaultPrevented, true);
  assert.equal(documentStub.activeElement, chip);
  assert.equal(isOpen(), false);
  assert.equal(tab(chip, true).defaultPrevented, false);

  // Escape from inside the popover returns to the chip without reopening it either.
  before.focus();
  chip.focus();
  popover().querySelectorAll()[1].focus();
  documentStub.fire('keydown', { key: 'Escape', target: documentStub.activeElement });
  assert.equal(documentStub.activeElement, chip);
  assert.equal(isOpen(), false);
});
