import { useEffect, useMemo, useState } from 'react';
import { flattenCatalogStories, type SeriesCatalog } from './utils/catalog';

interface ComicStory {
  id: string;
  title: string;
  pages: string[];
}

const LOCAL_COMIC_ID = /^l(\d+)-(h|c)\d+$/;
const LOCAL_COMIC_BOOKS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15]);

function buildComicStories(catalog: SeriesCatalog): ComicStory[] {
  const seen = new Set<string>();

  return flattenCatalogStories(catalog).flatMap(({ story }) => {
    const match = story.id.match(LOCAL_COMIC_ID);
    if (!match || !LOCAL_COMIC_BOOKS.has(Number(match[1])) || seen.has(story.id)) return [];

    seen.add(story.id);
    const bookNumber = match[1].padStart(2, '0');
    const pageCount = match[2] === 'c' ? 1 : 14;
    const pages = Array.from({ length: pageCount }, (_, index) => {
      const page = String(index + 1).padStart(2, '0');
      return `./comics/libro-${bookNumber}/${story.id}/p${page}.jpg`;
    });

    return [{ id: story.id, title: story.title, pages }];
  });
}

export default function App() {
  const [stories, setStories] = useState<ComicStory[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch('./data/series.json')
      .then((response) => {
        if (!response.ok) throw new Error('Catalog unavailable');
        return response.json() as Promise<SeriesCatalog>;
      })
      .then((catalog) => {
        const localStories = buildComicStories(catalog);
        setStories(localStories);

        const requestedId = window.location.hash.slice(1);
        const requestedIndex = localStories.findIndex((story) => story.id === requestedId);
        if (requestedIndex >= 0) setActiveIndex(requestedIndex);
      })
      .catch(() => setError(true));
  }, []);

  const current = stories[activeIndex] ?? null;

  const selectStory = (index: number) => {
    setActiveIndex(index);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!current) return;
    window.history.replaceState(null, '', `#${current.id}`);
  }, [current]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.tagName === 'SELECT' || target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') {
        return;
      }

      const isPrevious = event.key === 'ArrowLeft' || event.key === 'ArrowUp' || event.key === 'PageUp';
      const isNext = event.key === 'ArrowRight' || event.key === 'ArrowDown' || event.key === 'PageDown';
      if (!isPrevious && !isNext) return;

      const nextIndex = isPrevious
        ? Math.max(0, activeIndex - 1)
        : Math.min(stories.length - 1, activeIndex + 1);
      if (nextIndex === activeIndex) return;

      event.preventDefault();
      selectStory(nextIndex);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, stories.length]);

  const options = useMemo(
    () => stories.map((story, index) => ({ ...story, index })),
    [stories]
  );

  return (
    <div className="reader-shell">
      <header className="reader-toolbar">
        <label htmlFor="story-select">Historia</label>
        <select
          id="story-select"
          value={current?.id ?? ''}
          onChange={(event) => {
            const index = stories.findIndex((story) => story.id === event.target.value);
            if (index >= 0) selectStory(index);
          }}
          disabled={stories.length === 0}
        >
          {options.map((story) => (
            <option key={story.id} value={story.id}>
              {story.title}
            </option>
          ))}
        </select>
        <span className="keyboard-hint" aria-label="Usa las flechas para cambiar de historia">
          ← →
        </span>
      </header>

      <main className="comic-reader" aria-live="polite">
        {error ? (
          <p className="reader-message">No se pudo cargar el lector.</p>
        ) : current ? (
          <div className="pages">
            {current.pages.map((src, index) => (
              <img
                key={src}
                src={src}
                alt={`${current.title}, página ${index + 1}`}
                loading={index < 2 ? 'eager' : 'lazy'}
                decoding="async"
              />
            ))}
          </div>
        ) : (
          <p className="reader-message">Cargando…</p>
        )}
      </main>
    </div>
  );
}
