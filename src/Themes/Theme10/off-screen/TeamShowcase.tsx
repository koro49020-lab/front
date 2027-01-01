// THEME10 HIGHLIGHT SCHEDULE — PARTICIPATING TEAMS showcase. It takes the
// place of the #1 block + standings table while the controller's PARTICIPATING
// TEAMS switch is on, and shows one team at a time:
//
//   PARTICIPATING TEAMS        3 / 16
//              ◆
//           ◆     ◆      ← always 4 players in a diamond, centred: the real
//              ◆            photo, else a default character (same when the
//       [logo]  TAG         team has no photos at all)
//                           ← logo + name pop up from below
//       FULL TEAM NAME
//
// Teams rotate every `sec` seconds. Each team is a keyed remount, so the pop
// animations are plain CSS keyframes (no per-frame JS, light on the PC).
import React, { useEffect, useState } from 'react';
import { TeamLogo } from '../../shared/components/TeamLogo';
import { playerPhoto } from '../../shared/playerPhoto.ts';
import { isDefaultPhoto, characterForPlayer, characterOnError } from '../../shared/defaultCharacter';
import { type Palette } from '../shell';
import { FONT, MIN_TEXT, Squeeze, fit, TEXT_SHADOW, DEF_LOGO } from '../kit';

const KEYFRAMES = `
@keyframes t10TsUp { from { opacity: 0; transform: translateY(90px) } to { opacity: 1; transform: none } }
@keyframes t10TsPop { from { opacity: 0; transform: scale(.55) } to { opacity: 1; transform: none } }
@keyframes t10TsIn { from { opacity: 0 } to { opacity: 1 } }
`;

const DIAMOND = 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)';

/** A real (uploaded) player photo, or '' (none / a default character). */
export const realPhoto = (p: any): string => {
  const url = String(p?.picUrl ?? '');
  if (!url || isDefaultPhoto(url)) return '';
  return playerPhoto(url) || url;
};

const Diamond = ({ x, y, size, delay, children, pal }: { x: number; y: number; size: number; delay: number; children: React.ReactNode; pal: Palette }) => (
  <div style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, animation: `t10TsPop 520ms cubic-bezier(.2,.9,.3,1.2) ${delay}ms both` }}>
    {/* frame: a slightly larger diamond in the theme colour behind the picture */}
    <div style={{ position: 'absolute', inset: 0, clipPath: DIAMOND, background: pal.accent }} />
    <div style={{ position: 'absolute', inset: 4, clipPath: DIAMOND, background: `linear-gradient(180deg, ${pal.block}, ${pal.dark})`, overflow: 'hidden' }}>
      {children}
    </div>
  </div>
);

export function TeamShowcase({ pal, teams, top, w, h, sec }: {
  pal: Palette; teams: any[]; top: number; w: number; h: number; sec: number;
}) {
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    if (teams.length < 2) return undefined;
    const id = window.setInterval(() => setI((v) => (v + 1) % teams.length), Math.max(2, sec) * 1000);
    return () => window.clearInterval(id);
  }, [teams.length, sec]);

  const team = teams[Math.min(i, teams.length - 1)];
  const STRIP = 44;
  const d = Math.floor(w * 0.42); // one photo diamond (its diagonal): the figure sits in from the edges
  const cx = w / 2;
  // the diamond + the name under it are one group, centred in the black area below the strip
  const NAME_GAP = 22;
  const NAME_H = 130;
  const LIFT = 0; // the bottom (4th) player in its own place: the 4 photos fit into one diamond (user: back like it was)
  const figH = 2 * d - LIFT;
  // sits high: 35% of the spare room above the group, 65% below (user: "bring it up")
  const groupTop = STRIP + Math.max(12, (h - STRIP - (2 * d + NAME_GAP + NAME_H)) * 0.35);
  const cy = groupTop + d; // the middle of the 4-diamond figure
  // always 4 players: a missing photo (or a missing player) shows a default character
  const roster = team?.players || [];
  const people = [0, 1, 2, 3].map((k) => roster[k] ?? { playerName: `${team?.teamTag ?? ''}#${k}` });
  const photos = people.map((p) => realPhoto(p) || characterForPlayer(p));
  const nameTop = groupTop + figH + NAME_GAP;
  const tag = String(team?.teamTag || team?.teamName || '').toUpperCase();
  const name = String(team?.teamName || '').toUpperCase();

  return (
    <div style={{ position: 'absolute', left: 0, top, width: w, height: h, overflow: 'hidden', fontFamily: FONT, lineHeight: 1, background: `linear-gradient(180deg, ${pal.dark} 0%, #0d0d12 70%)` }}>
      <style>{KEYFRAMES}</style>
      <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(135deg, rgba(255,255,255,.035) 0 16px, rgba(255,255,255,0) 16px 46px)' }} />
      <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: STRIP, display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxSizing: 'border-box', padding: '0 14px', background: pal.block, color: '#fff', fontSize: MIN_TEXT + 6 }}>
        <span>PARTICIPATING TEAMS</span>
        {teams.length > 0 && <span style={{ fontSize: MIN_TEXT + 2, padding: '3px 8px', background: 'rgba(0,0,0,.35)', fontVariantNumeric: 'tabular-nums' }}>{Math.min(i, teams.length - 1) + 1} / {teams.length}</span>}
      </div>

      {team ? (
        <div key={`${i}-${team.teamId ?? team._id ?? tag}`} style={{ position: 'absolute', inset: 0 }}>
          {/* top, left, right, bottom — four diamonds that touch into one big diamond */}
          {[[cx, cy - d / 2], [cx - d / 2, cy], [cx + d / 2, cy], [cx, cy + d / 2 - LIFT]].map(([x, y], k) => (
            <Diamond key={k} x={x} y={y} size={d} delay={k * 110} pal={pal}>
              <img src={photos[k]} alt="" decoding="async" onError={characterOnError(people[k])} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center' }} />
            </Diamond>
          ))}

          {/* logo + name, up from below */}
          <div style={{ position: 'absolute', left: 0, right: 0, top: nameTop, height: NAME_H, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', gap: 8, boxSizing: 'border-box', padding: '0 14px', animation: 't10TsUp 600ms cubic-bezier(.2,.8,.2,1) 350ms both' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, maxWidth: '100%' }}>
              <TeamLogo logo={team.teamLogo} flag={team.teamFlag} fallback={DEF_LOGO} alt="" style={{ width: 64, height: 64, objectFit: 'contain', flex: 'none', filter: 'drop-shadow(0 4px 8px rgba(0,0,0,.5))' }} />
              <div style={{ minWidth: 0, overflow: 'hidden' }}>
                <Squeeze style={{ fontSize: fit(tag, 64, 8), color: '#fff', textShadow: TEXT_SHADOW }}>{tag}</Squeeze>
              </div>
            </div>
            {name && name !== tag && (
              <div style={{ maxWidth: '100%', overflow: 'hidden', display: 'flex', justifyContent: 'center', padding: '5px 12px', background: '#fff', animation: 't10TsIn 400ms ease 650ms both' }}>
                <Squeeze origin="center" style={{ fontSize: fit(name, 28, 20), color: pal.onWhite }}>{name}</Squeeze>
              </div>
            )}
          </div>
        </div>
      ) : (
        <span style={{ position: 'absolute', left: 0, right: 0, top: STRIP + 40, textAlign: 'center', fontSize: 28, color: '#fff' }}>NO TEAMS YET</span>
      )}
    </div>
  );
}

/** Every team of the round once (latest data first), in slot order. */
export function participatingTeams(matchDatas: any[]): any[] {
  const byId = new Map<string, any>();
  const photos = (t: any) => (t?.players || []).filter((p: any) => realPhoto(p)).length;
  for (let k = matchDatas.length - 1; k >= 0; k--) {
    for (const t of matchDatas[k]?.teams || []) {
      const id = String(t?.teamId ?? t?._id ?? t?.teamTag ?? '');
      if (!id) continue;
      const have = byId.get(id);
      // keep the latest entry, unless an older one has more real photos
      if (!have || photos(t) > photos(have)) byId.set(id, t);
    }
  }
  return [...byId.values()].sort((a, b) => (Number(a.slot) || 999) - (Number(b.slot) || 999) || String(a.teamName ?? '').localeCompare(String(b.teamName ?? '')));
}
