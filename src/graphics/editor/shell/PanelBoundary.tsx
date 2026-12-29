// Small shell pieces moved out of DesignerEditor.tsx (W0 shell split):
// the panel error boundary and the full-page "not found / error" message.

import React from 'react';
import { Link } from 'react-router-dom';
import { Btn } from '../ui.tsx';

/** A failing panel shows a retry card instead of taking the editor down. */
export class PanelBoundary extends React.Component<{ name: string; children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error(`[designer] ${this.props.name} crashed:`, error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="m-3 rounded border border-red-500/30 bg-red-500/10 p-3 text-[11px] text-red-200">
        <div className="mb-2">{this.props.name} hit an error: {this.state.error.message}</div>
        <Btn small onClick={() => this.setState({ error: null })}>Retry</Btn>
      </div>
    );
  }
}

export function FullMessage({ title, body, retry }: { title: string; body: string; retry?(): void }) {
  return (
    <div className="flex h-screen items-center justify-center bg-neutral-950 px-6 text-slate-200">
      <div className="max-w-sm text-center">
        <p className="mb-2 text-lg font-semibold">{title}</p>
        <p className="mb-6 text-sm text-slate-400">{body}</p>
        <div className="flex justify-center gap-2">
          <Link to="/designer" className="rounded border border-white/10 px-4 py-2 text-sm hover:bg-white/5">Back to layouts</Link>
          {retry && <button type="button" onClick={retry} className="rounded border border-white/10 px-4 py-2 text-sm hover:bg-white/5">Retry</button>}
        </div>
      </div>
    </div>
  );
}
