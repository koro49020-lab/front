// Small preview of a HUD asset. A picture uses a Cloudinary-sized thumbnail;
// a video is shown with a muted <video> of the stored file. (Cloudinary's
// first-frame poster URL answers with the video itself for these uploads, so
// an <img> of it stayed blank.) preload="metadata" + #t=0.1 shows the first
// frame without playing; the bytes come from Cloudinary, not the backend.
import React from 'react';
import { type HudAsset, assetKind, assetThumb } from './hudAssets';

const AssetThumb: React.FC<{
  asset: Pick<HudAsset, 'url' | 'kind'>;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}> = ({ asset, size = 96, className, style }) =>
  assetKind(asset) === 'video' ? (
    <video
      className={className}
      style={style}
      src={`${asset.url}#t=0.1`}
      muted
      playsInline
      preload="metadata"
      onMouseEnter={(e) => { e.currentTarget.loop = true; e.currentTarget.play().catch(() => {}); }}
      onMouseLeave={(e) => { e.currentTarget.pause(); }}
    />
  ) : (
    <img className={className} style={style} src={assetThumb(asset.url, size)} alt="" loading="lazy" />
  );

export default AssetThumb;
