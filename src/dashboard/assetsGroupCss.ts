// The look of AssetsGroup, copied from DisplayHud's STYLES so the group also
// renders right outside the HUD page (Navbar → ASSETS). Same selectors, same values.
export const ASSETS_GROUP_CSS = `
.hd-group { margin-bottom: 18px; }
.hd-group:last-child { margin-bottom: 0; }
.hd-group-hdr { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
.hd-group-label { font-family: 'Space Grotesk', sans-serif; font-size: 13px; font-weight: 700; color: #F4F2EE; text-transform: uppercase; }
.hd-group-hint { font-size: 11px; color: #55565C; }
.hd-tiles { display: flex; flex-wrap: wrap; gap: 6px; }
.hd-tile { display: flex; align-items: center; gap: 8px; padding: 10px 14px; background: #0B0C0E; border: 1px solid #24262B; cursor: pointer; user-select: none; transition: border-color .12s ease, transform .1s ease; }
.hd-tile:hover { border-color: #E11D2E; transform: translateY(-1px); }
.hd-tile:active { transform: scale(0.97); }
.hd-tile-label { font-size: 13px; font-weight: 600; color: #F4F2EE; }
.hd-tile-ic { color: #55565C; font-size: 10px; }
.hd-tile:hover .hd-tile-ic { color: #E11D2E; }
.hd-modal-backdrop {position: fixed; inset: 0; background: rgba(11,12,14,0.75); backdrop-filter: blur(2px); display: flex; align-items: center; justify-content: center; z-index: 50; padding: 20px; }
.hd-modal-card { background: #131418; border: 1px solid #24262B; max-width: 560px; width: 100%; max-height: 85vh; overflow-y: auto; padding: 24px; }
.hd-modal-hdr { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.hd-modal-title { font-family: 'Space Grotesk', sans-serif; font-size: 15px; font-weight: 700; color: #F4F2EE; text-transform: uppercase; }
.hd-modal-close { background: none; border: none; color: #55565C; font-size: 18px; cursor: pointer; line-height: 1; padding: 4px; }
.hd-modal-close:hover { color: #F4F2EE; }
.hd-modal-sub { font-size: 12px; color: #93959C; margin-bottom: 16px; }
.hd-data-link-btn { display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px; background: #0B0C0E; border: 1px solid #24262B; color: #F4F2EE; font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700; cursor: pointer; transition: border-color .12s ease; }
.hd-data-link-btn:hover { border-color: #E11D2E; }
.hd-data-link-btn:disabled { opacity: 0.6; cursor: wait; }
.hd-tile-text { display: flex; flex-direction: column; gap: 2px; }
.hd-tile-sub { font-family: 'JetBrains Mono', monospace; font-size: 10px; color: #55565C; }
.hd-tile-copy { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; margin: -4px -6px -4px 2px; background: none; border: 1px solid #24262B; color: #93959C; font-size: 10px; cursor: pointer; }
.hd-tile-copy:hover { border-color: #E11D2E; color: #E11D2E; }
.hd-tile-copy.copied { border-color: #4ADE80; color: #4ADE80; }
.hd-asset-fits { display: inline-flex; gap: 4px; margin-left: auto; }
.hd-asset-tile { padding: 6px 12px 6px 6px; }
.hd-asset-tile.is-bg { border-color: #4ADE80; box-shadow: inset 0 0 0 1px #4ADE80; }
.hd-asset-tinted { color: #FACC15; border-color: #FACC15; }
.hd-asset-slider { display: flex; align-items: center; gap: 10px; margin: 8px 0; font-size: 12px; color: #cbd5e1; }
.hd-asset-slider > span:first-child { width: 78px; }
.hd-asset-slider input { flex: 1; accent-color: #E11D2E; }
.hd-asset-slider-val { width: 44px; text-align: right; font-family: 'JetBrains Mono', monospace; }
.hd-asset-bg { width: auto; padding: 0 6px; gap: 4px; font-family: 'JetBrains Mono', monospace; font-size: 10px; letter-spacing: .06em; }
.hd-asset-bg .hd-bg-box { width: 11px; height: 11px; border: 1px solid currentColor; display: inline-flex; align-items: center; justify-content: center; font-size: 8px; }
.hd-asset-bg.on { border-color: #4ADE80; color: #0B0C10; background: #4ADE80; }
.hd-asset-bg:disabled { opacity: .5; cursor: default; }
.hd-asset-bg-badge { position: absolute; right: 2px; top: 2px; background: #4ADE80; color: #0B0C10; font-size: 8px; font-weight: 700; padding: 1px 3px; line-height: 1; pointer-events: none; }
.hd-asset-thumb { width: 44px; height: 44px; flex: none; object-fit: contain; background: repeating-conic-gradient(#1A1B1F 0 25%, #111215 0 50%) 0 0 / 10px 10px; border: 1px solid #24262B; }
.hd-asset-add { border-style: dashed; }
.hd-asset-del.sure { border-color: #F4636F; color: #F4636F; }
.hd-asset-input { background: #111215; border: 1px solid #3a3c42; color: #F4F2EE; padding: 4px 6px; font: inherit; font-size: 13px; outline: none; min-width: 140px; }
.hd-asset-row { display: flex; align-items: center; gap: 10px; padding: 6px; border: 1px solid #24262B; background: #0B0C0E; }
.hd-asset-err { font-size: 12px; color: #F4636F; margin-bottom: 8px; }
.hd-asset-cat { margin-bottom: 10px; }
.hd-asset-cat-hdr { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
.hd-asset-cat-ic { color: #93959C; font-size: 11px; }
.hd-asset-cat-name { font-size: 12px; font-weight: 700; color: #C9CBD1; text-transform: uppercase; letter-spacing: .04em; }
.hd-asset-cat-pick { display: flex; flex-wrap: wrap; gap: 6px; }
.hd-pager-btn { min-width: 18px; height: 18px; padding: 0 3px; background: none; border: 1px solid #24262B; color: #93959C; font-family: 'JetBrains Mono', monospace; font-size: 10px; font-weight: 700; line-height: 1; cursor: pointer; }
.hd-pager-btn:hover { border-color: #E11D2E; color: #F4F2EE; }
.hd-pager-btn.on { border-color: #E11D2E; background: rgba(225,29,46,0.12); color: #E11D2E; }
.hd-pager-btn.auto.on { border-color: #4ADE80; background: rgba(74,222,128,0.1); color: #4ADE80; }
.hd-asset-thumb-video { object-fit: contain; }
`;
