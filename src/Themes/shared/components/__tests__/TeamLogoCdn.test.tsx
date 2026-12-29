/* eslint-disable testing-library/no-container, testing-library/no-node-access -- same DOM-attribute checks as TeamLogo.test.tsx */
import React from 'react';
import { fireEvent, render } from '@testing-library/react';

jest.mock('../../../../login/api.tsx', () => ({
  __esModule: true,
  RELAY_ORIGIN: 'http://127.0.0.1:8788',
  isOverlayRoute: () => true,
}));

// eslint-disable-next-line import/first
import { TeamLogo } from '../TeamLogo';

const C = 'https://res.cloudinary.com/dczgqqgdp/image/upload';
const relay = (u: string) => `http://127.0.0.1:8788/img?u=${encodeURIComponent(u)}`;

describe('TeamLogo CDN variants (overlay route)', () => {
  it('renders the sized variant through the relay, then direct, then the fallback', () => {
    const { container } = render(<TeamLogo logo={`${C}/v1/teams/logos/a.png`} fallback="/def_logo.png" />);
    const img = container.querySelector('img')!;
    const direct = `${C}/f_avif,q_auto:good,c_limit,w_256/v1/teams/logos/a.png`;
    expect(img.getAttribute('src')).toBe(relay(direct));
    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe(direct);
    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe('/def_logo.png');
  });

  it('torLogo variant on request; GIFs untouched apart from the relay wrap', () => {
    const { container } = render(<div>
      <TeamLogo logo={`${C}/v1/t.png`} variant="torLogo" />
      <TeamLogo logo={`${C}/v1/t.gif`} variant="torLogo" />
    </div>);
    const srcs = Array.from(container.querySelectorAll('img')).map((i) => i.getAttribute('src'));
    expect(srcs).toEqual([relay(`${C}/f_avif,q_auto:good,c_limit,w_512/v1/t.png`), relay(`${C}/v1/t.gif`)]);
  });
});
