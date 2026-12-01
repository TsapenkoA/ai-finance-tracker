import type { SVGProps } from "react";

const paths = {
  layers: (
    <>
      <path d="m12 2 10 5-10 5L2 7l10-5Zm-10 10 10 5 10-5M2 17l10 5 10-5" />
    </>
  ),
  income: <path d="m5 5 14 14M5 19h14V5" />,
  expense: <path d="M5 19 19 5M5 5h14v14" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <path d="m16 16 6 6" />
    </>
  ),
  tag: (
    <>
      <path d="M3 3h8l10 10-8 8L3 11V3Z" />
      <circle cx="7.5" cy="7.5" r="1" />
    </>
  ),
  filter: (
    <>
      <path d="m4 8 4-5h7l5 5-9 12-9-7 2-5Z" />
      <path d="m7 9 5-6M6 13l8-10m-3 13 8-10" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 2v6m10-6v6M3 11h18" />
    </>
  ),
  down: <path d="m6 9 6 6 6-6" />,
  left: <path d="m15 5-7 7 7 7" />,
  right: <path d="m9 5 7 7-7 7" />,
  edit: (
    <>
      <path d="m14 5 5 5M3 21l2-7L17 2a2 2 0 0 1 5 5L10 19l-7 2Zm0 0h18" />
    </>
  ),
  trash: (
    <>
      <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
    </>
  ),
  coffee: (
    <>
      <path d="M4 8h13v9a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Zm13 1h2a3 3 0 0 1 0 6h-2M3 23h16M7 2v3m5-3v3" />
    </>
  ),
  cart: (
    <>
      <path d="M2 3h3l3 13h11l3-10H6M9 20h.01M18 20h.01" />
      <circle cx="9" cy="20" r="1" />
      <circle cx="18" cy="20" r="1" />
    </>
  ),
  car: (
    <>
      <path d="m4 9 2-6h12l2 6M3 9h18v10H3V9Zm2 10v3m14-3v3M3 14h18M6 12h1m10 0h1" />
    </>
  ),
  home: (
    <>
      <path d="m2 11 10-9 10 9M5 9v13h14V9M9 22V12h6v10" />
    </>
  ),
  bolt: <path d="m13 2-10 12h8l-1 8 11-13h-8l1-7Z" />,
  health: (
    <>
      <rect x="3" y="7" width="18" height="14" rx="2" />
      <path d="M8 7V3h8v4m-4 4v6m-3-3h6" />
    </>
  ),
  game: (
    <>
      <path d="M7 6h10c3 0 4 3 5 11 0 3-3 4-5 1l-2-2H9l-2 2c-2 3-5 2-5-1C3 9 4 6 7 6Z" />
      <path d="M7 9v6m-3-3h6m7-2h.01m3 3h.01" />
    </>
  ),
  bag: (
    <>
      <path d="M4 7h16l1 15H3L4 7Zm4 2V5a4 4 0 0 1 8 0v4" />
    </>
  ),
  book: (
    <>
      <path d="M12 5C8 2 4 2 2 3v17c3-1 7-1 10 2 3-3 7-3 10-2V3c-3-1-7-1-10 2Zm0 0v17" />
    </>
  ),
  card: (
    <>
      <rect x="2" y="4" width="20" height="16" rx="3" />
      <path d="M2 9h20M6 15h4" />
    </>
  ),
  more: (
    <>
      <circle cx="4" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="20" cy="12" r="1" />
    </>
  ),
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  transactions: (
    <>
      <path d="M4 7h16m-5-5 5 5-5 5M20 17H4m5-5-5 5 5 5" />
    </>
  ),
  assistant: (
    <path d="M12 2c1.6 6.1 3.9 8.4 10 10-6.1 1.6-8.4 3.9-10 10C10.4 15.9 8.1 13.6 2 12c6.1-1.6 8.4-3.9 10-10Z" />
  ),
  wallet: (
    <>
      <path d="M20 8V5a2 2 0 0 0-2.5-1.9l-12 3A2 2 0 0 0 4 8v11a2 2 0 0 0 2 2h14V8H6a2 2 0 0 1 0-4" />
      <path d="M20 12h-5a2 2 0 0 0 0 4h5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12 4 4L19 6" />,
  alert: (
    <>
      <path d="m10.3 4-8 14a2 2 0 0 0 1.7 3h16a2 2 0 0 0 1.7-3l-8-14a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4m0 4h.01" />
    </>
  ),
  close: <path d="m6 6 12 12M6 18 18 6" />,
  loader: <path d="M21 12a9 9 0 1 1-9-9" />,
  connection: (
    <>
      <path d="M5 12a10 10 0 0 1 14 0M2 8a15 15 0 0 1 20 0M8 16a5 5 0 0 1 8 0" />
      <path d="M12 20h.01" />
    </>
  ),
};

export type IconName = keyof typeof paths;

interface IconProps extends SVGProps<SVGSVGElement> {
  name: IconName;
}

export function Icon({ name, ...props }: IconProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
