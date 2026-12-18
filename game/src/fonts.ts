import interUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
import unbounded700 from '@fontsource/unbounded/files/unbounded-latin-700-normal.woff2?url';
import unbounded800 from '@fontsource/unbounded/files/unbounded-latin-800-normal.woff2?url';
import lilita from '@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2?url';
import fredoka from '@fontsource-variable/fredoka/files/fredoka-latin-wght-normal.woff2?url';

// Fonts ship inside the bundle (as data URLs) so the page never fetches from another host.
export const FONTS_READY: Promise<void> = (async () => {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const faces = [
    new FontFace('Inter Variable', `url(${interUrl})`, { weight: '100 900', display: 'swap' }),
    new FontFace('Unbounded', `url(${unbounded700})`, { weight: '700', display: 'swap' }),
    new FontFace('Unbounded', `url(${unbounded800})`, { weight: '800', display: 'swap' }),
    new FontFace('Lilita One', `url(${lilita})`, { weight: '400', display: 'swap' }),
    new FontFace('Fredoka', `url(${fredoka})`, { weight: '300 700', display: 'swap' }),
  ];
  await Promise.all(
    faces.map((f) =>
      f
        .load()
        .then((loaded) => document.fonts.add(loaded))
        .catch(() => undefined),
    ),
  );
})();
