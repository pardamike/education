import { useId } from 'react'
import { COLOURS, type ColourName } from './players'

/** The player’s baby T. rex, peeking out of its cracked shell. */
export function Mascot({ colour }: { colour: ColourName }) {
  const id = useId()
  const { body, belly } = COLOURS[colour]
  const edge = `color-mix(in srgb, ${body} 35%, #17382c)`
  return (
    <svg className="picker-mascot" viewBox="0 0 236 226" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-skin`} x2="0" y2="1">
          <stop stopColor={`color-mix(in srgb, ${body} 75%, white)`} />
          <stop offset=".58" stopColor={body} />
          <stop offset="1" stopColor={`color-mix(in srgb, ${body} 76%, #285443)`} />
        </linearGradient>
        <linearGradient id={`${id}-shell`} x2=".22" y2="1">
          <stop stopColor="#fff9db" />
          <stop offset=".63" stopColor="#ffe4a5" />
          <stop offset="1" stopColor="#eab168" />
        </linearGradient>
      </defs>
      <ellipse cx="114" cy="211" rx="79" ry="9" fill="#233f2b" opacity=".19" />
      <g stroke="#ae7746" strokeWidth="4.3" strokeLinejoin="round">
        <path d="m30 135-12-10 1 16 14 3Z" fill="#ffe4a5" />
        <path d="m194 150 16-8-8 19-12-2Z" fill="#fff1c6" />
        <path d="M52 153q12-26 63-27 51 3 64 26l-9 30-109 1Z" fill="#d49b61" />
      </g>
      <g className="mascot-dino" stroke={edge} strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M80 171c-15-12-23-26-23-48 0-8 2-15 5-21C45 88 42 67 51 47c9-22 31-34 55-32 21 1 39 13 50 29 11-3 22-2 32 2 18 7 24 22 20 36-4 18-25 29-52 32 0 24-10 47-24 58Z" fill={`url(#${id}-skin)`} />
        <path d="M126 109c14 4 24 7 39 3 14-3 27-9 35-17-11 12-26 19-44 21-1 19-7 36-16 48l-47 2c12-13 17-36 18-53Z" fill={belly} stroke="none" />
        <path d="M56 55c7-19 27-31 44-31M66 58l-3 6" stroke={belly} strokeWidth="5.2" opacity=".64" fill="none" />
        <path d="M81 112q-7 18 9 25l12-8q7-3 10 3m-10-3 1 8" fill="none" strokeWidth="4" />
        <ellipse cx="184" cy="57" rx="4.6" ry="3.4" transform="rotate(21 184 57)" fill={edge} stroke="none" />
        <path d="M144 88q6 13 22 12 15-1 22-14m-46 4 5-3" fill="none" strokeWidth="3.8" />
        <ellipse cx="128" cy="89" rx="13" ry="6" transform="rotate(-9 128 89)" fill={belly} opacity=".73" stroke="none" />
        <g fill={edge} opacity=".7" stroke="none">
          <circle cx="164" cy="76" r="2.5" /><circle cx="173" cy="72" r="2.3" /><circle cx="180" cy="78" r="1.9" />
          <circle cx="70" cy="85" r="3.3" /><circle cx="77" cy="93" r="2.3" />
        </g>
        <path d="M90 44q9-12 21-10" fill="none" strokeWidth="4.6" />
        <g className="mascot-eye">
          <ellipse cx="109" cy="63" rx="21" ry="24" transform="rotate(9 109 63)" fill="#fffdf0" strokeWidth="3.3" />
          <ellipse cx="114" cy="64" rx="14.9" ry="17.3" fill="#203a32" stroke="none" />
          <path d="M106 71q6 10 16 3-5 9-12 4Z" fill={body} stroke="none" />
          <circle cx="119" cy="57.5" r="5.7" fill="white" stroke="none" />
          <circle cx="107.5" cy="69" r="2.7" fill="#fff8da" stroke="none" />
        </g>
      </g>
      <path d="m43 150 20 11 15-14 17 15 24-11 17 15 22-12 13 13 17-14c-3 30-24 55-56 59-45 6-77-12-89-62Z" fill={`url(#${id}-shell)`} stroke="#ac7445" strokeWidth="4.7" strokeLinejoin="round" />
      <path d="m53 162 11 6 14-12 17 14 23-10 17 13 22-10 13 11 9-6" fill="none" stroke="#fff7d7" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m91 165 2 11-5 5 4 8m43-18-2 11 7 4" fill="none" stroke="#b98650" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx="72" cy="178" rx="4.8" ry="3.5" transform="rotate(34 72 178)" fill="#d19758" opacity=".66" />
      <ellipse cx="151" cy="185" rx="7" ry="4.5" transform="rotate(-29 151 185)" fill="#d19758" opacity=".55" />
      <circle cx="114" cy="195" r="3.8" fill="#e2ab65" />
    </svg>
  )
}
