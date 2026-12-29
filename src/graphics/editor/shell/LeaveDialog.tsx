// "You have unsaved changes" dialog (← Layouts / browser Back with unsaved edits).
// W0: moved as-is out of DesignerEditor.tsx — same DOM, classes and test id.

import React from 'react';
import { Btn } from '../ui.tsx';

export function LeaveDialog({ onStay, onLeave, onSaveAndLeave }: { onStay(): void; onLeave(): void; onSaveAndLeave(): void | Promise<void> }) {
  return (
        <div className="fixed inset-0 z-[116] flex items-center justify-center bg-black/60 p-4" data-testid="leave-dialog">
          <div className="w-full max-w-md rounded-lg border border-white/10 bg-neutral-900 p-5 text-slate-200 shadow-2xl" role="dialog" aria-label="Unsaved changes">
            <div className="mb-1 text-sm font-semibold text-slate-100">You have unsaved changes</div>
            <p className="mb-4 text-xs text-slate-400">This layout is only saved when you press Save. Leave now and the changes since your last save are lost.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Btn onClick={onStay}>Stay</Btn>
              <Btn danger onClick={onLeave}>Leave without saving</Btn>
              <Btn active onClick={() => void onSaveAndLeave()}>Save and leave</Btn>
            </div>
          </div>
        </div>
  );
}
