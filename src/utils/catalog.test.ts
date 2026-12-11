import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeScrollProgress,
  findContextLeaks,
  findFirstIllustratedIndex,
  flattenCatalogStories,
  getIllustratedEntries,
  getScriptedEntries,
  resolveBookTargetIndex,
  resolveInitialStoryIndex,
  splitSpeakerLine,
  type SeriesCatalog,
} from './catalog';

const catalogPath = path.resolve(process.cwd(), 'docs/data/series.json');
const catalog: SeriesCatalog = JSON.parse(fs.readFileSync(catalogPath, 'utf-8'));

test('series catalog contains exactly 10 books and 100 stories with ambit and unique styles', () => {
  assert.equal(catalog.books.length, 10);
  const styles = new Set<string>();
  for (const book of catalog.books) {
    assert.equal(book.stories.length, 10, `Book ${book.id} should have 10 stories`);
    for (const story of book.stories) {
      assert.ok(story.ambit && story.ambit.length > 5, `${story.id} missing ambit`);
      assert.ok(story.style && story.style.length > 8, `${story.id} missing style`);
      assert.ok(!styles.has(story.style), `Duplicate style in ${story.id}: ${story.style}`);
      styles.add(story.style);
    }
  }
  assert.equal(flattenCatalogStories(catalog).length, 100);
});

test('all 100 stories across all 10 books are complete and readable (3 illustrated + 97 full 14-scene storyboards)', () => {
  const illustrated = getIllustratedEntries(catalog);
  const scripted = getScriptedEntries(catalog);
  assert.equal(illustrated.length, 3, 'Expected 3 illustrated stories');
  assert.equal(scripted.length, 97, 'Expected all 97 remaining stories to have 14-scene storyboards');

  for (const book of catalog.books) {
    const readyInBook = book.stories.filter(
      (s) => s.pages.length === 14 || (s.scenes?.length ?? 0) === 14
    );
    assert.equal(readyInBook.length, 10, `Book ${book.id} should have 10/10 readable stories`);
  }

  const englishLayoutJargon = /\b(\d-panel|grid|inset|widescreen|spread|glitch|slash|staggered|flow|blueprint|layout|stack|strip|overlay|silhouette|recovery|composition|quartet|jagged|border-breaking|halftone)\b/i;

  for (const { story } of scripted) {
    assert.ok(story.palette && story.palette.length > 3, `${story.id} missing palette`);
    assert.ok(story.visualFormat && story.visualFormat.length > 5, `${story.id} missing visualFormat`);
    assert.equal(story.scenes?.length, 14, `${story.id} should have 14 scenes`);
    for (const sc of story.scenes ?? []) {
      assert.ok(sc.scene.length > 10, `${story.id} page ${sc.page} missing scene beat`);
      assert.ok(!JSON.stringify(sc).includes('—'), `${story.id} page ${sc.page} contains em-dash`);
      assert.ok(
        sc.layoutType && !englishLayoutJargon.test(sc.layoutType),
        `${story.id} page ${sc.page} has English layoutType: ${sc.layoutType}`
      );
    }
  }
});

test('all 100 production scene_state_ledger and reference_manifest files exist and pass structural gates', () => {
  const flat = flattenCatalogStories(catalog);
  for (const { book, story } of flat) {
    const bookDir = path.resolve(process.cwd(), 'production', `libro-${String(book.number).padStart(2, '0')}`);
    const ledgerPath = path.join(bookDir, `${story.id}_scene_state_ledger.json`);
    const manifestPath = path.join(bookDir, `${story.id}_reference_manifest.json`);

    assert.ok(fs.existsSync(ledgerPath), `Missing ledger: ${ledgerPath}`);
    assert.ok(fs.existsSync(manifestPath), `Missing manifest: ${manifestPath}`);

    const ledger = JSON.parse(fs.readFileSync(ledgerPath, 'utf-8'));
    assert.equal(ledger.pages?.length, 14, `Ledger ${story.id} must have 14 pages`);
    assert.ok(!JSON.stringify(ledger).includes('—'), `Ledger ${story.id} contains em-dash`);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    assert.ok(!JSON.stringify(manifest).includes('—'), `Manifest ${story.id} contains em-dash`);

    if (story.pages.length === 0) {
      assert.ok(
        manifest.foundry_prompts?.cast && manifest.foundry_prompts?.env_main,
        `Manifest ${story.id} missing Foundry cast/env prompts`
      );
      assert.equal(manifest.page_prompts?.length, 14, `Manifest ${story.id} must have 14 pre-compiled page prompts`);
    }
  }
});

test('series catalog and all scripted story scenes have zero context leaks', () => {
  const leaks = findContextLeaks(catalog);
  assert.deepEqual(leaks, []);
});

test('routing helpers select illustrated or scripted targets cleanly', () => {
  const firstIdx = findFirstIllustratedIndex(catalog);
  assert.ok(firstIdx >= 0 && firstIdx < 100);
  assert.equal(resolveInitialStoryIndex(catalog, 'l2-h06', 'l1-h01'), 15);
  assert.equal(resolveInitialStoryIndex(catalog, '', 'l1-h03'), 2);
  assert.equal(resolveInitialStoryIndex(catalog, 'missing', null), firstIdx);

  const flat = flattenCatalogStories(catalog);
  assert.equal(flat[resolveBookTargetIndex(flat, 'libro-04')].story.id, 'l4-h01');
  assert.equal(flat[resolveBookTargetIndex(flat, 'libro-10')].story.id, 'l10-h01');
});

test('splitSpeakerLine and computeScrollProgress behave accurately', () => {
  assert.deepEqual(splitSpeakerLine("Elena: 'Hola.'"), { speaker: 'Elena', speech: "'Hola.'" });
  assert.deepEqual(splitSpeakerLine('Sin dos puntos'), { speaker: null, speech: 'Sin dos puntos' });
  assert.equal(computeScrollProgress(0, 1000, 1200), 0);
  assert.equal(computeScrollProgress(500, 2000, 1000), 0.5);
  assert.equal(computeScrollProgress(1500, 2000, 1000), 1);
  assert.equal(computeScrollProgress(-20, 2000, 1000), 0);
});

test('all wired story page files exist on disk under docs/', () => {
  const illustrated = getIllustratedEntries(catalog);
  for (const { story } of illustrated) {
    assert.equal(story.pages.length, 14, `${story.id} should have 14 pages`);
    for (const relPath of story.pages) {
      const normalized = relPath.replace(/^\.\//, '');
      const absPath = path.resolve(process.cwd(), 'docs', normalized);
      assert.ok(fs.existsSync(absPath), `Missing page asset: ${absPath}`);
      assert.ok(fs.statSync(absPath).size > 1000, `Empty/corrupt page asset: ${absPath}`);
    }
  }
});
