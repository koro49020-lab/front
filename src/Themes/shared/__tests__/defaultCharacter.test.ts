import { __resetDefaultCharacters, BASE_CHARACTER, characterFor, characterForPlayer, characterOnError, isDefaultPhoto, withDefaultCharacters } from '../defaultCharacter';

const POOL = [BASE_CHARACTER, '/def_char_1.avif', '/def_char_2.avif', '/def_char_3.avif', '/def_char_4.avif', '/def_char_5.avif'];

describe('default characters', () => {
  beforeEach(() => __resetDefaultCharacters(POOL));

  it('knows a placeholder from a real photo', () => {
    expect(isDefaultPhoto('')).toBe(true);
    expect(isDefaultPhoto(undefined)).toBe(true);
    expect(isDefaultPhoto('/def_char.avif')).toBe(true);
    expect(isDefaultPhoto('/def_char.png')).toBe(true);
    expect(isDefaultPhoto('https://res.cloudinary.com/x/image/upload/v1/players/a.png')).toBe(false);
  });

  it('gives each player a steady character, and spreads players over all of them', () => {
    expect(characterFor('5123456789')).toBe(characterFor('5123456789'));
    const used = new Set(Array.from({ length: 64 }, (_, i) => characterFor(String(5100000000 + i * 7919))));
    expect(used.size).toBe(POOL.length);
  });

  it('only uses the base character until the others have loaded', () => {
    __resetDefaultCharacters([BASE_CHARACTER]);
    expect(characterFor('anyone')).toBe(BASE_CHARACTER);
  });

  it('fills players with no photo and leaves real photos and untouched teams alone', () => {
    const real = { uId: '1', playerName: 'A', picUrl: 'https://res.cloudinary.com/x/image/upload/v1/a.png' };
    const keepTeam = { teamId: 't2', players: [real] };
    const data = {
      matchId: 'm',
      teams: [
        { teamId: 't1', players: [{ uId: '2', playerName: 'B', picUrl: '/def_char.avif' }, { uId: '3', playerName: 'C', picUrl: '' }, real] },
        keepTeam,
      ],
    };
    const out = withDefaultCharacters(data);
    expect(out).not.toBe(data);
    expect(out.teams[1]).toBe(keepTeam);
    expect(out.teams[0].players[2]).toBe(real);
    expect(out.teams[0].players[0].picUrl).toBe(characterFor('2'));
    expect(out.teams[0].players[1].picUrl).toBe(characterFor('3'));
    expect(data.teams[0].players[0].picUrl).toBe('/def_char.avif');
    // Running it again changes nothing.
    expect(withDefaultCharacters(out)).toBe(out);
  });

  it('picks by UID first, else by name', () => {
    expect(characterForPlayer({ uId: 77, playerName: 'X' })).toBe(characterFor('77'));
    expect(characterForPlayer({ playerName: 'NoUid' })).toBe(characterFor('NoUid'));
    expect(characterForPlayer(null)).toBe(BASE_CHARACTER);
  });

  it('a broken photo falls back to the character, then the base, then stops', () => {
    const img = document.createElement('img');
    const p = { uId: '5123456789' };
    const onError = characterOnError(p);
    onError({ currentTarget: img });
    expect(img.getAttribute('src')).toBe(characterFor('5123456789'));
    onError({ currentTarget: img });
    expect(img.getAttribute('src')).toBe(BASE_CHARACTER);
    img.setAttribute('src', '/x.png');
    onError({ currentTarget: img });
    expect(img.getAttribute('src')).toBe('/x.png');
  });

  it('passes through empty data', () => {
    expect(withDefaultCharacters(null)).toBeNull();
    const plain = { teams: [] };
    expect(withDefaultCharacters(plain)).toBe(plain);
  });
});
