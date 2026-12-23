import React from 'react';
import { AlertTriangle, CheckCheck, EyeOff } from 'lucide-react';
import { Card } from './ui/Card';
import { Badge } from './ui/Page';
import { HIDDEN, TOPICS, URGENT, entryTime, trailOf } from '../utils/messaging';
import { formatDate } from '../utils/dateHelpers';

const ACTIONS = { write: 'yazdı', forward: 'onayladı ve gönderdi', deliver: 'ilgilisine gönderdi', return: 'geri gönderdi', seen: 'gördü' };

const targetText = (m) => ({
  staff: m.targetName, guardian: `${m.targetName} (${m.studentName} velisi)`, student: `${m.studentName} velileri`,
  office: m.copyId ? `${m.targetName} (isim gizlenerek)` : 'Okul yönetimi'
})[m.target];

const status = (m, members) => {
  if (m.urgent) {
    const seen = trailOf(m).filter((t) => t.action === 'seen');
    return seen.length ? [`Okul gördü: ${seen.map((t) => t.name).join(', ')}`, 'green'] : ['Okula iletildi, henüz görülmedi', 'orange'];
  }
  if (m.status === 'pending') return [members ? `${members[m.holder]?.name || 'Kurucu'} onayında` : 'Onay bekliyor', 'yellow'];
  if (m.status === 'returned') return ['Geri gönderildi', 'red'];
  return ['İletildi', 'green'];
};

/** members yalnızca personel ekranında verilir; veli onay adımlarını görmez. */
export const MessageCard = ({ message: m, members, children }) => {
  const trail = trailOf(m);
  const [text, tone] = status(m, members);
  const returned = trail.find((t) => t.action === 'return');
  const topic = m.urgent ? URGENT[m.type]?.label : TOPICS[m.type];
  return (
    <Card className={`!p-4 space-y-3 ${m.urgent ? 'border-l-4 border-orange-500' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        {m.type === HIDDEN && <Badge tone="gray">İsmi gizli bildirim</Badge>}
        {topic && <Badge tone={m.urgent ? 'orange' : m.type === 'complaint' ? 'red' : 'purple'}>{topic}{m.forDay && ` • ${formatDate(m.forDay)}`}</Badge>}
        <Badge tone={tone}>{text}</Badge>
        {m.confidential && <span className="flex items-center gap-1 text-xs font-medium text-gray-600"><EyeOff size={14} /> İsminin gizlenmesini istedi</span>}
      </div>
      <div className="text-sm text-gray-600">
        <p><strong className="text-gray-800">{m.type === HIDDEN ? `İsmi gizli (ileten: ${m.fromName})` : m.fromName}</strong>
          {m.type !== HIDDEN && m.fromLabel && ` • ${m.fromLabel}`}{m.side === 'parent' && ` • ${m.studentName} (${m.className})`}</p>
        <p>Kime: {targetText(m)} • {formatDate(m.createdAt || new Date(), 'datetime')}</p>
      </div>
      {m.quote && <p className="pl-3 border-l-2 border-gray-300 text-sm text-gray-500 break-words">{m.quote}</p>}
      <p className="text-gray-800 whitespace-pre-line break-words">{m.body}</p>
      {returned && <p className="p-3 bg-red-50 text-red-800 rounded-lg text-sm">Geri gönderilme nedeni: {returned.note}</p>}
      {members && m.urgent && URGENT[m.type]?.caution && <p className="flex gap-2 p-3 bg-orange-50 text-orange-900 rounded-lg text-sm"><AlertTriangle size={18} className="shrink-0" /> {URGENT[m.type].caution}</p>}
      {members && trail.length > 1 && (
        <details className="text-sm text-gray-600">
          <summary className="cursor-pointer font-medium">Mesajın geçmişi</summary>
          <ul className="mt-2 space-y-1">
            {trail.map((t, i) => <li key={i} className="flex gap-2"><CheckCheck size={16} className="shrink-0 mt-0.5 text-primary-600" /> {t.name} {ACTIONS[t.action]} • {formatDate(entryTime(t) || new Date(), 'datetime')}</li>)}
          </ul>
        </details>
      )}
      {children && <div className="flex flex-wrap gap-2 pt-3 border-t border-gray-100">{children}</div>}
    </Card>
  );
};
