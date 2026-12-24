import barlow400 from '@fontsource/barlow/files/barlow-latin-400-normal.woff2?url';
import barlow500 from '@fontsource/barlow/files/barlow-latin-500-normal.woff2?url';
import barlow600 from '@fontsource/barlow/files/barlow-latin-600-normal.woff2?url';
import condensed600 from '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2?url';
import condensed700 from '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2?url';

// Fonts ship inside the bundle (as data URLs) so the page never fetches from another host.
// Everything is set in Barlow (reading) and Barlow Condensed (headings, names, numbers, buttons, the board).
export const FONTS_READY: Promise<void> = (async () => {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const faces = [
    new FontFace('Barlow', `url(${barlow400})`, { weight: '400', display: 'swap' }),
    new FontFace('Barlow', `url(${barlow500})`, { weight: '500', display: 'swap' }),
    new FontFace('Barlow', `url(${barlow600})`, { weight: '600', display: 'swap' }),
    new FontFace('Barlow Condensed', `url(${condensed600})`, { weight: '600', display: 'swap' }),
    new FontFace('Barlow Condensed', `url(${condensed700})`, { weight: '700', display: 'swap' }),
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
