import { CONFIG, saveConfig, COLUMN_WIDTH_MIN, COLUMN_WIDTH_MAX } from '../../config.ts';
import { setColumnWidth } from '../../tracklist/column.ts';
import { el } from '../../utils/dom.ts';

/** Reusable Spotify-native form rows and primitives shared across Settings tabs. */

export function announceChange() {
  saveConfig();
  document.dispatchEvent(new CustomEvent('crate-config-changed'));
}

export function rowShell(label, hint?) {
  const row = el('div', 'crate-row');
  const text = el('div', 'crate-row__text');
  text.appendChild(el('div', 'crate-row__label', label));
  if (hint) text.appendChild(el('div', 'crate-row__hint', hint));
  const control = el('div', 'crate-row__control');
  row.append(text, control);
  return { row, control };
}

export function section(title) {
  return el('h3', 'crate-section', title);
}

export function toggleRow(label, hint, field, onChange?) {
  const { row, control } = rowShell(label, hint);
  const button = el('button', 'crate-switch');
  button.type = 'button';
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-checked', String(Boolean(CONFIG[field])));
  button.setAttribute('aria-label', label);
  button.addEventListener('click', () => {
    const next = button.getAttribute('aria-checked') !== 'true';
    button.setAttribute('aria-checked', String(next));
    CONFIG[field] = next;
    announceChange();
    onChange?.(next);
  });
  control.appendChild(button);
  return row;
}

/** Segmented control with roving tabindex and arrow-key navigation. */
export function choiceRow(label, hint, field, options, onChange?) {
  const { row, control } = rowShell(label, hint);
  const group = el('div', 'crate-segmented');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);

  const buttons = [];

  const selectIndex = (idx, focus: any = false) => {
    const option = options[idx];
    if (!option) return;
    CONFIG[field] = option.value;
    buttons.forEach((btn, i) => {
      const checked = i === idx;
      btn.setAttribute('aria-checked', String(checked));
      btn.tabIndex = checked ? 0 : -1;
    });
    if (focus) buttons[idx].focus();
    announceChange();
    onChange?.(option.value);
  };

  options.forEach((option, index) => {
    const checked = CONFIG[field] === option.value;
    const button = el('button', 'crate-segmented__item', option.label);
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(checked));
    button.tabIndex = checked ? 0 : -1;
    button.addEventListener('click', () => selectIndex(index));
    button.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        selectIndex((index + 1) % options.length, true);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        selectIndex((index - 1 + options.length) % options.length, true);
      }
    });
    buttons.push(button);
    group.appendChild(button);
  });

  if (!buttons.some((b) => b.tabIndex === 0) && buttons[0]) {
    buttons[0].tabIndex = 0;
  }

  control.appendChild(group);
  return row;
}

/** Native dropdown select matching .crate-field, with optional per-option hint text. */
export function selectRow(label, hint, field, options, onChange?) {
  const resolveHint = (value) => {
    const match = options.find((opt) => opt.value === value);
    return match?.hint || hint;
  };
  const { row, control } = rowShell(label, resolveHint(CONFIG[field]));
  const hintEl = row.querySelector('.crate-row__hint');

  const select = el('select', 'crate-field crate-select');
  select.setAttribute('aria-label', label);
  for (const option of options) {
    const opt = el('option', '', option.label);
    opt.value = option.value;
    if (CONFIG[field] === option.value) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => {
    CONFIG[field] = select.value;
    if (hintEl) hintEl.textContent = resolveHint(select.value);
    announceChange();
    onChange?.(select.value);
  });

  control.appendChild(select);
  return row;
}

export function widthRow() {
  const { row, control } = rowShell(
    'Column width',
    `Width of the Diaton column, ${COLUMN_WIDTH_MIN}–${COLUMN_WIDTH_MAX} px.`,
  );
  const input = el('input', 'crate-field');
  input.type = 'number';
  input.min = String(COLUMN_WIDTH_MIN);
  input.max = String(COLUMN_WIDTH_MAX);
  input.step = '1';
  input.value = String(CONFIG.columnWidth);
  input.setAttribute('aria-label', 'Column width');
  input.style.width = 'var(--crate-field-w-sm)';
  input.style.textAlign = 'right';

  const commit = () => {
    const applied = setColumnWidth(input.value, { persist: true });
    if (applied != null) {
      input.value = String(applied);
      document.dispatchEvent(new CustomEvent('crate-config-changed'));
    } else {
      input.value = String(CONFIG.columnWidth);
    }
  };
  input.addEventListener('change', commit);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') commit();
  });

  control.appendChild(input);
  return row;
}

export function textRow(
  label,
  hint,
  field,
  { password = false, placeholder = '', onChange }: any = {},
) {
  const { row, control } = rowShell(label, hint);
  const input = el('input', 'crate-field');
  input.type = password ? 'password' : 'text';
  input.placeholder = placeholder;
  input.value = CONFIG[field] ?? '';
  input.setAttribute('aria-label', label);
  input.style.width = 'var(--crate-field-w)';
  input.addEventListener('change', () => {
    CONFIG[field] = password ? input.value.trim() : input.value.trim().replace(/\/+$/, '');
    announceChange();
    onChange?.(CONFIG[field]);
  });
  control.appendChild(input);
  return row;
}

export function actionRow(label, hint, buttonLabel, onClick) {
  const { row, control } = rowShell(label, hint);
  const button = el('button', 'crate-btn', buttonLabel);
  button.type = 'button';
  button.addEventListener('click', () => onClick(button));
  control.appendChild(button);
  return row;
}

export function externalLink(label, href) {
  const link = el('a', 'crate-btn crate-btn--ghost', label);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

/** A command to paste into a terminal, with a Copy button. */
export function commandLine(command) {
  const line = el('div', 'crate-setup__command');
  const code = el('code', 'crate-code', command);
  const copy = el('button', 'crate-btn crate-btn--ghost', 'Copy');
  copy.type = 'button';
  copy.setAttribute('aria-label', `Copy ${command}`);
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(command);
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Select and copy';
    }
  });
  line.append(code, copy);
  return line;
}
