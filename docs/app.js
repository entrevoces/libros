(function () {
  const select = document.getElementById('story-select');
  const pages = document.getElementById('pages');
  const message = document.getElementById('reader-message');
  const localComicId = /^l(\d+)-(h|c)\d+$/;
  const localComicBooks = new Set([1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15]);

  let stories = [];
  let activeIndex = 0;

  function localPages(storyId) {
    const match = storyId.match(localComicId);
    if (!match) return [];

    const bookNumber = match[1].padStart(2, '0');
    const pageCount = match[2] === 'c' ? 1 : 14;
    return Array.from({ length: pageCount }, function (_, index) {
      const page = String(index + 1).padStart(2, '0');
      return './comics/libro-' + bookNumber + '/' + storyId + '/p' + page + '.jpg';
    });
  }

  function localStories(catalog) {
    const seen = new Set();
    const result = [];

    catalog.books.forEach(function (book) {
      book.stories.forEach(function (story) {
        const match = story.id.match(localComicId);
        if (!match || !localComicBooks.has(Number(match[1])) || seen.has(story.id)) return;
        seen.add(story.id);
        result.push({ id: story.id, title: story.title, pages: localPages(story.id) });
      });
    });

    return result;
  }

  function render() {
    const story = stories[activeIndex];
    if (!story) return;

    select.value = story.id;
    window.history.replaceState(null, '', '#' + story.id);
    pages.replaceChildren();
    message.hidden = true;

    story.pages.forEach(function (src, index) {
      const image = document.createElement('img');
      image.src = src;
      image.alt = story.title + ', página ' + (index + 1);
      image.loading = index < 2 ? 'eager' : 'lazy';
      image.decoding = 'async';
      pages.appendChild(image);
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function selectStory(index) {
    if (index < 0 || index >= stories.length || index === activeIndex) return;
    activeIndex = index;
    render();
  }

  select.addEventListener('change', function () {
    selectStory(stories.findIndex(function (story) { return story.id === select.value; }));
  });

  window.addEventListener('keydown', function (event) {
    const tag = event.target && event.target.tagName;
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return;

    const previous = event.key === 'ArrowLeft' || event.key === 'ArrowUp' || event.key === 'PageUp';
    const next = event.key === 'ArrowRight' || event.key === 'ArrowDown' || event.key === 'PageDown';
    if (!previous && !next) return;

    event.preventDefault();
    selectStory(activeIndex + (previous ? -1 : 1));
  });

  fetch('./data/series.json')
    .then(function (response) {
      if (!response.ok) throw new Error('Catalog unavailable');
      return response.json();
    })
    .then(function (catalog) {
      stories = localStories(catalog);
      select.replaceChildren();
      stories.forEach(function (story) {
        const option = document.createElement('option');
        option.value = story.id;
        option.textContent = story.title;
        select.appendChild(option);
      });
      select.disabled = stories.length === 0;

      const hashId = window.location.hash.slice(1);
      const hashIndex = stories.findIndex(function (story) { return story.id === hashId; });
      activeIndex = hashIndex >= 0 ? hashIndex : 0;
      render();
    })
    .catch(function () {
      message.textContent = 'No se pudo cargar el lector.';
      message.hidden = false;
    });
})();
