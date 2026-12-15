import type { ReactNode } from "react";

/** Unique, modern stroke icons for every staff-portal sidebar section. */
const PATHS: Record<string, ReactNode> = {
  overview: (<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>),
  visitors: (<><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>),
  payments: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v10M15 9.2c-.7-1-1.7-1.4-3-1.4-1.8 0-3 .9-3 2.2 0 3 6 1.7 6 4.2 0 1.3-1.3 2.3-3 2.3-1.4 0-2.5-.5-3.2-1.5" /></>),
  members: (<><circle cx="9" cy="8" r="3.2" /><path d="M3.5 20c.6-3.2 2.8-4.8 5.5-4.8s4.9 1.6 5.5 4.8" /><circle cx="17" cy="9" r="2.6" /><path d="M16 15.4c2.3.2 3.9 1.7 4.4 4.1" /></>),
  funds: (<><path d="M12 20.5S4 15.6 4 9.8C4 6.9 6.2 5 8.6 5c1.4 0 2.7.7 3.4 1.9C12.7 5.7 14 5 15.4 5 17.8 5 20 6.9 20 9.8c0 5.8-8 10.7-8 10.7Z" /></>),
  expenses: (<><path d="M6 3h12v18l-2-1.6L14 21l-2-1.6L10 21l-2-1.6L6 21V3Z" /><path d="M9 8h6M9 12h6" /></>),
  pledges: (<><rect x="3.5" y="8" width="17" height="4" rx="1" /><path d="M5 12v8h14v-8M12 8v12M12 8s-4.2.3-4.2-2C7.8 4.3 9 3.5 10 3.9c1.6.7 2 4.1 2 4.1Zm0 0s4.2.3 4.2-2c0-1.7-1.2-2.5-2.2-2.1-1.6.7-2 4.1-2 4.1Z" /></>),
  events: (<><rect x="3.5" y="5" width="17" height="16" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>),
  petitions: (<><path d="m3 11 14-5v12L3 13v-2Z" /><path d="M7 13.5V19a1.5 1.5 0 0 0 3 0v-4.4M20.5 8.2a4.5 4.5 0 0 1 0 7.6" /></>),
  media: (<><circle cx="12" cy="12" r="9" /><path d="m10 8.5 6 3.5-6 3.5v-7Z" /></>),
  content: (<><path d="M5 20h14M6.5 16.8 17.6 5.7a2.1 2.1 0 0 1 3 0c.8.8.8 2.1 0 2.9L9.5 19.7l-3.8.7.8-3.6Z" /></>),
  shop: (<><path d="M5.5 8h13l-1 12.5a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20.5L5.5 8Z" /><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" /></>),
  enquiries: (<><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="m4 7.5 8 5.5 8-5.5" /></>),
  notifications: (<><path d="M6 9.5a6 6 0 0 1 12 0c0 4 1.2 5.3 1.2 5.3H4.8S6 13.5 6 9.5Z" /><path d="M10 18.5a2.2 2.2 0 0 0 4 0" /></>),
  settings: (<><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" /></>),
  eye: (<><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>),
  shield: (<><path d="M12 3 5 5.8v5.4c0 4.6 2.9 7.7 7 9.3 4.1-1.6 7-4.7 7-9.3V5.8L12 3Z" /><path d="m9 11.8 2.2 2.2 4-4.2" /></>),
  chart: (<><path d="M4 4v16h16" /><path d="M8 16v-5M12 16V7M16 16v-8" /></>),
};

export default function StaffIcon({ name, size = 19 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      {PATHS[name] ?? PATHS.overview}
    </svg>
  );
}
