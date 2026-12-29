// Document settings (nothing selected), shared by the old Inspector's Document panel and
// the new right dock's Style cards (simplify W1, owner FRIDAY). Moved out of
// Inspector.tsx with the same DOM; see chrome.tsx for how a card changes the look.

import React, { useEffect, useState } from 'react';
import type { LayoutDocument } from '../../schema/layoutTypes.ts';
import type { LayoutDefaults } from '../../api.ts';
import { LIMITS } from '../../schema/layoutSchema.js';
import { stylesheetProblems } from '../../renderer/customCss.ts';
import { assetIdOf, assetRef } from '../../renderer/assets.ts';
import { CANVAS_PRESETS, aspectLabel, canvasSizeProblem } from '../../dashboard/canvasPresets.ts';
import { STYLE_KITS, themeFromTournament, themeWithKit } from '../../templates/styleKits.ts';
import { type Command, setDocFieldCmd } from '../store.ts';
import { useRoundList, useTournamentList } from '../LiveSourceBar.tsx';
import { AssetPickerDialog } from '../AssetLibrary.tsx';
import type { AssetLibraryApi } from '../useAssets.ts';
import { FontPicker, type FontLibrary } from '../FontPicker.tsx';
import { Btn, ColorInput, Field, Grid2, NumberInput, Select, TextInput, cx } from '../ui.tsx';
import { ProRow, SectionWrap } from './chrome.tsx';

type Exec = (cmd: Command | null) => void;

export const THEME_COLORS = ['primary', 'secondary', 'accent', 'text', 'muted', 'surface'];

export function LayoutNameSection({ name: current, onRename }: { name: string; onRename(name: string): void }) {
  const [name, setName] = useState(current);
  useEffect(() => setName(current), [current]);
  return (
    <SectionWrap title="Document" help="document">
      <Field label="Layout name">
        <TextInput value={name} onChange={setName} onBlur={() => name.trim() && name !== current && onRename(name.trim().slice(0, 120))} />
      </Field>
    </SectionWrap>
  );
}

export function CanvasSection({ stage, editor, exec, getDoc, assets }: {
  stage: LayoutDocument['stage'];
  editor: LayoutDocument['editor'];
  exec: Exec;
  /** The document at call time (commands are built against the latest one). */
  getDoc(): LayoutDocument;
  assets?: AssetLibraryApi;
}) {
  const [pickingBg, setPickingBg] = useState(false);
  const setStage = (patch: Partial<LayoutDocument['stage']>) => {
    const doc = getDoc();
    const next = { ...doc.stage, ...patch };
    if (next.backgroundImage == null) delete next.backgroundImage;
    exec(setDocFieldCmd(doc, 'stage', next, 'Canvas', 'doc:stage'));
  };
  const setEditor = (patch: Partial<NonNullable<LayoutDocument['editor']>>) => {
    const doc = getDoc();
    const next: Record<string, unknown> = { ...(doc.editor || {}), ...patch };
    Object.keys(next).forEach((k) => { if (next[k] === undefined) delete next[k]; });
    exec(setDocFieldCmd(doc, 'editor', next as LayoutDocument['editor'], 'Canvas guides', 'doc:editor'));
  };
  return (
    <SectionWrap title="Canvas" help="canvas">
      <Field label="Size">
        <Select
          value={CANVAS_PRESETS.find((p) => p.width === stage.width && p.height === stage.height)?.id}
          allowEmpty="Custom"
          options={CANVAS_PRESETS.map((p) => ({ value: p.id, label: `${p.label} · ${p.width} × ${p.height}` }))}
          onChange={(id) => { const p = CANVAS_PRESETS.find((x) => x.id === id); if (p) setStage({ width: p.width, height: p.height }); }}
        />
      </Field>
      <ProRow>
        <Grid2>
          <Field label="Width"><NumberInput value={stage.width} min={16} max={7680} onChange={(v) => v && !canvasSizeProblem(v, stage.height) && setStage({ width: v })} /></Field>
          <Field label="Height"><NumberInput value={stage.height} min={16} max={4320} onChange={(v) => v && !canvasSizeProblem(stage.width, v) && setStage({ height: v })} /></Field>
        </Grid2>
      </ProRow>
      <div className="text-[10px] text-slate-500">Aspect {aspectLabel(stage.width, stage.height)}. This is the size of the finished graphic; zooming the editor never changes it, and changing it does not move the layers.</div>
      <Field label="Background" hint="Empty = transparent (what OBS composites)">
        <ColorInput value={stage.background ?? undefined} onChange={(v) => setStage({ background: v || null })} />
      </Field>
      <Field label="Background image" hint={stage.backgroundImage ? undefined : 'Covers the whole canvas, behind every layer'}>
        <div className="flex flex-wrap items-center gap-1.5">
          {stage.backgroundImage && (
            <span className="min-w-0 flex-1 truncate text-[11px] text-slate-200">
              {assetIdOf(stage.backgroundImage) ? assets?.assets?.find((a) => a._id === assetIdOf(stage.backgroundImage))?.name || 'Uploaded image' : stage.backgroundImage}
            </span>
          )}
          {assets && <Btn small onClick={() => setPickingBg(true)}>{stage.backgroundImage ? 'Replace…' : 'Choose image…'}</Btn>}
          {stage.backgroundImage && <Btn small danger onClick={() => setStage({ backgroundImage: null })}>Remove</Btn>}
        </div>
      </Field>
      <ProRow>
        <Grid2>
          <Field label="Grid size"><NumberInput value={editor?.grid?.size ?? 20} min={1} max={500} onChange={(v) => v && setEditor({ grid: { ...(editor?.grid || {}), size: Math.min(500, Math.max(1, v)) } })} /></Field>
          <Field label="Margin guide"><NumberInput value={editor?.margin ?? 0} min={0} max={2000} onChange={(v) => setEditor({ margin: v ? Math.min(2000, Math.max(0, v)) : undefined })} /></Field>
        </Grid2>
        <div className="flex flex-wrap gap-1.5">
          <Btn small active={!!editor?.grid?.show} onClick={() => setEditor({ grid: { size: 20, ...(editor?.grid || {}), show: !editor?.grid?.show } })}>Grid</Btn>
          <Btn small active={!!editor?.grid?.snap} onClick={() => setEditor({ grid: { size: 20, ...(editor?.grid || {}), snap: !editor?.grid?.snap } })}>Snap to grid</Btn>
          <Btn small active={!!editor?.safeArea} onClick={() => setEditor({ safeArea: editor?.safeArea ? undefined : true })} title="Title-safe and action-safe guides">Safe area</Btn>
        </div>
        <div className="text-[10px] text-slate-500">Guides, grid and margins are for designing only: they are never part of the published graphic.</div>
      </ProRow>
      {pickingBg && assets && (
        <AssetPickerDialog library={assets} currentId={assetIdOf(stage.backgroundImage)} title="Choose the background image" onPick={(a) => setStage({ backgroundImage: assetRef(a._id) })} onClose={() => setPickingBg(false)} />
      )}
    </SectionWrap>
  );
}

/**
 * Style kits, tournament colours, the six theme colours and the theme font.
 * `tournament`: the tournament being previewed (its colours), or a getter read on click.
 */
export function ThemeColorsSection({ theme, exec, getDoc, tournament, fontLibrary }: {
  theme: LayoutDocument['theme'];
  exec: Exec;
  getDoc(): LayoutDocument;
  /** True when the previewed tournament has colours; `getTournament` reads it at click time. */
  tournament: { hasColours: boolean; get(): unknown };
  fontLibrary: FontLibrary;
}) {
  const setThemeColor = (k: string, v: string | undefined) => {
    const doc = getDoc();
    exec(setDocFieldCmd(doc, 'theme', { ...doc.theme, colors: { ...(doc.theme.colors || {}), [k]: v || '#000000' } }, 'Theme color', `doc:theme:${k}`));
  };
  const setFont = (v: string) => {
    const doc = getDoc();
    exec(setDocFieldCmd(doc, 'theme', { ...doc.theme, typography: { ...(doc.theme.typography || {}), fontFamily: v || 'Inter, sans-serif' } }, 'Theme font', 'doc:theme:font'));
  };
  return (
    <SectionWrap title="Theme" help="theme">
      <div className="mb-2" data-testid="style-kits">
        <div className="mb-1 text-[10px] text-slate-400">One-click style: every layer that follows the theme changes with it. Undo puts it back.</div>
        <div className="grid grid-cols-2 gap-1">
          {STYLE_KITS.map((k) => (
            <button
              key={k.id}
              type="button"
              title={k.description}
              data-kit={k.id}
              onClick={() => { const doc = getDoc(); exec(setDocFieldCmd(doc, 'theme', themeWithKit(doc.theme, k), `Style: ${k.name}`)); }}
              className="flex items-center gap-1.5 rounded border border-white/10 bg-white/[0.03] px-1.5 py-1 text-left text-[10px] text-slate-200 hover:border-amber-400/50"
            >
              <span className="flex shrink-0 overflow-hidden rounded-sm border border-white/10">
                {[k.colors.primary, k.colors.secondary, k.colors.accent].map((c) => <i key={c} className="block h-3 w-2" style={{ background: c }} />)}
              </span>
              <span className="truncate">{k.name}</span>
            </button>
          ))}
        </div>
        {tournament.hasColours && (
          <Btn small className="mt-1" onClick={() => { const doc = getDoc(); const t = themeFromTournament(doc.theme, tournament.get() as any); if (t) exec(setDocFieldCmd(doc, 'theme', t, 'Tournament colours')); }} title="Primary and secondary from the tournament being previewed">
            Use the tournament’s colours
          </Btn>
        )}
      </div>
      {THEME_COLORS.map((k) => (
        <Field key={k} label={k}><ColorInput value={theme.colors?.[k]} onChange={(v) => setThemeColor(k, v)} /></Field>
      ))}
      <Field label="Font family"><FontPicker value={theme.typography?.fontFamily} library={fontLibrary} onChange={(v) => setFont(v || '')} /></Field>
    </SectionWrap>
  );
}

/** The layout-wide stylesheet (doc.stylesheet), scoped to the overlay at render. */
export function StylesheetSection({ stylesheet, exec, getDoc }: { stylesheet: string | undefined; exec: Exec; getDoc(): LayoutDocument }) {
  const [draft, setDraft] = useState(stylesheet || '');
  useEffect(() => setDraft(stylesheet || ''), [stylesheet]);
  const problems = stylesheetProblems(draft);
  const tooLong = draft.length > LIMITS.maxCssLayerLength;
  const commit = () => {
    if (tooLong || draft === (stylesheet || '')) return;
    exec(setDocFieldCmd(getDoc(), 'stylesheet', draft.trim() ? draft : undefined, 'Layout stylesheet', 'doc:stylesheet'));
  };
  return (
    <SectionWrap title="Stylesheet" help="stylesheet">
      <textarea
        aria-label="Layout stylesheet"
        data-testid="layout-stylesheet"
        spellCheck={false}
        placeholder={'[data-layer="Score"] {\n  text-shadow: 0 0 12px #facc15;\n}'}
        className={cx('min-h-[110px] w-full rounded border bg-black/40 px-2 py-1 font-mono text-[11px] text-slate-100 outline-none', problems.length || tooLong ? 'border-amber-400/50' : 'border-white/10 focus:border-amber-400/60')}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) commit(); }}
      />
      {tooLong && <div className="text-[10px] text-red-300">Too long ({draft.length} / {LIMITS.maxCssLayerLength} characters)</div>}
      {problems.slice(0, 4).map((p, i) => <div key={i} className="text-[10px] text-amber-200">Line {p.line}: {p.message}</div>)}
      <div className="text-[10px] text-slate-500">Rules for the whole design. Target a layer by name: <span className="font-mono">[data-layer="Name"]</span>. Saved when you leave the box.</div>
    </SectionWrap>
  );
}

/** Tournament/round the LIVE preview and the published overlay default to (old shell; new shell: ULTRON's Data tab). */
export function LiveDataSection({ defaults, onDefaults }: { defaults: LayoutDefaults; onDefaults(d: Partial<LayoutDefaults>): void }) {
  // Cached (requestCache): this panel re-mounts every time the selection is cleared.
  const tid = defaults.tournamentId;
  const tQuery = useTournamentList();
  const rQuery = useRoundList(tid);
  const tournaments = tQuery.data || [];
  const rounds = (tid && rQuery.data) || [];
  const err = tQuery.error && !tQuery.data ? 'Could not load tournaments' : null;
  return (
    <SectionWrap title="Live data" help="liveData">
      <Field label="Tournament">
        <Select
          value={defaults.tournamentId || undefined}
          allowEmpty="— none —"
          options={tournaments.map((t) => ({ value: t._id, label: t.tournamentName || t._id }))}
          onChange={(v) => onDefaults({ tournamentId: v || null, roundId: null })}
        />
      </Field>
      <Field label="Round">
        <Select
          value={defaults.roundId || undefined}
          allowEmpty="— none —"
          options={rounds.map((r) => ({ value: r._id, label: r.roundName || r._id }))}
          onChange={(v) => onDefaults({ roundId: v || null })}
        />
      </Field>
      <Field label="Match">
        <Select<LayoutDefaults['matchMode']>
          value={defaults.matchMode}
          options={[{ value: 'selectedMatch', label: 'Follow selected match' }, { value: 'liveMatch', label: 'Live match' }]}
          onChange={(v) => v && onDefaults({ matchMode: v })}
        />
      </Field>
      {err && <div className="text-[10px] text-red-300">{err}</div>}
      <div className="text-[10px] text-slate-500">Used by LIVE preview and as the published overlay’s default (URL ?t=&r= overrides).</div>
    </SectionWrap>
  );
}
