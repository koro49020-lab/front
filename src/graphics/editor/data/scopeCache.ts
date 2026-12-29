// scopeForElement for MANY layers at once (perf fix P2).
//
// scopeForElement rebuilds the root scope and re-resolves (filter + sort) every
// repeater ancestor for each layer it is asked about. Listing every connection in a
// design did that once per bound layer per engine tick. This resolver builds the root
// scope once and each repeater's first-item scope once, then shares them. The scope
// it returns for a layer is the same as scopeForElement's (tested in
// __tests__/simplify/data/scopeCache.test.ts).

import type { LayoutDocument, LayoutElement } from '../../schema/layoutTypes.ts';
import { buildScope, itemScope, resolveRepeaterItems, type BindingScope, type DataState, type FeedState } from '../../bindings/index.ts';
import type { EngineEvent } from '../../../overlayClient/engineTypes.ts';
import { eventTypeFor, sampleEvent } from '../scope.ts';

export type ScopeResolver = (id: string | null) => BindingScope;

export function createScopeResolver(doc: LayoutDocument, state: DataState | null, lastEvents: Partial<Record<string, EngineEvent>> = {}, feed?: FeedState | null): ScopeResolver {
  const root = buildScope(state, doc, feed, { sampleLocal: true });
  // id → its repeater ancestors (outermost first), from one walk of the tree.
  const lists = new Map<string, LayoutElement[]>();
  const walk = (els: LayoutElement[], chain: LayoutElement[]) => {
    for (const el of els) {
      lists.set(el.id, chain);
      if (el.children) walk(el.children, el.type === 'repeater' && el.repeater ? [...chain, el] : chain);
    }
  };
  walk(doc.elements, []);
  const rowScopes = new Map<string, BindingScope>();
  const rowScope = (chain: LayoutElement[]): BindingScope => {
    if (!chain.length) return root;
    const key = chain.map((a) => a.id).join('>');
    let s = rowScopes.get(key);
    if (!s) {
      const outer = rowScope(chain.slice(0, -1));
      const a = chain[chain.length - 1];
      const items = resolveRepeaterItems(a.repeater!, outer);
      s = itemScope(outer, items[0] ?? {}, 0, a.repeater!.offset || 0);
      rowScopes.set(key, s);
    }
    return s;
  };
  return (id) => {
    if (!id) return root;
    const chain = lists.get(id);
    if (!chain) return root;
    const scope = rowScope(chain);
    const evType = eventTypeFor(doc, id);
    return evType ? { ...scope, event: lastEvents[evType] ?? sampleEvent(evType, state) } : scope;
  };
}
