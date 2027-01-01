// Hue / saturation of one HUD asset, set from its tile (AssetsGroup.tsx).
// Every browser link of this file already open in OBS changes at once: the
// desktop app's local relay keeps the value and pushes it to asset.html
// (see assetColorStore.ts). Nothing goes to the backend.
import React from 'react';
import { type HudAsset } from './hudAssets';
import AssetThumb from './AssetThumb';
import {
  DEFAULT_ASSET_COLOR, HUE_RANGE, SAT_RANGE, assetColorFilter, isDefaultColor,
  refreshAssetColors, setAssetColor, useAssetColors,
} from './assetColorStore.ts';

const AssetColor: React.FC<{ asset: HudAsset; onClose: () => void }> = ({ asset, onClose }) => {
  const { colors, relay } = useAssetColors();
  const c = colors[asset.url] || DEFAULT_ASSET_COLOR;
  const set = (patch: Partial<typeof c>) => setAssetColor(asset.url, { ...c, ...patch });

  return (
    <div className="hd-modal-backdrop" onClick={onClose}>
      <div className="hd-modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div className="hd-modal-hdr">
          <span className="hd-modal-title">Colour — {asset.label}</span>
          <button className="hd-modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="hd-modal-sub">
          Changes every OBS link of this file at once, through the desktop app on this PC. Nothing is sent to the server.
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', margin: '10px 0', background: 'repeating-conic-gradient(#222 0 25%, #2c2c2c 0 50%) 0 0 / 16px 16px' }}>
          <AssetThumb asset={asset} size={360} style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain', filter: assetColorFilter(c) || undefined }} />
        </div>
        <label className="hd-asset-slider">
          <span>Hue</span>
          <input
            type="range" min={HUE_RANGE.min} max={HUE_RANGE.max} step={1} value={c.hue}
            aria-label="Hue" disabled={relay === 'down'}
            onChange={(e) => set({ hue: Number(e.target.value) })}
          />
          <span className="hd-asset-slider-val">{c.hue}°</span>
        </label>
        <label className="hd-asset-slider">
          <span>Saturation</span>
          <input
            type="range" min={SAT_RANGE.min} max={SAT_RANGE.max} step={1} value={c.sat}
            aria-label="Saturation" disabled={relay === 'down'}
            onChange={(e) => set({ sat: Number(e.target.value) })}
          />
          <span className="hd-asset-slider-val">{c.sat}%</span>
        </label>
        {relay === 'down' && (
          <div className="hd-asset-err" style={{ marginTop: 8 }}>
            The desktop app's relay is not running on this PC, so the colour can't be set.{' '}
            <button type="button" className="hd-data-link-btn" onClick={() => refreshAssetColors()}>RETRY</button>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
          <button className="hd-data-link-btn" disabled={isDefaultColor(c) || relay === 'down'} onClick={() => setAssetColor(asset.url, DEFAULT_ASSET_COLOR)}>RESET</button>
          <button className="hd-data-link-btn" onClick={onClose} style={{ borderColor: '#E11D2E' }}>DONE</button>
        </div>
      </div>
    </div>
  );
};

export default AssetColor;
