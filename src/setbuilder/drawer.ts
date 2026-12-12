import { el } from '../utils/dom.ts';

/**
 * On-demand slide-over drawer for Set Builder and Set Planner.
 *
 * Mounted on `document.body` only while open (zero permanent sidebar chrome), styled purely via
 * the shared `.crate-drawer*` classes in `ui/styles.ts`, and responsible for Escape interception
 * (without clearing the tracklist key filter) plus AbortController cleanup on close.
 *
 * Keyboard: focus moves into the drawer when it opens and returns to where it was on close. The
 * body and footer are rebuilt on every change, so a control that should keep focus across a
 * rebuild carries a `data-crate-focus` key; focus goes to the control with the same key in the new
 * content, or to the drawer itself when that control is gone, never out to the page behind.
 */

let active = null;

function appendContent(container, content) {
  container.textContent = '';
  if (content == null) return;
  if (Array.isArray(content)) {
    for (const item of content) {
      if (item != null) container.appendChild(item);
    }
    return;
  }
  if (typeof content === 'string') {
    container.textContent = content;
    return;
  }
  container.appendChild(content);
}

function focusOf(node) {
  try {
    node?.focus?.();
  } catch {
    // Ignore focus errors.
  }
}

/** The focus key of the focused control inside `container`; '' if unkeyed, null if focus is elsewhere. */
function focusKeyWithin(container) {
  const focused = typeof document !== 'undefined' ? (document.activeElement as any) : null;
  if (!focused || focused === container || !container.contains?.(focused)) return null;
  return focused.dataset?.crateFocus || '';
}

function restoreFocusWithin(root, container, key) {
  if (key === null) return;
  let target = null;
  if (key) {
    for (const node of container.querySelectorAll?.('[data-crate-focus]') ?? []) {
      if (node.dataset?.crateFocus === key && !node.disabled) {
        target = node;
        break;
      }
    }
  }
  focusOf(target ?? root);
}

export function isDrawerOpen() {
  return active !== null;
}

export function closeDrawer() {
  if (!active) return;
  const current = active;
  active = null;

  if (typeof document !== 'undefined') {
    document.removeEventListener('keydown', current.onKeyDown, true);
  }

  current.root.classList?.remove('crate-drawer--open');
  current.root.remove?.();

  if (!current.controller.signal.aborted) {
    current.controller.abort(new DOMException('Drawer closed', 'AbortError'));
  }

  try {
    current.onClose?.();
  } catch (error) {
    console.warn('Diaton: drawer onClose handler failed', error);
  }

  if (current.previousFocus && current.previousFocus.isConnected) {
    try {
      current.previousFocus.focus();
    } catch {
      // Ignore focus restoration errors.
    }
  }
}

/**
 * Open the slide-over drawer, replacing any currently open drawer cleanly.
 * Returns a handle with `signal` (aborted on close) and in-place updaters for title/body/footer.
 */
export function openDrawer({
  title = '',
  subtitle = '',
  body = null,
  footer = null,
  onClose,
}: any = {}) {
  if (active) closeDrawer();

  const previousFocus =
    typeof document !== 'undefined' && document.activeElement ? document.activeElement : null;
  const controller = new AbortController();

  const root = el('aside', 'crate-drawer');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'false');
  root.tabIndex = -1;

  const head = el('div', 'crate-drawer__head');
  const titleWrap = el('div', 'crate-drawer__heading');
  const titleNode = el('h2', 'crate-drawer__title', title);
  titleNode.id = 'crate-drawer-title';
  root.setAttribute('aria-labelledby', titleNode.id);
  titleWrap.appendChild(titleNode);

  // The subtitle carries loading progress and the track / left-out / clash summary, so it is the
  // drawer's status line for screen readers too.
  const subtitleNode = el('div', 'crate-picker__hint', subtitle);
  subtitleNode.setAttribute('role', 'status');
  subtitleNode.setAttribute('aria-live', 'polite');
  subtitleNode.setAttribute('aria-atomic', 'true');
  subtitleNode.hidden = !subtitle;
  titleWrap.appendChild(subtitleNode);

  const closeBtn = el('button', 'crate-drawer__close', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Close drawer');
  closeBtn.addEventListener('click', () => closeDrawer());

  head.append(titleWrap, closeBtn);

  const bodyNode = el('div', 'crate-drawer__body');
  appendContent(bodyNode, body);

  const footNode = el('div', 'crate-drawer__foot');
  appendContent(footNode, footer);
  footNode.hidden = footer == null;

  root.append(head, bodyNode, footNode);
  document.body.appendChild(root);

  // Trigger layout when available so CSS slide-in transitions run smoothly on mount.
  void root.offsetWidth;
  root.classList.add('crate-drawer--open');

  // Into the drawer, so Tab starts from its first control and not from the page behind it.
  focusOf(root);

  const onKeyDown = (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
    closeDrawer();
  };
  document.addEventListener('keydown', onKeyDown, true);

  active = {
    root,
    controller,
    onClose,
    onKeyDown,
    previousFocus,
  };

  return {
    root,
    bodyEl: bodyNode,
    footerEl: footNode,
    signal: controller.signal,
    setTitle(nextTitle) {
      titleNode.textContent = nextTitle ?? '';
    },
    setSubtitle(nextSubtitle) {
      subtitleNode.textContent = nextSubtitle ?? '';
      subtitleNode.hidden = !nextSubtitle;
    },
    setBody(nextBody) {
      const key = focusKeyWithin(bodyNode);
      const prevScroll = bodyNode.scrollTop || 0;
      appendContent(bodyNode, nextBody);
      if (prevScroll > 0) bodyNode.scrollTop = prevScroll;
      restoreFocusWithin(root, bodyNode, key);
    },
    setFooter(nextFooter) {
      const key = focusKeyWithin(footNode);
      appendContent(footNode, nextFooter);
      footNode.hidden = nextFooter == null;
      restoreFocusWithin(root, footNode, key);
    },
    close: closeDrawer,
  };
}
