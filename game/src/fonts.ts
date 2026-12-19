import interUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
import bricolageUrl from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?url';

// Fonts ship inside the bundle (as data URLs) so the page never fetches from another host.
// Bricolage Grotesque carries the display voice (wordmark, headings, signs on the model city);
// Inter does the reading and the money (tabular figures).
export const FONTS_READY: Promise<void> = (async () => {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const faces = [
    new FontFace('Inter Variable', `url(${interUrl})`, { weight: '100 900', display: 'swap' }),
    new FontFace('Bricolage Grotesque', `url(${bricolageUrl})`, { weight: '200 800', display: 'swap' }),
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
