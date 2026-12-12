/**
 * Pointer drag-and-drop for Set Planner rows.
 *
 * Caches row bounding rects once on drag start (compensated for scroll container delta), throttles
 * hover updates to requestAnimationFrame, and tracks the previous drop marker so each pointermove
 * touches at most 2 DOM nodes.
 */

const DRAG_THRESHOLD = 4;

/**
 * Where a row dragged from `from` lands when the pointer is at height `y`: above the middle of a
 * row means before it, below the middle of the last row means the end. Returned as the index the
 * dragged row itself ends up at.
 */
export function dropIndex(rects, from, y) {
  let slot = rects.length;
  for (let i = 0; i < rects.length; i += 1) {
    if (y < rects[i].top + rects[i].height / 2) {
      slot = i;
      break;
    }
  }
  // Taking the row out first shifts every later slot up by one.
  return Math.max(0, Math.min(rects.length - 1, slot > from ? slot - 1 : slot));
}

export function attachRowDrag(row, index, rows, { onDrop, scrollHost }: any) {
  let drag = null; // { y, active, target, rects, startScrollTop }
  let prevMarked = -1;
  let moveRaf = 0;
  let pendingClientY = 0;

  const mark = (target) => {
    if (prevMarked === target) return;
    if (prevMarked >= 0 && rows[prevMarked]) {
      rows[prevMarked].classList.remove(
        'crate-plan__row--drop-before',
        'crate-plan__row--drop-after',
      );
    }
    prevMarked = -1;
    if (target === null || target === index || !rows[target]) return;
    rows[target].classList.add(
      target < index ? 'crate-plan__row--drop-before' : 'crate-plan__row--drop-after',
    );
    prevMarked = target;
  };

  const finish = () => {
    if (moveRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(moveRaf);
    }
    moveRaf = 0;
    row.classList.remove('crate-plan__row--dragging');
    mark(null);
    drag = null;
  };

  const applyMove = (clientY) => {
    if (!drag || !drag.active) return;
    const scrollDelta = (scrollHost?.scrollTop ?? 0) - drag.startScrollTop;
    drag.target = dropIndex(drag.rects, index, clientY + scrollDelta);
    mark(drag.target);
  };

  row.addEventListener('pointerdown', (event) => {
    // Primary button only, and never from one of the row's own buttons.
    if (event.button > 0 || event.target?.closest?.('button')) return;
    drag = { y: event.clientY, active: false, target: index, rects: null, startScrollTop: 0 };
    try {
      row.setPointerCapture?.(event.pointerId);
    } catch {
      // Without capture the drag still works while the pointer stays over the list.
    }
  });

  row.addEventListener('pointermove', (event) => {
    if (!drag) return;
    if (!drag.active) {
      if (Math.abs(event.clientY - drag.y) < DRAG_THRESHOLD) return;
      drag.active = true;
      drag.startScrollTop = scrollHost?.scrollTop ?? 0;
      drag.rects = rows.map((node) => node.getBoundingClientRect());
      row.classList.add('crate-plan__row--dragging');
    }
    event.preventDefault?.();
    pendingClientY = event.clientY;
    if (typeof requestAnimationFrame === 'function') {
      if (!moveRaf) {
        moveRaf = requestAnimationFrame(() => {
          moveRaf = 0;
          applyMove(pendingClientY);
        });
      }
    } else {
      applyMove(pendingClientY);
    }
  });

  row.addEventListener('pointerup', () => {
    if (!drag) return;
    if (moveRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(moveRaf);
      moveRaf = 0;
      applyMove(pendingClientY);
    }
    const { active, target } = drag;
    finish();
    if (active) onDrop(target);
  });

  row.addEventListener('pointercancel', finish);
}
