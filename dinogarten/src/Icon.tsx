// One set of hand-drawn shapes, so the cues look the same on every computer.
const glyphs = {
  speaker: <>
    <path fill="#208fcf" stroke="#166ba1" strokeWidth="3" d="M7 23h10L32 11q4-3 4 3v36q0 6-4 3L17 41H7q-3 0-3-4V27q0-4 3-4Z" />
    <path fill="#67ccf6" d="M8 26h11l13-10v8L19 31H8Z" />
    <path fill="none" stroke="#166ba1" strokeWidth="5" d="M44 23q9 9 0 18m8-26q16 17 0 34"/>
  </>,
  star: <>
    <path fill="#ffb318" stroke="#d87b16" strokeWidth="2.6" d="M29 7q3-6 6 0l7 13 15 3q6 1 2 6L48 40l2 15q1 6-5 3l-13-7-14 7q-5 2-4-4l2-14L5 29q-4-5 2-6l15-3Z"/>
    <path fill="#ffde43" d="M32 6 42 22l15 4-12 12-1 9-12-5-13 6 1-11L7 26l17-4Z"/>
    <path stroke="#fff8bd" strokeWidth="4" d="m15 28 11-2 5-10"/>
  </>,
  volcano: <>
    <path fill="#b2dfed" d="M20 19q-7-9 2-13 5-2 9 2Q39-2 47 5q10 9-2 14Z"/>
    <path fill="#766178" stroke="#423854" strokeWidth="3" d="M5 56 24 20h15l20 36Z"/>
    <path fill="#524363" d="m32 24 8 31h16L38 22Z"/>
    <path fill="#ff7931" d="m12 46 12-27h15l12 23-11-8q-6 14-8-1l-5-2-6 8-3-1Z"/>
    <path fill="#ffe264" d="m23 22 3-5h12l3 6-8-1-3 6-2-6Z"/>
  </>,
  plants: <>
    <path d="M11 56 45 15" stroke="#29835d" strokeWidth="4"/>
    <path d="M32 29Q32 6 57 5 55 27 32 29" fill="#4db770"/>
    <path d="M25 40Q5 33 14 12 29 20 25 40M20 46q14-20 35-13-13 20-35 13" fill="#70b73a"/>
  </>,
  meat: <>
    <path fill="#fff2d8" stroke="#b67c54" strokeWidth="3" d="m22 36-9 8Q2 42 4 51q0 4 7 4c0 9 14 8 10-5l10-8Z"/>
    <path fill="#dd6c38" stroke="#ad4936" strokeWidth="3" d="M20 30C24 3 42 0 54 12 71 32 46 46 29 44 23 42 19 36 20 30Z"/>
    <path stroke="#ffa664" strokeWidth="5" d="M29 23q4-10 13-10"/>
  </>,
  fish: <>
    <path fill="#288ccc" stroke="#18689e" strokeWidth="3" d="M44 27 59 16v32L44 38Q21 60 4 32q15-27 40-5Z"/>
    <path fill="#8edcfd" d="M8 35q17 7 34 0Q23 56 8 35"/>
    <circle cx="19" cy="28" r="4" fill="#18394f"/>
  </>,
  trophy: <>
    <path stroke="#da791b" strokeWidth="5" d="M16 13H5q0 20 17 20m27-20h10q0 20-17 20" fill="none"/>
    <path fill="#ffcf35" stroke="#da791b" strokeWidth="3" d="M14 8h36q0 27-14 31v6l8 6H20l8-6v-6Q14 36 14 8Z"/>
    <path fill="#fff4ac" d="m32 13 3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/>
    <rect x="16" y="49" width="32" height="11" rx="3" fill="#885037"/>
    <path stroke="#ffcf35" strokeWidth="4" d="M25 54h14"/>
  </>
}

export function Icon({ name }: { name: keyof typeof glyphs }) {
  return <svg aria-hidden="true" className="icon" viewBox="0 0 64 64" strokeLinejoin="round" strokeLinecap="round">{glyphs[name]}</svg>
}
