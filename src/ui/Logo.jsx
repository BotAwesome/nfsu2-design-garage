// The tool's own mark: a fan of paint swatches beside its name in drawn letters, so it looks the same
// with every font. Drawn like the mark of Dyno Garage. Nothing of it comes from the game or its publisher.

/** Letters on a grid 10 wide and 14 high. */
const LETTERS = {
  D: 'M0 0H7L10 3V11L7 14H0ZM3 3V11H6L7 10V4L6 3Z',
  E: 'M0 0H10V3H3V5.5H8V8.5H3V11H10V14H0Z',
  S: 'M3 0H10V3H4L3 4V5L4 5.5H7L10 8.5V11L7 14H0V11H6L7 10V9L6 8.5H3L0 5.5V3Z',
  I: 'M1 0H9V3H6.5V11H9V14H1V11H3.5V3H1Z',
  G: 'M3 0H10V3H4L3 4V10L4 11H7V9H5V6H10V14H3L0 11V3Z',
  N: 'M0 14V0H3L7 8V0H10V14H7L3 6V14Z',
  A: 'M0 14V4L4 0H6L10 4V14H7V10H3V14ZM3 7H7V5L5.5 3.5H4.5L3 5Z',
  R: 'M0 0H7L10 3V6L8 8L10.5 14H7.2L5 8.5H3V14H0ZM3 3V5.5H6.5L7 5V3.5L6.5 3Z',
};

const word = (text, step = 12) => [...text].map((letter, i) => <path key={i} d={LETTERS[letter]} transform={`translate(${i * step} 0)`} />);

// Cut corners like the letters; the swatches turn around the pin below them.
const SWATCH = 'M-1.6 -22.26H1.6L3.2 -20.66V0.5L2.2 1.5H-2.2L-3.2 0.5V-20.66Z';
const SWATCHES = [[-33, '#d5281d'], [-11, '#d29b12'], [11, '#6cc21f'], [33, '#2bb8e0']];
// GARAGE is spread to the width of DESIGN (70 units) at the smaller size.
const SMALL = 0.657;
const SPREAD = (70 / SMALL - 10) / 5;

export default function Logo({ label, className = '' }) {
  return (
    <svg className={className} viewBox="-1 0 112 28" role="img" aria-label={label}>
      <g transform="translate(0 1.5)">
        {SWATCHES.map(([angle, colour]) => (
          <path key={angle} transform={`translate(14 22.1) rotate(${angle})`} d={SWATCH} fill={colour} stroke="#0b0c0b" strokeWidth="0.8" />
        ))}
        <path fill="#fff" d="M16.22 23.02 14.92 24.32H13.08L11.78 23.02V21.18L13.08 19.88H14.92L16.22 21.18Z" />
        <path fill="#0b0c0b" d="M14.92 22.48 14.38 23.02H13.62L13.08 22.48V21.72L13.62 21.18H14.38L14.92 21.72Z" />
      </g>
      <g transform="translate(36.5 1.2) skewX(-12)" fillRule="evenodd">
        <g fill="#fff">{word('DESIGN')}</g>
        <g fill="#8fdcf2" transform={`translate(0 16.4) scale(${SMALL})`}>{word('GARAGE', SPREAD)}</g>
      </g>
    </svg>
  );
}
