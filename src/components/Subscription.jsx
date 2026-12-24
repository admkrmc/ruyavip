import React, { useState } from 'react';
import { CalendarDays, CheckCircle, GraduationCap, Users } from 'lucide-react';
import { Card } from './ui/Card';
import { Input } from './ui/Input';
import { PageHeader, StatTiles } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { formatDate } from '../utils/dateHelpers';
import { money } from '../utils/helpers';
import { extraSeatPrice, GRACE_DAYS, MIN_SEATS, PACK_SIZE, packedSeats, purchaseTotal, YEARLY_PRICE } from '../utils/billing';

const Subscription = () => {
  const { billing } = useAuth();
  const [seats, setSeats] = useState(String(Math.max(MIN_SEATS, billing.used)));

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Aboneliğim" description={billing.trial ? 'Ücretsiz deneme' : 'Yıllık paket'} />

      <StatTiles items={[
        { label: 'Aktif Öğrenci', value: billing.used, tone: 'blue', icon: GraduationCap },
        { label: 'Öğrenci Hakkı', value: billing.seats, tone: 'purple', icon: Users },
        { label: 'Boş Yer', value: billing.left, tone: 'green', icon: CheckCircle },
        { label: billing.closed || billing.inGrace ? 'Bitti' : 'Bitiş', value: formatDate(billing.validUntil), tone: 'orange', icon: CalendarDays }
      ]} />

      <Card className="space-y-4">
        <h3 className="text-lg font-semibold text-gray-800">Yıllık ücreti hesaplayın</h3>
        <div className="max-w-xs">
          <Input label="Öğrenci sayısı" type="number" min={MIN_SEATS} value={seats} onChange={(e) => setSeats(e.target.value)} />
        </div>
        <p className="text-3xl font-bold text-primary-700">{money(purchaseTotal(Number(seats)))} <span className="text-base font-medium text-gray-600">/ 12 ay, {packedSeats(Number(seats))} öğrenci hakkı, KDV dahil</span></p>
        <ul className="list-disc pl-5 text-sm text-gray-600 space-y-1">
          <li>Öğrenci başı yıllık {money(YEARLY_PRICE)}. {PACK_SIZE}’arlı paketlerle satılır, en az {MIN_SEATS} öğrenci.</li>
          <li>Yıl içinde eklenen öğrenci için yalnızca kalan ayların ücreti ödenir.{!billing.trial && !billing.closed && ` Bugün eklerseniz ${money(extraSeatPrice(billing.validUntil))}.`}</li>
          <li>Ayrılan öğrenciyi pasif yaparsanız yerine yenisini ücretsiz eklersiniz.</li>
          <li>Müdür, çalışan ve veli hesapları için ücret alınmaz.</li>
          <li>Paket bitince {GRACE_DAYS} gün ek süreniz olur. Kayıtlarınız silinmez.</li>
        </ul>
        <p className="p-3 bg-yellow-50 text-yellow-800 rounded-lg text-sm">Kartla ödeme henüz açılmadı. Paket almak veya artırmak için bizimle iletişime geçin.</p>
      </Card>
    </div>
  );
};

export default Subscription;
