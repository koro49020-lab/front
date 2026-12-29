// Upload preset mapping + the one-time legacy retry (utils/cloudinaryUpload.tsx).
jest.mock('axios', () => ({ __esModule: true, default: { post: jest.fn() } }));

// eslint-disable-next-line import/first
import axios from 'axios';
// eslint-disable-next-line import/first
import { uploadToCloudinary, resolvePreset, legacyPresetFor, isUnknownPresetError, UPLOAD_PRESETS } from '../../cloudinaryUpload';

const post = (axios as unknown as { post: jest.Mock }).post;
const presetOf = (call: unknown[]) => (call[1] as FormData).get('upload_preset');
const unknownPreset = { response: { status: 400, data: { error: { message: 'Upload preset not found' } } } };

describe('upload presets', () => {
  beforeEach(() => post.mockReset());

  test('old names map to the new HQ presets', () => {
    expect(UPLOAD_PRESETS).toEqual({ logo: 'logo_hq', flag: 'flag_hq', photo: 'photo_hq' });
    expect(resolvePreset('team_logo')).toBe('logo_hq');
    expect(resolvePreset('team_flag')).toBe('flag_hq');
    expect(resolvePreset('player_photo')).toBe('photo_hq');
    expect(resolvePreset('something_else')).toBe('something_else');
    expect(legacyPresetFor('logo_hq')).toBe('team_logo');
    expect(legacyPresetFor('team_logo')).toBeNull();
  });

  test('recognises only the preset-not-found 400', () => {
    expect(isUnknownPresetError(unknownPreset)).toBe(true);
    expect(isUnknownPresetError({ response: { status: 400, data: { error: { message: 'Unknown upload preset logo_hq' } } } })).toBe(true);
    expect(isUnknownPresetError({ response: { status: 400, data: { error: { message: 'File size too large' } } } })).toBe(false);
    expect(isUnknownPresetError({ response: { status: 500, data: { error: { message: 'Upload preset not found' } } } })).toBe(false);
    expect(isUnknownPresetError(new Error('network'))).toBe(false);
  });

  test('uploads with the new preset', async () => {
    post.mockResolvedValueOnce({ data: { secure_url: 'https://x/a.png' } });
    await expect(uploadToCloudinary(new Blob(['a']), 'teams/logos', 'team_logo', 'a.png')).resolves.toBe('https://x/a.png');
    expect(post).toHaveBeenCalledTimes(1);
    expect(presetOf(post.mock.calls[0])).toBe('logo_hq');
  });

  test('retries once with the legacy preset when the new one is missing', async () => {
    post.mockRejectedValueOnce(unknownPreset).mockResolvedValueOnce({ data: { secure_url: 'https://x/b.png' } });
    await expect(uploadToCloudinary(new Blob(['a']), 'players/photos', UPLOAD_PRESETS.photo)).resolves.toBe('https://x/b.png');
    expect(post.mock.calls.map(presetOf)).toEqual(['photo_hq', 'player_photo']);
  });

  test('other errors are not retried', async () => {
    post.mockRejectedValueOnce({ response: { status: 400, data: { error: { message: 'Invalid image file' } } } });
    await expect(uploadToCloudinary(new Blob(['a']), 'teams/flags', 'flag_hq')).rejects.toBeTruthy();
    expect(post).toHaveBeenCalledTimes(1);
  });
});
