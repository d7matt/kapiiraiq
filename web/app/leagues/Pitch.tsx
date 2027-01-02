// The league module's signature: a mown pitch with chalk lines.
export default function Pitch({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-3xl p-5 text-white"
      style={{ background: "repeating-linear-gradient(90deg,#0b6b43 0 44px,#0a5c3a 44px 88px)" }}>
      <span aria-hidden="true" className="absolute -right-14 top-1/2 h-40 w-40 -translate-y-1/2 rounded-full border-2 border-white/30" />
      <span aria-hidden="true" className="absolute inset-y-0 right-6 w-0.5 bg-white/30" />
      <div className="relative max-w-[85%] space-y-2">
        <p className="text-3xl font-black leading-tight tracking-tight">{title}</p>
        {children}
      </div>
    </div>
  );
}
