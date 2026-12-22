import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('../../login/api.tsx', () => {
  const m = { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn() };
  return { __esModule: true, default: m };
});
jest.mock('../socket.tsx', () => ({ socket: { on: jest.fn(), off: jest.fn() } }));

// eslint-disable-next-line import/first
import api from '../../login/api.tsx';
// eslint-disable-next-line import/first
import TeamEditBell from '../TeamEditBell';

const mocked = api as unknown as { get: jest.Mock; post: jest.Mock };
const base = { slot: null, groupName: null, logo: '', status: 'pending', createdAt: '2026-12-19T10:00:00Z', submitterName: 'Ravi', submitterTeamName: 'Soul X' };
const EDITS = [
  { ...base, kind: 'edit', id: 'e1', teamId: 't1', teamName: 'Soul X', teamTag: 'SX', summary: ['+1 player', '1 UID change'],
    changes: { players: [{ ref: 'r0', playerName: 'A', playerId: '5222222222' }, { playerName: 'B', playerId: '' }] }, before: { players: [{ ref: 'r0', playerName: 'A', playerId: '5111111111' }] } },
  { ...base, kind: 'create', id: 'c1', teamId: null, teamName: 'New Team', teamTag: 'NT', team: { teamFullName: 'New Team', teamTag: 'NT', players: [{ playerName: 'Z', playerId: '' }] }, similar: [] },
];

beforeEach(() => {
  localStorage.setItem('user', JSON.stringify({ token: 'x' }));
  mocked.get.mockReset();
  mocked.post.mockReset();
  mocked.get.mockImplementation(async (url: string) => (url === '/team-edit-link' ? { data: { key: 'AbCdEf123456' } } : { data: { pendingCount: 2, edits: EDITS } }));
  mocked.post.mockResolvedValue({ data: { done: [{ kind: 'edit', id: 'e1', teamId: 't1' }], failed: [] } });
});

test('labels say NEW TEAM / +1 PLAYER, and ticked items go to the bulk endpoint', async () => {
  render(<TeamEditBell />);
  fireEvent.click(await screen.findByLabelText('Team change notifications'));
  expect(await screen.findByText('NEW TEAM')).toBeInTheDocument();
  expect(screen.getByText('+1 PLAYER')).toBeInTheDocument();
  expect(screen.getByText('1 UID CHANGE')).toBeInTheDocument();
  // Old → new UID on the same player (not shown as a new player).
  expect(screen.getByText('5111111111')).toHaveClass('teb-old');
  expect(screen.getByText('5222222222')).toHaveClass('teb-new');
  expect(screen.getAllByText('+ Player')).toHaveLength(2); // B in the edit, Z in the new-team request
  expect(screen.getByText(/team-update\/AbCdEf123456/)).toBeInTheDocument();

  fireEvent.click(screen.getByLabelText('Select Soul X'));
  fireEvent.click(screen.getByText('Approve ticked'));
  await waitFor(() => expect(mocked.post).toHaveBeenCalledWith('/team-edits/bulk', { action: 'approve', items: [{ kind: 'edit', id: 'e1', teamId: 't1' }] }));
});

test('approve all sends all: true', async () => {
  jest.spyOn(window, 'confirm').mockReturnValue(true);
  render(<TeamEditBell />);
  fireEvent.click(await screen.findByLabelText('Team change notifications'));
  fireEvent.click(await screen.findByText('Approve all (2)'));
  await waitFor(() => expect(mocked.post).toHaveBeenCalledWith('/team-edits/bulk', { action: 'approve', all: true }));
});
