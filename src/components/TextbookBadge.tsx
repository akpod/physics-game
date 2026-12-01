import { getLevel } from '../levels/levelData';
import { useT } from '../useT';

export default function TextbookBadge({ level, compact = false }: { level: number; compact?: boolean }) {
  const t = useT();
  const info = getLevel(level);
  if (!info) return null;
  return (
    <div className={compact ? 'textbook-badge compact' : 'textbook-badge'}>
      📘 {t('gradeWord')} {info.grade} · {t('unitWord')} {info.unit}{compact ? '' : `: ${t(info.unitTitle)}`}
    </div>
  );
}
