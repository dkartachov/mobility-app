/// <reference types="node" />

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'test-utils' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe('navigation', () => {
  // `router.push` adds a screen even when it's already on top, so a quick double tap opened it
  // twice. `router.navigate` opens it once. Tests can still push to set up a screen.
  it('opens screens with router.navigate, never router.push', () => {
    const pushing = sourceFiles(SRC).filter((path) => /router\.push\(/.test(readFileSync(path, 'utf8')));
    expect(pushing.map((path) => path.slice(SRC.length + 1))).toEqual([]);
  });
});
