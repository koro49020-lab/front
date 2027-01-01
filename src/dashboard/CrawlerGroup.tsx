// DisplayHud "Corner crawler" group: gold caution-tape banners in the top-left
// and bottom-right corners, the tournament name crawling along them.
// The link is public/crawler.html with the name in the hash: no app code and
// no backend call. Sizes and speed are set on that page's own controller,
// which sits below the 1080 line so a 1920x1080 OBS source never shows it.
import React, { useState } from 'react';
import { FaCheck, FaExternalLinkAlt, FaLink } from 'react-icons/fa';

export function crawlerLink(tournamentName: string, origin = window.location.origin): string {
  const q = new URLSearchParams({ t: tournamentName.trim() || 'TOURNAMENT' });
  return `${origin}/crawler.html#${q.toString()}`;
}

export default function CrawlerGroup({ tournamentName }: { tournamentName: string }) {
  const [copied, setCopied] = useState(false);
  const link = crawlerLink(tournamentName);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt('Copy this link', link);
    }
  };
  return (
    <div className="hd-group">
      <div className="hd-group-hdr">
        <span className="hd-group-label">Corner crawler</span>
        <span className="hd-group-hint">gold tape, top-left + bottom-right · sizes &amp; speed on the page, under the 1080 line</span>
      </div>
      <div className="hd-tiles">
        <div className="hd-tile" title="Open the crawler and its controller (new tab)" onClick={() => window.open(link, '_blank')}>
          <span className="hd-tile-text">
            <span className="hd-tile-label">Gold crawler</span>
            <span className="hd-tile-sub">{tournamentName || 'Tournament name'}</span>
          </span>
          <FaExternalLinkAlt className="hd-tile-ic" />
          <button type="button" className={`hd-tile-copy ${copied ? 'copied' : ''}`} title="Copy the OBS browser link" onClick={(e) => { e.stopPropagation(); copy(); }}>
            {copied ? <FaCheck /> : <FaLink />}
          </button>
        </div>
      </div>
    </div>
  );
}
