// KapiiraIQ's waiting mark: a ball spinning in the middle while three "players" pass around it.
export default function Spinner({ text = "Loading..." }: { text?: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-10">
      <style>{`
        .kq-orbit,.kq-ball{transform-origin:50px 50px}
        .kq-orbit{animation:kq-turn 1.4s linear infinite}
        .kq-ball{animation:kq-turn 2.8s linear infinite reverse}
        @keyframes kq-turn{to{transform:rotate(360deg)}}
        @media (prefers-reduced-motion:reduce){.kq-orbit,.kq-ball{animation:none}}
      `}</style>
      <svg viewBox="0 0 100 100" width="72" height="72" aria-hidden="true">
        <circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="2" />
        <g className="kq-orbit">
          <circle cx="50" cy="12" r="8" fill="#10b981" />
          <circle cx="83" cy="69" r="6" fill="#fbbf24" />
          <circle cx="17" cy="69" r="4" fill="#38bdf8" />
        </g>
        <g className="kq-ball">
          <circle cx="50" cy="50" r="18" fill="#f8fafc" stroke="#0f172a" strokeWidth="2" />
          <path d="M50 42l7.6 5.5-2.9 9h-9.4l-2.9-9z" fill="#0f172a" />
          <path d="M50 42V32M57.600 47.500l9.500-3M54.700 56.500l5.900 8M45.300 56.500l-5.900 8M42.400 47.500l-9.500-3" stroke="#0f172a" strokeWidth="2" />
        </g>
      </svg>
      <p className="text-sm opacity-70">{text}</p>
    </div>
  );
}
