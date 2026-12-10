import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/styles/game.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

it('scopes every game rule under .game-mode', () => {
  const selectors = Array.from(css.matchAll(/([^{}]+)\{/g))
    .map(([, selector]) => selector.trim())
    .filter((selector) => !selector.startsWith('@'))
    .filter((selector) => !/^(from|to|\d+%)$/.test(selector));

  expect(selectors.length).toBeGreaterThan(10);
  for (const selector of selectors) {
    for (const part of selector.split(',')) {
      expect(part.trim()).toMatch(/^\.game-mode(?:__[\w-]+)?(?=$|[\s.:[>+~])/);
    }
  }
});

it('names global animations and fonts for this game only', () => {
  for (const [, name] of css.matchAll(/@keyframes\s+([\w-]+)/g)) {
    expect(name).toMatch(/^game-mode-/);
  }
  for (const [, family] of css.matchAll(/@font-face\s*\{[^}]*font-family:\s*"([^"]+)"/g)) {
    expect(family).toMatch(/^Solleone /);
  }
});
