// Stroke icons for the public homepage (server-safe, decorative by default).
// Callers that render an icon as the ONLY content of a control must give the
// control its own aria-label — the svg itself is always aria-hidden.

const PATHS = {
  calendar:
    "M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5",
  menu: "M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5",
  x: "M6 18L18 6M6 6l12 12",
  arrow: "M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3",
  plus: "M12 4.5v15m7.5-7.5h-15",
  external:
    "M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25",
} satisfies Record<string, string>;

export type HomeIconName = keyof typeof PATHS;

export function HomeIcon({ name, className = "w-5 h-5" }: { name: HomeIconName; className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={PATHS[name]} />
    </svg>
  );
}
