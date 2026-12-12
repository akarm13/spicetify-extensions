import featureCssText from '../styles/diaton.css';
import { initDesign } from './tokens.ts';

const STYLE_ID = 'crate-styles';

/**
 * Feature CSS. Lives in `src/styles/diaton.css` and reads tokens from `src/styles/tokens.css` only.
 */
export function featureCss() {
  return featureCssText;
}

export function initStyles() {
  initDesign();

  let sheet = document.getElementById(STYLE_ID);
  if (!sheet) {
    sheet = document.createElement('style');
    sheet.id = STYLE_ID;
    document.head.appendChild(sheet);
  }
  sheet.textContent = featureCss();
}
