export interface StoryScene {
  page: number;
  aspectRatio?: string;
  layoutType?: string;
  scene: string;
  visualConcept?: string;
  intensity?: number;
  lines: string[];
  sfx?: string[];
}

export interface Story {
  id: string;
  title: string;
  ambit?: string;
  style?: string;
  visualFormat?: string;
  palette?: string;
  summary: string;
  pages: string[];
  scenes?: StoryScene[];
}

export interface Book {
  id: string;
  number: number;
  title: string;
  premise: string;
  stories: Story[];
}

export interface SeriesCatalog {
  seriesTitle: string;
  seriesTagline: string;
  books: Book[];
}

const FORBIDDEN_CONTEXT_LEAK_PATTERNS = [
  /\bCHIA\b/,
  /\bSAY NO\b/,
  /\bCALL\b/,
  /\bNCIHC\b/,
  /\bOHA\b/,
  /\bHIPAA\b/,
  /\bCLAS\b/,
  /\bACA\b/,
  /\bSLT\b/,
  /\bRoat\b/i,
  /\bMikkelson\b/i,
  /\bLeonard\b/i,
  /\bCrezee\b/i,
  /\bOrtega\b/i,
  /\bFrazier\b/i,
  /\bFern[aá]ndez\b/i,
  /\bz-library\b/i,
  /\b1lib\b/i,
  /\bLecci[oó]n profesional\b/i,
];

export function flattenCatalogStories(catalog: SeriesCatalog): Array<{ book: Book; story: Story }> {
  return catalog.books.flatMap((book) => book.stories.map((story) => ({ book, story })));
}

export function isStoryIllustrated(story: Story): boolean {
  return Array.isArray(story.pages) && story.pages.length > 0;
}

export function isStoryScripted(story: Story): boolean {
  return !isStoryIllustrated(story) && Array.isArray(story.scenes) && story.scenes.length > 0;
}

export function isStoryReadable(story: Story): boolean {
  return isStoryIllustrated(story) || isStoryScripted(story);
}

export function findFirstIllustratedIndex(catalog: SeriesCatalog): number {
  const flat = flattenCatalogStories(catalog);
  const idx = flat.findIndex((entry) => isStoryIllustrated(entry.story));
  return idx === -1 ? 0 : idx;
}

export function getIllustratedEntries(catalog: SeriesCatalog): Array<{ index: number; book: Book; story: Story }> {
  return flattenCatalogStories(catalog)
    .map((entry, index) => ({ index, book: entry.book, story: entry.story }))
    .filter((entry) => isStoryIllustrated(entry.story));
}

export function getScriptedEntries(catalog: SeriesCatalog): Array<{ index: number; book: Book; story: Story }> {
  return flattenCatalogStories(catalog)
    .map((entry, index) => ({ index, book: entry.book, story: entry.story }))
    .filter((entry) => isStoryScripted(entry.story));
}

export function resolveBookTargetIndex(
  flat: Array<{ book: Book; story: Story }>,
  bookId: string
): number {
  const illustratedIdx = flat.findIndex(
    (entry) => entry.book.id === bookId && isStoryIllustrated(entry.story)
  );
  if (illustratedIdx !== -1) return illustratedIdx;

  const scriptedIdx = flat.findIndex(
    (entry) => entry.book.id === bookId && isStoryScripted(entry.story)
  );
  if (scriptedIdx !== -1) return scriptedIdx;

  const fallbackIdx = flat.findIndex((entry) => entry.book.id === bookId);
  return Math.max(0, fallbackIdx);
}

export function resolveInitialStoryIndex(
  catalog: SeriesCatalog,
  hashId: string,
  savedStoryId: string | null
): number {
  const flat = flattenCatalogStories(catalog);
  if (hashId) {
    const hashIdx = flat.findIndex((entry) => entry.story.id === hashId);
    if (hashIdx !== -1) return hashIdx;
  }
  if (savedStoryId) {
    const savedIdx = flat.findIndex((entry) => entry.story.id === savedStoryId);
    if (savedIdx !== -1) return savedIdx;
  }
  return findFirstIllustratedIndex(catalog);
}

export function computeScrollProgress(scrollY: number, scrollHeight: number, clientHeight: number): number {
  const maxScroll = scrollHeight - clientHeight;
  if (maxScroll <= 0) return 0;
  return Math.max(0, Math.min(1, scrollY / maxScroll));
}

export function splitSpeakerLine(line: string): { speaker: string | null; speech: string } {
  const match = line.match(/^([^:]{2,42}):\s*(.+)$/);
  if (!match) {
    return { speaker: null, speech: line };
  }
  return {
    speaker: match[1].trim(),
    speech: match[2].trim(),
  };
}

export function findContextLeaks(catalog: SeriesCatalog): string[] {
  const leaks: string[] = [];
  const checkText = (label: string, value?: string) => {
    if (!value) return;
    for (const pattern of FORBIDDEN_CONTEXT_LEAK_PATTERNS) {
      if (pattern.test(value)) {
        leaks.push(`${label}: matched ${pattern}`);
      }
    }
  };
  checkText('seriesTitle', catalog.seriesTitle);
  checkText('seriesTagline', catalog.seriesTagline);
  for (const book of catalog.books) {
    checkText(`book:${book.id}:title`, book.title);
    checkText(`book:${book.id}:premise`, book.premise);
    for (const story of book.stories) {
      checkText(`story:${story.id}:title`, story.title);
      checkText(`story:${story.id}:ambit`, story.ambit);
      checkText(`story:${story.id}:style`, story.style);
      checkText(`story:${story.id}:visualFormat`, story.visualFormat);
      checkText(`story:${story.id}:summary`, story.summary);
      for (const scene of story.scenes ?? []) {
        const prefix = `story:${story.id}:p${scene.page}`;
        checkText(`${prefix}:scene`, scene.scene);
        checkText(`${prefix}:visualConcept`, scene.visualConcept);
        checkText(`${prefix}:layoutType`, scene.layoutType);
        scene.lines.forEach((l, i) => checkText(`${prefix}:line${i}`, l));
        (scene.sfx ?? []).forEach((s, i) => checkText(`${prefix}:sfx${i}`, s));
      }
    }
  }
  return leaks;
}
