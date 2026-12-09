interface SegmentedStripProps {
  usableHours: boolean[];
}

export function SegmentedStrip({ usableHours }: SegmentedStripProps) {
  return (
    <div className="strip strip--bolt">
      {usableHours.slice(0, 24).map((ok, h) => (
        <i
          key={h}
          style={{ background: ok ? '#378B75' : '#EFC4A8' }}
          title={`${String(h).padStart(2, '0')}:00 — ${ok ? 'usable' : 'above threshold'}`}
        />
      ))}
    </div>
  );
}
