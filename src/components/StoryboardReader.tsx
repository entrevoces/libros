import { splitSpeakerLine, type Book, type Story } from '../utils/catalog';

interface StoryEntry {
  index: number;
  book: Book;
  story: Story;
}

interface StoryboardReaderProps {
  story: Story;
  illustratedEntries: StoryEntry[];
  onSelectIndex: (idx: number) => void;
}

interface PaletteStyle {
  accentBorder: string;
  accentText: string;
  cardBg: string;
  balloonBg: string;
  sfxBg: string;
  headerBg: string;
}

const PALETTE_STYLES: Record<string, PaletteStyle> = {
  'risograph-cadmium': {
    accentBorder: 'border-l-4 border-l-[#d4a017] border-[#1c1b19]/16 dark:border-l-[#f0c438] dark:border-[#f5f1e8]/16',
    accentText: 'text-[#8a6500] dark:text-[#f0c438]',
    cardBg: 'bg-[#f8f4e8] dark:bg-[#1e1d19]',
    balloonBg: 'bg-[#fffdf6] dark:bg-[#27251f] border-[#d4a017]/40',
    sfxBg: 'bg-[#f0c438] text-[#1c1b19]',
    headerBg: 'bg-[#f4ebd0]/65 dark:bg-[#2a271c]',
  },
  'swiss-vermilion': {
    accentBorder: 'border-l-4 border-l-[#c83e2b] border-[#1c1b19]/16 dark:border-l-[#ef6b57] dark:border-[#f5f1e8]/16',
    accentText: 'text-[#a82d1c] dark:text-[#f28474]',
    cardBg: 'bg-[#f7f4ed] dark:bg-[#1d1c1a]',
    balloonBg: 'bg-white dark:bg-[#262522] border-[#c83e2b]/30',
    sfxBg: 'bg-[#c83e2b] text-[#f9f7f2]',
    headerBg: 'bg-[#f3e7e3]/70 dark:bg-[#291e1c]',
  },
  'woodcut-terracotta': {
    accentBorder: 'border-l-4 border-l-[#9e472a] border-[#1c1b19]/18 dark:border-l-[#d97754] dark:border-[#f5f1e8]/18',
    accentText: 'text-[#84381f] dark:text-[#e38b6b]',
    cardBg: 'bg-[#f2ebe0] dark:bg-[#1e1a17]',
    balloonBg: 'bg-[#faf6ee] dark:bg-[#28221e] border-[#9e472a]/35',
    sfxBg: 'bg-[#9e472a] text-[#f9f7f2]',
    headerBg: 'bg-[#eadccf]/80 dark:bg-[#28211b]',
  },
  'sumi-manga': {
    accentBorder: 'border-l-4 border-l-[#2d3a40] border-[#1c1b19]/16 dark:border-l-[#9fb4be] dark:border-[#f5f1e8]/16',
    accentText: 'text-[#2d3a40] dark:text-[#b4c6cf]',
    cardBg: 'bg-[#f7f5ef] dark:bg-[#191b1c]',
    balloonBg: 'bg-[#fcfbf8] dark:bg-[#222628] border-[#2d3a40]/25',
    sfxBg: 'bg-[#2d3a40] text-[#f7f5ef] dark:bg-[#b4c6cf] dark:text-[#151412]',
    headerBg: 'bg-[#eae6dc]/60 dark:bg-[#202426]',
  },
  'rose-gouache': {
    accentBorder: 'border-l-4 border-l-[#b26356] border-[#1c1b19]/14 dark:border-l-[#df8f82] dark:border-[#f5f1e8]/16',
    accentText: 'text-[#8c473b] dark:text-[#e4a094]',
    cardBg: 'bg-[#f8f1eb] dark:bg-[#1f1b19]',
    balloonBg: 'bg-[#fffaf6] dark:bg-[#282220] border-[#b26356]/30',
    sfxBg: 'bg-[#b26356] text-[#fffaf6]',
    headerBg: 'bg-[#f1e2dc]/70 dark:bg-[#2a211f]',
  },
  'cyanotype-lavender': {
    accentBorder: 'border-l-4 border-l-[#546287] border-[#1c1b19]/12 dark:border-l-[#99a9d1] dark:border-[#f5f1e8]/14',
    accentText: 'text-[#424f72] dark:text-[#abb9dc]',
    cardBg: 'bg-[#f4f3f7] dark:bg-[#191a1f]',
    balloonBg: 'bg-[#fbfbfd] dark:bg-[#22232b] border-[#546287]/25',
    sfxBg: 'bg-[#546287] text-[#f8f8fc]',
    headerBg: 'bg-[#e6e7ef]/70 dark:bg-[#20222b]',
  },
  'mint-satire': {
    accentBorder: 'border-l-4 border-l-[#3a6b59] border-[#1c1b19]/16 dark:border-l-[#7db8a2] dark:border-[#f5f1e8]/16',
    accentText: 'text-[#2c5445] dark:text-[#8ec4af]',
    cardBg: 'bg-[#eff3ee] dark:bg-[#181d1a]',
    balloonBg: 'bg-[#fafcf9] dark:bg-[#212824] border-[#3a6b59]/30',
    sfxBg: 'bg-[#3a6b59] text-[#f6faf7]',
    headerBg: 'bg-[#e0e8df]/75 dark:bg-[#1e2621]',
  },
  'cyan-noir': {
    accentBorder: 'border-l-4 border-l-[#256d85] border-[#1c1b19]/16 dark:border-l-[#58b4d1] dark:border-[#f5f1e8]/16',
    accentText: 'text-[#1c5569] dark:text-[#75c5df]',
    cardBg: 'bg-[#eef2f4] dark:bg-[#161a1d]',
    balloonBg: 'bg-[#f9fbfc] dark:bg-[#1f262b] border-[#256d85]/30',
    sfxBg: 'bg-[#1c5569] text-[#f5f9fb] dark:bg-[#58b4d1] dark:text-[#111518]',
    headerBg: 'bg-[#dfe7eb]/75 dark:bg-[#1c2328]',
  },
  'oxide-noir': {
    accentBorder: 'border-l-4 border-l-[#992b2b] border-[#1c1b19]/18 dark:border-l-[#dc6b6b] dark:border-[#f5f1e8]/18',
    accentText: 'text-[#822121] dark:text-[#e58585]',
    cardBg: 'bg-[#f2efeb] dark:bg-[#1a1616]',
    balloonBg: 'bg-[#fcfaf8] dark:bg-[#241e1e] border-[#992b2b]/35',
    sfxBg: 'bg-[#992b2b] text-[#fcfaf8]',
    headerBg: 'bg-[#e7dedc]/75 dark:bg-[#261c1c]',
  },
  'bd-slate': {
    accentBorder: 'border-l-4 border-l-[#3b5263] border-[#1c1b19]/16 dark:border-l-[#89a5ba] dark:border-[#f5f1e8]/16',
    accentText: 'text-[#2c404f] dark:text-[#9eb7c9]',
    cardBg: 'bg-[#f2f1ec] dark:bg-[#191b1d]',
    balloonBg: 'bg-[#fbfaf7] dark:bg-[#222529] border-[#3b5263]/30',
    sfxBg: 'bg-[#3b5263] text-[#f9f8f4]',
    headerBg: 'bg-[#e4e5e1]/75 dark:bg-[#202327]',
  },
  'slate-ink': {
    accentBorder: 'border-l-4 border-l-[#475b6d] border-[#1c1b19]/16 dark:border-l-[#96b0c4] dark:border-[#f5f1e8]/16',
    accentText: 'text-[#354654] dark:text-[#adc4d6]',
    cardBg: 'bg-[#f2f1ec] dark:bg-[#191b1d]',
    balloonBg: 'bg-[#faf8f3] dark:bg-[#222528] border-[#475b6d]/30',
    sfxBg: 'bg-[#2d3e4c] text-[#f9f7f2] dark:bg-[#96b0c4] dark:text-[#14171a]',
    headerBg: 'bg-[#e5e7e3]/75 dark:bg-[#202327]',
  },
  'sage-gouache': {
    accentBorder: 'border-l-4 border-l-[#4f6d65] border-[#1c1b19]/14 dark:border-l-[#8fb3a8] dark:border-[#f5f1e8]/16',
    accentText: 'text-[#39524b] dark:text-[#9ec0b6]',
    cardBg: 'bg-[#f2eee5] dark:bg-[#1c1b18]',
    balloonBg: 'bg-[#faf7f0] dark:bg-[#252420] border-[#4f6d65]/28',
    sfxBg: 'bg-[#39524b] text-[#f9f7f2] dark:bg-[#8fb3a8] dark:text-[#151412]',
    headerBg: 'bg-[#e7e1d4]/70 dark:bg-[#23221d]',
  },
};

const DEFAULT_PALETTE: PaletteStyle = {
  accentBorder: 'border-l-4 border-l-[#4f6d65] border-[#1c1b19]/14 dark:border-l-[#8fb3a8] dark:border-[#f5f1e8]/16',
  accentText: 'text-[#39524b] dark:text-[#9ec0b6]',
  cardBg: 'bg-[#f2eee5] dark:bg-[#1c1b18]',
  balloonBg: 'bg-[#faf7f0] dark:bg-[#252420] border-[#4f6d65]/28',
  sfxBg: 'bg-[#223843] text-[#f9f7f2] dark:bg-[#d8c8ad] dark:text-[#151412]',
  headerBg: 'bg-[#e7e1d4]/70 dark:bg-[#23221d]',
};

function getWidthClass(aspectRatio?: string): string {
  if (aspectRatio === '16:9' || aspectRatio === '3:2') {
    return 'max-w-[920px]';
  }
  if (aspectRatio === '2:3') {
    return 'max-w-[620px]';
  }
  return 'max-w-[760px]';
}

function getRatioLabel(aspectRatio?: string): string | null {
  if (aspectRatio === '16:9' || aspectRatio === '3:2') {
    return `Panorámica ${aspectRatio}`;
  }
  if (aspectRatio === '2:3') {
    return 'Tira vertical 2:3';
  }
  return null;
}

export default function StoryboardReader({
  story,
  illustratedEntries,
  onSelectIndex,
}: StoryboardReaderProps) {
  const scenes = story.scenes ?? [];
  const theme = (story.palette && PALETTE_STYLES[story.palette]) || DEFAULT_PALETTE;

  return (
    <div className="w-full flex flex-col items-center gap-5">
      <div
        className={`w-full max-w-[760px] rounded-md px-4 py-3 border border-[#1c1b19]/12 dark:border-[#f5f1e8]/14 ${theme.headerBg} flex flex-wrap items-center justify-between gap-2 text-xs`}
      >
        <span className={`font-semibold ${theme.accentText}`}>
          {story.visualFormat ?? 'Guion gráfico completo'}
        </span>
        <span className="text-[#5c574f] dark:text-[#a69f93]">
          {`${scenes.length} escenas narrativas · Ilustraciones en mesa de dibujo`}
        </span>
      </div>

      {scenes.map((sc) => {
        const widthClass = getWidthClass(sc.aspectRatio);
        const ratioLabel = getRatioLabel(sc.aspectRatio);
        const isSilent = sc.lines.length === 0 && (!sc.sfx || sc.sfx.length === 0);

        return (
          <article
            key={`${story.id}-scene-${sc.page}`}
            className={`w-full ${widthClass} rounded-lg border ${theme.accentBorder} ${theme.cardBg} shadow-[0_6px_22px_rgba(28,27,25,0.06)] dark:shadow-[0_10px_26px_rgba(0,0,0,0.38)] px-5 py-4 md:px-6 md:py-5 transition-colors`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <span
                  className={`text-base md:text-lg font-bold tabular-nums shrink-0 ${theme.accentText}`}
                  style={{ fontFamily: '"Iowan Old Style", "Palatino Linotype", Georgia, serif' }}
                >
                  {String(sc.page).padStart(2, '0')}
                </span>
                {sc.layoutType && (
                  <span className="text-xs text-[#5c574f] dark:text-[#a69f93] truncate">
                    {sc.layoutType}
                  </span>
                )}
              </div>
              {ratioLabel && (
                <span className="text-[11px] font-medium text-[#5c574f] dark:text-[#a69f93] whitespace-nowrap">
                  {ratioLabel}
                </span>
              )}
            </div>

            <p className="text-[15px] md:text-base font-medium leading-relaxed text-[#1c1b19] dark:text-[#eeeae0] mb-2">
              {sc.scene}
            </p>

            {sc.visualConcept && (
              <p className="text-xs md:text-sm italic text-[#5c574f] dark:text-[#a69f93] mb-3.5">
                {sc.visualConcept}
              </p>
            )}

            {(sc.sfx && sc.sfx.length > 0) || sc.lines.length > 0 ? (
              <div className="flex flex-col gap-2">
                {sc.sfx && sc.sfx.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-1">
                    {sc.sfx.map((fx, fxIdx) => (
                      <span
                        key={fxIdx}
                        className={`inline-block px-2.5 py-0.5 text-xs font-extrabold tracking-wide rounded ${theme.sfxBg}`}
                      >
                        {fx}
                      </span>
                    ))}
                  </div>
                )}

                {sc.lines.map((line, lIdx) => {
                  const { speaker, speech } = splitSpeakerLine(line);
                  return (
                    <div
                      key={lIdx}
                      className={`rounded-md border px-3.5 py-2 text-sm leading-snug ${theme.balloonBg}`}
                    >
                      {speaker ? (
                        <>
                          <span className={`font-bold mr-1.5 ${theme.accentText}`}>
                            {`${speaker}:`}
                          </span>
                          <span className="text-[#1c1b19] dark:text-[#eeeae0]">{speech}</span>
                        </>
                      ) : (
                        <span className="text-[#1c1b19] dark:text-[#eeeae0]">{speech}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : isSilent ? (
              <p className="text-xs tracking-wide uppercase text-[#5c574f]/75 dark:text-[#a69f93]/75 pt-1">
                Silencio visual
              </p>
            ) : null}
          </article>
        );
      })}

      {illustratedEntries.length > 0 && (
        <aside className="w-full max-w-[760px] mt-3 rounded-lg border border-[#1c1b19]/12 dark:border-[#f5f1e8]/14 bg-[#ece6d9]/65 dark:bg-[#1f1e1b] p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#5c574f] dark:text-[#a69f93] mb-3">
            También puedes leer las entregas ya ilustradas
          </p>
          <div className="grid sm:grid-cols-3 gap-2.5">
            {illustratedEntries.map(({ index, book, story: item }) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectIndex(index)}
                className="rounded-md border border-[#1c1b19]/14 dark:border-[#f5f1e8]/16 bg-[#f5f1e8] dark:bg-[#151412] px-3.5 py-2.5 text-left hover:border-[#223843] dark:hover:border-[#d8c8ad] transition-colors"
              >
                <span className="block text-[11px] text-[#5c574f] dark:text-[#a69f93]">
                  {`Libro ${book.number} · ${item.pages.length} págs.`}
                </span>
                <span className="block text-sm font-semibold truncate">{item.title}</span>
              </button>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
}
