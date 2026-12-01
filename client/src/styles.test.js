import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const css = fs.readFileSync(path.join(here, 'styles.css'), 'utf8');

function rule(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  return match ? match[1] : '';
}

describe('search suggestions layout', () => {
  it('does not clip the hero, so the suggestions panel can overlay the results', () => {
    const hero = rule('.hero');
    expect(hero).not.toBe('');
    expect(hero).not.toMatch(/overflow\s*:\s*(hidden|clip)\b/);
  });

  it('renders the suggestions panel as an absolutely positioned overlay', () => {
    const panel = rule('.searchbox__panel');
    expect(panel).toMatch(/position\s*:\s*absolute\b/);
    expect(panel).toMatch(/z-index\s*:\s*\d+/);
  });
});
