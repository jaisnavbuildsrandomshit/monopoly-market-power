import interUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
import antonUrl from '@fontsource/anton/files/anton-latin-400-normal.woff2?url';
import bangersUrl from '@fontsource/bangers/files/bangers-latin-400-normal.woff2?url';
import bricolageUrl from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?url';

// Fonts ship inside the bundle (as data URLs) so the page never fetches from another host.
// Anton shouts (names, titles, prices, signs), Bangers makes the noises (KA-CHING!), Bricolage Grotesque
// speaks (balloons and headings) and Inter does the reading and the money (tabular figures).
export const FONTS_READY: Promise<void> = (async () => {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const faces = [
    new FontFace('Inter Variable', `url(${interUrl})`, { weight: '100 900', display: 'swap' }),
    new FontFace('Anton', `url(${antonUrl})`, { weight: '400', display: 'swap' }),
    new FontFace('Bangers', `url(${bangersUrl})`, { weight: '400', display: 'swap' }),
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
