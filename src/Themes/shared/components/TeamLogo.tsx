// Team logo that fades to the team's flag and back every N s (SWITCH FLAGS seconds, default 5; global, synced
// clock — see hooks/logoFlagSwitch.ts). Drop-in for the plain team-logo
// <img>/<image> every theme used to render: all other props pass straight
// through to the single element, so sizing/classes are unchanged. Teams
// without a real flag render exactly the logo, as before.

import React, { useEffect, useState } from 'react';
import { useLogoFlagSwitch } from '../hooks/logoFlagSwitch';
import { cdnImg, directFromRelay, type CdnVariant } from '../cdnImage';

type Src = string | null | undefined;

interface LogoFlagProps {
  /** The team logo URL (`team.teamLogo`). */
  logo?: Src;
  /** The team flag URL (`team.teamFlag`); empty/default = no switching. */
  flag?: Src;
  /** Shown when the logo is empty or fails to load. */
  fallback?: string;
  /** CDN size for the logo: 'logo' (256 px, default) or 'torLogo' (512 px). The flag is always 'flag'. */
  variant?: CdnVariant;
}

/**
 * Logo with fallback: the sized CDN variant (through the local relay on overlay
 * routes); on a load error the direct variant (relay couldn't serve it), then
 * the fallback. The fallback is also used for an empty logo.
 */
function useLogoSrc(logo: Src, fallback: string | undefined, variant: CdnVariant) {
  const primary = (logo ? String(cdnImg(logo, variant)) : '') || fallback || '';
  // 0 = primary, 1 = direct variant (relay failed), 2 = fallback; per primary URL.
  const [stage, setStage] = useState<{ url: string; n: number }>({ url: primary, n: 0 });
  useEffect(() => { setStage((s) => (s.url === primary ? s : { url: primary, n: 0 })); }, [primary]);
  const n = stage.url === primary ? stage.n : 0;
  const direct = directFromRelay(primary);
  const src = n === 0 ? primary : n === 1 && direct ? direct : (fallback || primary);
  /** `current`: the element's src now (the page-wide relay listener may already have moved it to `direct`). */
  const onLogoError = (current?: string | null) => {
    if (n === 0 && direct && current !== direct) setStage({ url: primary, n: 1 });
    else if (fallback && src !== fallback) setStage({ url: primary, n: 2 });
  };
  return { src, onLogoError };
}

type ImgProps = Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> & LogoFlagProps;

export const TeamLogo: React.FC<ImgProps> = ({ logo, flag, fallback, variant = 'logo', onError, alt = '', ...rest }) => {
  const { ref, flagSrc, dropFlag } = useLogoFlagSwitch<HTMLImageElement>(flag, 'flag');
  const { src, onLogoError } = useLogoSrc(logo, fallback, variant);
  return (
    <img
      {...rest}
      ref={ref}
      alt={alt}
      src={flagSrc || src || undefined}
      onError={(e) => {
        const current = e.currentTarget.getAttribute('src');
        if (flagSrc) { dropFlag(current); return; }
        onLogoError(current);
        onError?.(e);
      }}
    />
  );
};

type SvgImageProps = Omit<React.SVGProps<SVGImageElement>, 'href' | 'ref'> & LogoFlagProps & {
  /** Element to render — e.g. `motion.image` for an animated logo. Default `<image>`. */
  as?: React.ElementType;
  [key: string]: unknown;
};

export const TeamLogoSvg: React.FC<SvgImageProps> = ({ logo, flag, fallback, variant = 'logo', onError, as: As = 'image', ...rest }) => {
  const { ref, flagSrc, dropFlag } = useLogoFlagSwitch<SVGImageElement>(flag, 'flag');
  const { src, onLogoError } = useLogoSrc(logo, fallback, variant as CdnVariant);
  return (
    <As
      {...rest}
      ref={ref}
      href={flagSrc || src || undefined}
      onError={(e: React.SyntheticEvent<SVGImageElement, Event>) => {
        const current = e.currentTarget.getAttribute('href');
        if (flagSrc) { dropFlag(current); return; }
        onLogoError(current);
        (onError as ((ev: React.SyntheticEvent<SVGImageElement, Event>) => void) | undefined)?.(e);
      }}
    />
  );
};
