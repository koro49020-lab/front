// Theme13 Live Data — the same table as Live Stats (./LiveStats.tsx), for
// THIS MATCH ONLY: no TOT. PTS. column, the #1 card shows this game's
// finishes, and the order is the match's own standings (useSortedTeams
// 'live': placement points, then kills) instead of the total.
import React from 'react';
import type { TableProps } from '../table';
import { LiveTable } from './LiveStats';

const LiveData: React.FC<TableProps> = (props) => <LiveTable {...props} mode="data" />;

export default LiveData;
