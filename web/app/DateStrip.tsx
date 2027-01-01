export default function DateStrip({ selected }: { selected?: string }) {
  const today = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
  const days = [-2, -1, 0, 1, 2, 3, 4, 5, 6].map((offset) => {
    const d = new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86400000);
    return {
      key: d.toISOString().slice(0, 10),
      name: offset === 0 ? "Today" : d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }),
      number: d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", timeZone: "UTC" }),
    };
  });
  return (
    <nav className="mt-3 flex gap-2 overflow-x-auto pb-1">
      {days.map((d) => (
        <a key={d.key} href={`/day?d=${d.key}`}
          className={`shrink-0 rounded-2xl px-4 py-2 text-center text-xs ${d.key === (selected ?? today) ? "bg-emerald-600 text-white" : "bg-current/10"}`}>
          {d.name}
          <b className="block text-sm">{d.number}</b>
        </a>
      ))}
    </nav>
  );
}
