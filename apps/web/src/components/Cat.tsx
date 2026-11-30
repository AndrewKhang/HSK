// Bé mèo cam Meow — SVG giữ nguyên từ bản gốc, chuyển thành component.

export type Mood = 'happy' | 'wink' | 'sad';

const BROWN = '#4a2a05';

function Eyes({ mood }: { mood: Mood }) {
  if (mood === 'sad')
    return <path d="M34 50q5-4 10 0M60 50q5-4 10 0" stroke={BROWN} strokeWidth={3} fill="none" strokeLinecap="round" />;
  if (mood === 'wink')
    return (<>
      <circle cx={39} cy={50} r={5} fill={BROWN} />
      <path d="M60 50q5-5 10 0" stroke={BROWN} strokeWidth={3} fill="none" strokeLinecap="round" />
    </>);
  return (<>
    <circle cx={39} cy={50} r={5.5} fill={BROWN} /><circle cx={65} cy={50} r={5.5} fill={BROWN} />
    <circle cx={40.8} cy={48} r={1.8} fill="#fff" /><circle cx={66.8} cy={48} r={1.8} fill="#fff" />
  </>);
}

export function Cat({ mood = 'happy', className }: { mood?: Mood; className?: string }) {
  return (
    <svg viewBox="0 0 104 100" role="img" aria-label="Bé mèo cam Meow" className={className}>
      <path d="M14 40L18 8l26 18z" fill="#ffa94d" /><path d="M90 40L86 8 60 26z" fill="#ffa94d" />
      <path d="M21 31l1-12 11 8z" fill="#ffc9d6" /><path d="M83 31l-1-12-11 8z" fill="#ffc9d6" />
      <ellipse cx={52} cy={56} rx={42} ry={38} fill="#ffa94d" />
      <path d="M52 18v13M42 20l3 11M62 20l-3 11" stroke="#e8842a" strokeWidth={4} strokeLinecap="round" />
      <path d="M12 52h10M13 62l9-2M92 52H82M91 62l-9-2" stroke="#e8842a" strokeWidth={4} strokeLinecap="round" />
      <ellipse cx={52} cy={66} rx={20} ry={15} fill="#fff3e3" />
      <Eyes mood={mood} />
      <ellipse cx={30} cy={62} rx={6} ry={4} fill="#ff9db8" opacity={0.7} />
      <ellipse cx={74} cy={62} rx={6} ry={4} fill="#ff9db8" opacity={0.7} />
      <path d="M48 58h8l-4 5z" fill="#ff7a9a" />
      {mood === 'sad'
        ? <path d="M45 70q7-5 14 0" stroke={BROWN} strokeWidth={2.5} fill="none" strokeLinecap="round" />
        : <path d="M44 66q4 6 8 0q4 6 8 0" stroke={BROWN} strokeWidth={2.5} fill="none" strokeLinecap="round" />}
      <path d="M32 66l-16 2M32 70l-15 6M72 66l16 2M72 70l15 6" stroke="#8a6a50" strokeWidth={1.6} strokeLinecap="round" />
    </svg>
  );
}
