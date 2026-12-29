import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

jest.mock('../../login/api.tsx', () => {
  const m = { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn() };
  return { __esModule: true, default: m };
});
jest.mock('../../utils/cloudinaryUpload.tsx', () => ({ uploadToCloudinary: jest.fn(), UPLOAD_PRESETS: { logo: 'logo_hq', flag: 'flag_hq', photo: 'photo_hq' } }));
jest.mock('../../components/FlagPicker', () => ({ __esModule: true, default: () => null }));

// eslint-disable-next-line import/first
import api from '../../login/api.tsx';
// eslint-disable-next-line import/first
import TeamUpdate from '../TeamUpdate';

const KEY = 'AbCdEf123456';
const mocked = api as unknown as { get: jest.Mock; post: jest.Mock };

const renderPage = () => render(
  <MemoryRouter initialEntries={[`/team-update/${KEY}`]}>
    <Routes><Route path="/team-update/:key" element={<TeamUpdate />} /></Routes>
  </MemoryRouter>,
);

const identify = async () => {
  await screen.findByText(/Who is sending/i);
  fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Ravi' } });
  fireEvent.change(screen.getByLabelText('Your team'), { target: { value: 'Soul X' } });
  fireEvent.click(screen.getByText('Continue'));
};

beforeEach(() => {
  localStorage.clear();
  mocked.get.mockReset();
  mocked.post.mockReset();
  mocked.get.mockResolvedValue({ data: { organiser: 'orgname' } });
});

test('search → pick the matching team → send an edit with the sender identity', async () => {
  mocked.post.mockImplementation(async (url: string) => {
    if (url.endsWith('/search')) return { data: { teams: [{ id: 't1', teamFullName: 'Soul X', teamTag: 'SX', logo: '', teamFlag: '', players: ['Alpha'], matchedBy: ['name'], score: 60 }] } };
    if (url.endsWith('/team')) return { data: { team: { teamFullName: 'Soul X', teamTag: 'SX', logo: '', teamFlag: '', players: [{ ref: 'r0', playerName: 'Alpha', playerId: '5123456789', photo: '', photos: [] }] } } };
    if (url.endsWith('/edit')) return { data: { message: 'Sent edit.' } };
    throw new Error(url);
  });
  renderPage();
  await identify();

  // The sender's team prefills the search.
  expect((screen.getAllByRole('textbox').find(i => (i as HTMLInputElement).value === 'Soul X'))).toBeTruthy();
  fireEvent.click(screen.getByText('Search'));
  expect(await screen.findByText('Name matches')).toBeInTheDocument();
  fireEvent.click(screen.getByText('This is my team'));

  await screen.findByText('Edit your team');
  // The existing UID is editable; the old value is shown.
  const uid = screen.getByDisplayValue('5123456789');
  expect(uid).not.toBeDisabled();
  fireEvent.change(uid, { target: { value: '5111111111' } });
  expect(screen.getByText(/Was: Alpha · ID 5123456789/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('+ Add player'));
  fireEvent.change(screen.getByPlaceholderText('New player name'), { target: { value: 'Bravo' } });
  expect(screen.getByText(/1 NEW/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Send changes for approval'));

  expect(await screen.findByText('Sent edit.')).toBeInTheDocument();
  const [url, body] = mocked.post.mock.calls.find(c => String(c[0]).endsWith('/edit'))!;
  expect(url).toBe(`/public/team-link/${KEY}/edit`);
  expect(body).toMatchObject({ submitterName: 'Ravi', submitterTeamName: 'Soul X', teamId: 't1' });
  expect(body.changes.players.map((p: any) => p.playerName)).toEqual(['Alpha', 'Bravo']);
  expect(body.changes.players[0]).toMatchObject({ ref: 'r0', playerId: '5111111111' });
});

test('no match → create my team → sent as a new-team request', async () => {
  mocked.post.mockImplementation(async (url: string) => {
    if (url.endsWith('/search')) return { data: { teams: [] } };
    if (url.endsWith('/create')) return { data: { message: 'Sent create.' } };
    throw new Error(url);
  });
  renderPage();
  await identify();
  fireEvent.click(screen.getByText('Search'));
  fireEvent.click(await screen.findByText('+ Create my team'));
  await screen.findByText('New team');
  const tag = screen.getAllByRole('textbox')[1];
  fireEvent.change(tag, { target: { value: 'SX' } });
  fireEvent.change(screen.getByPlaceholderText('New player name'), { target: { value: 'Alpha' } });
  fireEvent.click(screen.getByText('Send new team for approval'));

  expect(await screen.findByText('Sent create.')).toBeInTheDocument();
  const [, body] = mocked.post.mock.calls.find(c => String(c[0]).endsWith('/create'))!;
  expect(body).toMatchObject({ submitterName: 'Ravi', submitterTeamName: 'Soul X', team: { teamFullName: 'Soul X', teamTag: 'SX' } });
  expect(body.team.players).toEqual([{ playerName: 'Alpha', playerId: '', photo: '', photos: [] }]);
});

test('identity is required before searching', async () => {
  renderPage();
  await screen.findByText(/Who is sending/i);
  expect(screen.getByText('Continue')).toBeDisabled();
  expect(screen.queryByText('Find your team')).not.toBeInTheDocument();
  await waitFor(() => expect(mocked.get).toHaveBeenCalledWith(`/public/team-link/${KEY}`));
});
