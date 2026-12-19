import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { useTheme } from './theme';

type Props = { chart: boolean; soft: string; onAccent: string };

export function OfflineIllustration({ chart, soft, onAccent }: Props) {
  const t = useTheme();
  const pen = t.dark ? '#91E6C1' : '#12694F';
  const line = t.dark ? '#34463E' : '#D9E4DD';
  const paper = t.dark ? '#1E2824' : '#FFFFFF';
  const mint = t.dark ? '#2F604F' : '#ABDCC7';
  const radius = chart ? 14 : 26;
  const badge = (
    <G transform={chart ? 'translate(75 42)' : 'translate(201 151)'}>
      <Circle r={radius + 3} fill={t.bg} />
      <Circle r={radius} fill={t.accent} />
      <Path
        transform={`scale(${radius / 23}) rotate(-36)`}
        d="M-4 -5H-9a5 5 0 0 0 0 10h5M-9 0h5M4 -5H9a5 5 0 0 1 0 10H4M9 0H4"
        fill="none"
        stroke={onAccent}
        strokeWidth={2.3}
        strokeLinecap="round"
      />
    </G>
  );
  if (chart)
    return (
      <Svg width={150} height={87} viewBox="0 0 150 87">
        <Rect
          x={28}
          y={7}
          width={94}
          height={68}
          rx={15}
          fill={soft}
          transform="rotate(-8 75 41)"
        />
        <Rect x={28} y={10} width={94} height={66} rx={14} stroke={line} fill={paper} />
        <Path d="M40 43H110M40 57H110M40 29H110" stroke={line} strokeDasharray="3 4" />
        <Path
          d="M39 52l9-10 7 4 9-18m21 22 7-11 7 4 10-14"
          fill="none"
          stroke={pen}
          strokeWidth={2.4}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {badge}
      </Svg>
    );
  return (
    <Svg width={256} height={196} viewBox="0 0 256 196">
      <Ellipse cx={128} cy={101} rx={118} ry={83} fill={soft} opacity={0.62} />
      <Circle cx={31} cy={124} r={3} fill={mint} />
      <Circle cx={215} cy={40} r={3.4} fill={mint} />
      <Path
        d="M21 63v10M16 68h10M235 99v10M230 104h10"
        stroke={pen}
        strokeWidth={1.7}
        strokeLinecap="round"
      />
      <Rect
        width={180}
        height={140}
        x={38}
        y={26}
        rx={22}
        fill={mint}
        opacity={0.64}
        transform="rotate(-10 128 98)"
      />
      <G transform="rotate(2 128 98)">
        <Rect
          width={180}
          height={140}
          x={38}
          y={28}
          rx={22}
          fill={paper}
          stroke={line}
          strokeWidth={1.3}
        />
        {[38, 47, 30].map((width, i) => (
          <G key={width} transform={`translate(55 ${55 + i * 43})`}>
            <Circle cx={10} r={12} fill={soft} />
            <G fill={pen} opacity={0.86}>
              {i === 0 ? (
                <Path d="M4 4L10 -6 16 4Z" />
              ) : i === 1 ? (
                <Rect x={5} y={-5} width={10} height={10} rx={3} />
              ) : (
                <Circle cx={10} r={5} />
              )}
            </G>
            <Rect x={32} y={-7} width={width} height={6} rx={3} fill={pen} opacity={0.75} />
            <Rect
              x={32}
              y={4}
              width={[53, 37, 47][i]}
              height={5}
              rx={2.5}
              fill={t.dark ? '#304039' : '#EBF2ED'}
            />
            <Path d="M108 0h11m7 0h11" stroke={mint} strokeWidth={4} strokeLinecap="round" />
            {i < 2 && <Path d="M32 21H146" stroke={line} />}
          </G>
        ))}
      </G>
      {badge}
    </Svg>
  );
}
