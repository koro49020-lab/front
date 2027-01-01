// Tournament form: PRIZE POOL. The user enters the total prize pool and how
// many places are paid; that many boxes appear (1st, 2nd, 3rd, …) for the
// amount of each place. Special awards: WWCD, MVP (= most kills), a prize per
// chicken dinner (amount × count), and extra named awards. Or the whole pool
// is pasted as CSV (prizeCsv.ts). A line under the boxes shows how much of the
// total is given out, so a mismatch is easy to see. Backend: utils/prizePool.js.
import React, { memo, useCallback, useState } from 'react';
import { formatPrize, ordinal } from '../Themes/shared/prizeFormat';
import { parsePrizeCsv } from './prizeCsv';

export interface PrizeExtra {
  label: string;
  amount: number;
}

export interface PrizePool {
  total: number;
  currency: string;
  /** places[i] = the prize for place i + 1 */
  places: number[];
  /** WWCD award (0 = none) */
  wwcd?: number;
  /** MVP award = most kills (0 = none) */
  mvp?: number;
  /** prize for each chicken dinner (0 = none) … */
  perChicken?: number;
  /** … times this many chicken dinners */
  perChickenCount?: number;
  /** other named awards */
  extras?: PrizeExtra[];
}

export const MAX_PRIZE_PLACES = 64;
export const MAX_PRIZE_EXTRAS = 8;

const num = (v: string) => {
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Everything the pool gives out besides the places. */
export const awardsTotal = (p: PrizePool) =>
  (p.wwcd || 0) + (p.mvp || 0) + (p.perChicken || 0) * (p.perChickenCount || 0) + (p.extras || []).reduce((a, e) => a + (e.amount || 0), 0);

/** A prize pool from the server, or null (none / nothing usable). */
export function cleanPrizePool(p: any): PrizePool | null {
  if (!p || typeof p !== 'object') return null;
  const places = Array.isArray(p.places) ? p.places.slice(0, MAX_PRIZE_PLACES).map((v: any) => num(String(v ?? ''))) : [];
  const total = num(String(p.total ?? ''));
  const wwcd = num(String(p.wwcd ?? ''));
  const mvp = num(String(p.mvp ?? ''));
  const perChicken = num(String(p.perChicken ?? ''));
  const perChickenCount = perChicken ? Math.floor(num(String(p.perChickenCount ?? ''))) : 0;
  const extras: PrizeExtra[] = (Array.isArray(p.extras) ? p.extras : [])
    .map((e: any) => ({ label: String(e?.label || '').slice(0, 32), amount: num(String(e?.amount ?? '')) }))
    .filter((e: PrizeExtra) => e.label && e.amount)
    .slice(0, MAX_PRIZE_EXTRAS);
  if (!total && !places.some(Boolean) && !wwcd && !mvp && !perChicken && !extras.length) return null;
  return { total, currency: String(p.currency || 'USD'), places, wwcd, mvp, perChicken, perChickenCount, extras };
}

/** Resize the place list to `count`, keeping the amounts already typed. */
export function resizePlaces(places: number[], count: number): number[] {
  const n = Math.max(0, Math.min(MAX_PRIZE_PLACES, Math.floor(count) || 0));
  return Array.from({ length: n }, (_, i) => places[i] ?? 0);
}

const SUB = { fontSize: 10, letterSpacing: '1px', color: '#93959C' } as const;
const RED = { fontSize: 10, letterSpacing: '1px', color: '#E11D2E' } as const;

const CSV_EXAMPLE = `category,prize_per_unit_rs,quantity,total_rs
1st Position,5400,1,5400
2nd Position,3000,1,3000
Per Chicken,200,8,1600
MVP,500,1,500
WWCD,500,1,500`;

const PrizePoolFields: React.FC<{ value: PrizePool | null; onChange: (p: PrizePool | null) => void }> = ({ value, onChange }) => {
  const pool: PrizePool = value ?? { total: 0, currency: 'USD', places: [] };
  const set = useCallback((patch: Partial<PrizePool>) => onChange({ ...pool, ...patch }), [onChange, pool]);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csv, setCsv] = useState('');
  const [csvMsg, setCsvMsg] = useState('');

  const awards = awardsTotal(pool);
  const given = pool.places.reduce((a, b) => a + (b || 0), 0) + awards;
  const left = pool.total - given;
  const fmt = (n: number) => formatPrize(n, pool.currency);
  const extras = pool.extras || [];

  const applyCsv = () => {
    const r = parsePrizeCsv(csv, pool.currency || 'USD');
    if (!r.rows) {
      setCsvMsg('No prize rows found. Each row needs a category and an amount.');
      return;
    }
    onChange(r.pool);
    setCsvMsg(`Read ${r.rows} row${r.rows === 1 ? '' : 's'}${r.skipped.length ? ` · skipped ${r.skipped.length} without an amount` : ''} · total ${formatPrize(r.pool.total, r.pool.currency)} ${r.pool.currency}`);
    setCsvOpen(false);
    setCsv('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          type="text"
          inputMode="decimal"
          aria-label="Total prize pool"
          placeholder="Total prize pool (e.g. 18000)"
          value={pool.total ? String(pool.total) : ''}
          onChange={(e) => set({ total: num(e.target.value) })}
          className="db-input"
          style={{ flex: 1 }}
        />
        <input
          type="text"
          aria-label="Currency"
          placeholder="USD"
          value={pool.currency}
          maxLength={8}
          onChange={(e) => set({ currency: e.target.value.toUpperCase() })}
          className="db-input"
          style={{ width: 90 }}
        />
        <button type="button" className="db-btn-ghost" onClick={() => { setCsvOpen((o) => !o); setCsvMsg(''); }} title="Paste the prize pool as CSV or from Excel">
          {csvOpen ? 'Close CSV' : 'Paste CSV'}
        </button>
      </div>

      {csvOpen && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="db-mono" style={SUB}>
            PASTE CSV (OR CELLS FROM EXCEL) · category, prize per unit, quantity, total · MVP = most kills · replaces the prize pool below
          </span>
          <textarea
            aria-label="Prize pool CSV"
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            placeholder={CSV_EXAMPLE}
            rows={7}
            className="db-input"
            style={{ fontFamily: 'monospace', fontSize: 12, resize: 'vertical' }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="db-btn-primary" onClick={applyCsv} disabled={!csv.trim()}>
              Apply CSV
            </button>
            <button type="button" className="db-btn-ghost" onClick={() => setCsv(CSV_EXAMPLE)}>
              Show example
            </button>
          </div>
        </div>
      )}
      {csvMsg && (
        <div className="db-mono" style={{ fontSize: 11, color: '#93959C' }} data-testid="prize-csv-msg">
          {csvMsg}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <label className="db-mono" style={{ fontSize: 11, color: '#93959C', whiteSpace: 'nowrap' }} htmlFor="prize-places">
          PAID PLACES
        </label>
        <input
          id="prize-places"
          type="number"
          min={0}
          max={MAX_PRIZE_PLACES}
          aria-label="Number of paid places"
          placeholder="e.g. 16"
          value={pool.places.length || ''}
          onChange={(e) => set({ places: resizePlaces(pool.places, Number(e.target.value)) })}
          className="db-input"
          style={{ width: 110 }}
        />
        {pool.total > 0 && pool.places.length > 0 && (
          <button
            type="button"
            className="db-btn-ghost"
            title="Give every place an equal share of the total (after the special awards)"
            onClick={() => {
              const share = Math.max(0, Math.floor(((pool.total - awards) / pool.places.length) * 100) / 100);
              set({ places: pool.places.map(() => share) });
            }}
          >
            Split evenly
          </button>
        )}
      </div>

      <div className="db-mono" style={SUB}>SPECIAL AWARDS</div>
      <div style={{ display: 'flex', gap: 8 }}>
        {([['wwcd', 'WWCD'], ['mvp', 'MVP · MOST KILLS']] as const).map(([k, label]) => (
          <label key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
            <span className="db-mono" style={RED}>{label}</span>
            <input
              type="text"
              inputMode="decimal"
              aria-label={`${label} prize`}
              placeholder="0 = none"
              value={pool[k] ? String(pool[k]) : ''}
              onChange={(e) => set({ [k]: num(e.target.value) })}
              className="db-input"
            />
          </label>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
          <span className="db-mono" style={RED}>PER CHICKEN (EACH WWCD)</span>
          <input
            type="text"
            inputMode="decimal"
            aria-label="Per chicken prize"
            placeholder="0 = none"
            value={pool.perChicken ? String(pool.perChicken) : ''}
            onChange={(e) => set({ perChicken: num(e.target.value) })}
            className="db-input"
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, width: 130 }}>
          <span className="db-mono" style={SUB}>× CHICKENS</span>
          <input
            type="number"
            min={0}
            aria-label="Number of chickens"
            placeholder="e.g. 8"
            value={pool.perChickenCount || ''}
            onChange={(e) => set({ perChickenCount: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
            className="db-input"
          />
        </label>
      </div>

      {extras.map((x, i) => (
        <div key={i} style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            aria-label={`Extra award ${i + 1} name`}
            placeholder="Award name"
            value={x.label}
            maxLength={32}
            onChange={(e) => set({ extras: extras.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)) })}
            className="db-input"
            style={{ flex: 1 }}
          />
          <input
            type="text"
            inputMode="decimal"
            aria-label={`Extra award ${i + 1} prize`}
            placeholder="0"
            value={x.amount ? String(x.amount) : ''}
            onChange={(e) => set({ extras: extras.map((y, j) => (j === i ? { ...y, amount: num(e.target.value) } : y)) })}
            className="db-input"
            style={{ width: 130 }}
          />
          <button type="button" className="db-btn-ghost" aria-label={`Remove extra award ${i + 1}`} onClick={() => set({ extras: extras.filter((_, j) => j !== i) })}>
            ✕
          </button>
        </div>
      ))}
      {extras.length < MAX_PRIZE_EXTRAS && (
        <button type="button" className="db-btn-ghost" style={{ alignSelf: 'flex-start' }} onClick={() => set({ extras: [...extras, { label: '', amount: 0 }] })}>
          + Add another award
        </button>
      )}

      {pool.places.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', gap: 8 }}>
          {pool.places.map((v, i) => (
            <label key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="db-mono" style={{ ...SUB, color: i < 3 ? '#E11D2E' : '#93959C' }}>
                {ordinal(i + 1)} PLACE
              </span>
              <input
                type="text"
                inputMode="decimal"
                aria-label={`${ordinal(i + 1)} place prize`}
                placeholder="0"
                value={v ? String(v) : ''}
                onChange={(e) => {
                  const next = pool.places.slice();
                  next[i] = num(e.target.value);
                  set({ places: next });
                }}
                className="db-input"
              />
            </label>
          ))}
        </div>
      )}
      {(pool.places.length > 0 || awards > 0) && (
        <div className="db-mono" style={{ fontSize: 11, color: pool.total && left !== 0 ? '#F5A623' : '#93959C' }} data-testid="prize-summary">
          GIVEN {fmt(given)} {pool.currency}
          {pool.total > 0 && (left === 0 ? ` · MATCHES TOTAL ${fmt(pool.total)}` : left > 0 ? ` · ${fmt(left)} LEFT OF ${fmt(pool.total)}` : ` · ${fmt(-left)} OVER ${fmt(pool.total)}`)}
        </div>
      )}
    </div>
  );
};

export default memo(PrizePoolFields);
