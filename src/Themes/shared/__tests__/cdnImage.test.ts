// `var`: jest.mock factories are hoisted above `let` declarations.
// eslint-disable-next-line no-var
var mockOverlay = false;
jest.mock('../../../login/api.tsx', () => ({
  __esModule: true,
  RELAY_ORIGIN: 'http://127.0.0.1:8788',
  isOverlayRoute: () => mockOverlay,
}));

// eslint-disable-next-line import/first
import { CDN_VARIANTS, WIRE_TRANSFORM, cdnVariant, cdnImg, directFromRelay, cdnFallback, installRelayImageFallback, relayMedia, siteImg } from '../cdnImage';

const C = 'https://res.cloudinary.com/dczgqqgdp/image/upload';

describe('cdnVariant', () => {
  afterEach(() => { mockOverlay = false; });

  test('contract values', () => {
    expect(CDN_VARIANTS).toEqual({
      logo: 'f_avif,q_auto:good,c_limit,w_256',
      flag: 'f_avif,q_auto:good,c_limit,w_128',
      photo: 'f_avif,q_auto:good,c_limit,w_512',
      photoLarge: 'f_avif,q_auto:good,c_limit,w_768',
      torLogo: 'f_avif,q_auto:good,c_limit,w_512',
    });
    expect(WIRE_TRANSFORM).toBe('f_auto,q_auto,c_limit,w_1920,h_1080');
  });

  test('adds the variant after /upload/ (versioned and unversioned)', () => {
    expect(cdnVariant(`${C}/v123/teams/logos/a.png`, 'logo')).toBe(`${C}/f_avif,q_auto:good,c_limit,w_256/v123/teams/logos/a.png`);
    expect(cdnVariant(`${C}/teams/flags/np.png`, 'flag')).toBe(`${C}/f_avif,q_auto:good,c_limit,w_128/teams/flags/np.png`);
    expect(cdnVariant(`${C}/v1/p.webp`, 'photo')).toBe(`${C}/f_avif,q_auto:good,c_limit,w_512/v1/p.webp`);
    expect(cdnVariant(`${C}/v1/p.webp`, 'photoLarge')).toBe(`${C}/f_avif,q_auto:good,c_limit,w_768/v1/p.webp`);
    expect(cdnVariant(`${C}/v1/t.png`, 'torLogo')).toBe(`${C}/f_avif,q_auto:good,c_limit,w_512/v1/t.png`);
  });

  test('strips the wire transform first', () => {
    expect(cdnVariant(`${C}/${WIRE_TRANSFORM}/v9/a.png`, 'logo')).toBe(`${C}/f_avif,q_auto:good,c_limit,w_256/v9/a.png`);
  });

  test('keeps a user transformation', () => {
    const withComma = `${C}/c_fill,w_300/v9/a.png`;
    expect(cdnVariant(withComma, 'logo')).toBe(withComma);
    const single = `${C}/e_trim/v9/a.png`;
    expect(cdnVariant(single, 'logo')).toBe(single);
    // wire transform stripped, then a user transform is left alone
    expect(cdnVariant(`${C}/${WIRE_TRANSFORM}/f_auto,q_auto/v9/a.png`, 'logo')).toBe(`${C}/f_auto,q_auto/v9/a.png`);
  });

  test('GIFs pass through (wire transform still stripped)', () => {
    expect(cdnVariant(`${C}/v1/tournaments/logos/x.gif`, 'torLogo')).toBe(`${C}/v1/tournaments/logos/x.gif`);
    expect(cdnVariant(`${C}/v1/x.GIF?x=1`, 'torLogo')).toBe(`${C}/v1/x.GIF?x=1`);
    expect(cdnVariant(`${C}/${WIRE_TRANSFORM}/v1/x.gif`, 'torLogo')).toBe(`${C}/v1/x.gif`);
  });

  test('non-Cloudinary URLs are untouched', () => {
    for (const u of ['/def_logo.png', '/def_char.avif', 'data:image/png;base64,AAAA', 'blob:http://x/1', 'https://flagcdn.com/w320/np.png', 'https://res.cloudinary.com/x/video/upload/v1/a.mp4']) {
      expect(cdnVariant(u, 'logo')).toBe(u);
    }
    expect(cdnVariant('', 'logo')).toBe('');
    expect(cdnVariant(undefined, 'logo')).toBeUndefined();
    expect(cdnVariant(null, 'logo')).toBeNull();
  });
});

describe('relayMedia / siteImg (tournament background, map pictures)', () => {
  afterEach(() => { mockOverlay = false; });
  const wrap = (u: string) => `http://127.0.0.1:8788/img?u=${encodeURIComponent(u)}`;

  test('not an overlay route: unchanged', () => {
    expect(relayMedia(`${C}/v1/bg.webp`)).toBe(`${C}/v1/bg.webp`);
    expect(siteImg('/theme4assets/eragnel.png')).toBe('/theme4assets/eragnel.png');
  });

  test('overlay route: stored background picture/video through the relay, as uploaded', () => {
    mockOverlay = true;
    const pic = `${C}/v1/tournaments/bg.webp`;
    const vid = 'https://res.cloudinary.com/dczgqqgdp/video/upload/v1/tournaments/bg.mp4';
    expect(relayMedia(pic)).toBe(wrap(pic));
    expect(relayMedia(vid)).toBe(wrap(vid));
    expect(directFromRelay(relayMedia(vid) as string)).toBe(vid);
    expect(relayMedia(`${C}/f_auto,q_auto/v1/a.png`)).toBe(`${C}/f_auto,q_auto/v1/a.png`);
    expect(relayMedia('https://example.com/bg.mp4')).toBe('https://example.com/bg.mp4');
    expect(relayMedia('')).toBe('');
  });

  test('overlay route: the site map pictures through the relay, nothing else', () => {
    mockOverlay = true;
    const origin = window.location.origin; // jsdom: http://localhost
    expect(siteImg('/theme4assets/eragnel.png')).toBe(wrap(`${origin}/theme4assets/eragnel.png`));
    expect(siteImg('/schedulePic/erag.avif')).toBe(wrap(`${origin}/schedulePic/erag.avif`));
    expect(siteImg('https://scoresync-v1.vercel.app/schedulePic/sanhok.jpg')).toBe(wrap('https://scoresync-v1.vercel.app/schedulePic/sanhok.jpg'));
    expect(siteImg('/static/js/main.js')).toBe('/static/js/main.js');
    expect(siteImg('/theme4assets/a.png?x=1')).toBe('/theme4assets/a.png?x=1');
    expect(siteImg('https://evil.example.com/theme4assets/a.png')).toBe('https://evil.example.com/theme4assets/a.png');
  });
});

describe('cdnImg / relay wrap', () => {
  afterEach(() => { mockOverlay = false; });

  test('not an overlay route: just the variant', () => {
    expect(cdnImg(`${C}/v1/a.png`, 'logo')).toBe(`${C}/f_avif,q_auto:good,c_limit,w_256/v1/a.png`);
  });

  test('overlay route: wrapped in the relay, Cloudinary only', () => {
    mockOverlay = true;
    const v = `${C}/f_avif,q_auto:good,c_limit,w_256/v1/a.png`;
    const wrapped = cdnImg(`${C}/v1/a.png`, 'logo');
    expect(wrapped).toBe(`http://127.0.0.1:8788/img?u=${encodeURIComponent(v)}`);
    expect(directFromRelay(wrapped as string)).toBe(v);
    expect(cdnImg('/def_logo.png', 'logo')).toBe('/def_logo.png');
    expect(cdnImg('https://example.com/a.png', 'logo')).toBe('https://example.com/a.png');
    expect(cdnImg('', 'logo')).toBe('');
  });

  test('directFromRelay ignores non-relay URLs', () => {
    expect(directFromRelay(`${C}/v1/a.png`)).toBeNull();
    expect(directFromRelay('/def_logo.png')).toBeNull();
    expect(directFromRelay(null)).toBeNull();
  });

  test('cdnFallback: relay → direct → fallback', () => {
    const img = document.createElement('img');
    const v = `${C}/f_avif,q_auto:good,c_limit,w_512/v1/p.png`;
    img.setAttribute('src', `http://127.0.0.1:8788/img?u=${encodeURIComponent(v)}`);
    const h = cdnFallback('/def_char.png');
    h({ currentTarget: img });
    expect(img.getAttribute('src')).toBe(v);
    h({ currentTarget: img });
    expect(img.getAttribute('src')).toBe('/def_char.png');
  });

  test('page-wide listener moves a failed relay image to its direct URL and stops the event', () => {
    const off = installRelayImageFallback(window);
    const img = document.createElement('img');
    document.body.appendChild(img);
    const v = `${C}/f_avif,q_auto:good,c_limit,w_512/v1/p.png`;
    img.setAttribute('src', `http://127.0.0.1:8788/img?u=${encodeURIComponent(v)}`);
    const own = jest.fn();
    img.addEventListener('error', own);
    img.dispatchEvent(new Event('error'));
    expect(img.getAttribute('src')).toBe(v);
    expect(own).not.toHaveBeenCalled();
    // the direct URL failing reaches the element's own handler
    img.dispatchEvent(new Event('error'));
    expect(own).toHaveBeenCalledTimes(1);
    off();
    img.remove();
  });
});

// Last: enableRelayImages() switches the whole module on for good.
describe('enableRelayImages (desktop app)', () => {
  test('off an overlay route, CDN images go through the relay once enabled', () => {
    mockOverlay = false;
    const v = `${C}/f_avif,q_auto:good,c_limit,w_512/v1/p.png`;
    expect(cdnImg(`${C}/v1/p.png`, 'photo')).toBe(v);
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require('../cdnImage').enableRelayImages();
    expect(cdnImg(`${C}/v1/p.png`, 'photo')).toBe(`http://127.0.0.1:8788/img?u=${encodeURIComponent(v)}`);
    expect(cdnImg('/def_char.png', 'photo')).toBe('/def_char.png');
  });
});
