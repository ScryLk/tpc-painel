const paths = {
  tick: 'm5 12 4 4L19 6',
  message: 'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2ZM8 9h8m-8 4h5',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18m-13 5h3',
  calendarCheck: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  hourglass: 'M5 3h14M5 21h14M7 3v3q0 3 5 6 5 3 5 6v3M17 3v3q0 3-5 6-5 3-5 6v3',
  document: 'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h5',
  money: 'M2 5h20v14H2z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M5 12h.5m13 0h.5',
  check: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M8 12l3 3 5-6',
  plus: 'M5 12h14M12 5v14',
  board: 'M3 4h4v16H3z M10 4h4v10h-4z M17 4h4v13h-4z',
  team: 'M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm4-3a4 4 0 0 1 0 7m1 3a4 4 0 0 1 3 4v2',
  sliders: 'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  list: 'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  refresh: 'M20 10a8 8 0 0 0-14-4L3 9m0-6v6h6m-5 5a8 8 0 0 0 14 4l3-3m0 6v-6h-6',
  inbox: 'M2 13l4-9h12l4 9v7H2zm0 0h6l2 3h4l2-3h6',
  reply: 'M10 5 2 12l8 7v-5c6 0 9 1 12 5-1-9-5-10-12-10z',
  archive: 'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  close: 'M6 6l12 12M6 18 18 6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  car: 'M3 11l3-6h12l3 6v7H3zM3 11h18M6 14h2m8 0h2M5 18v2m14-2v2',
  funnel: 'M3 4h18l-7 9v6l-4 2v-8z',
  chevron: 'm6 9 6 6 6-6',
  warning: 'M12 8v5m0 3v.2M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0Z',
}

export type IconName = keyof typeof paths

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      className="shrink-0"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
