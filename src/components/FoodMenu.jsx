import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, AlertTriangle, Plus, Edit2, MessageSquare } from 'lucide-react';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Input, TextArea } from './ui/Input';
import { FormModal } from './ui/FormModal';
import { Badge, CheckboxGroup, DataState, IconButton, PageHeader } from './ui/Page';
import { useAuth } from '../contexts/AuthContext';
import { useFirestore } from '../hooks/useFirestore';
import { useForm } from '../hooks/useForm';
import { addDays, formatDate, formatDateInput, getWeekStart } from '../utils/dateHelpers';
import { byName, openWhatsApp, today, toOptions } from '../utils/helpers';

const MEALS = { breakfast: '☕ Kahvaltı', lunch: '🍽️ Öğle', snack: '🍎 Ara Öğün' };
const ALLERGENS = toOptions(['Süt', 'Yumurta', 'Balık', 'Sert kabuklu yemiş', 'Gluten', 'Soya', 'Yer fıstığı']);
const DIETS = toOptions(['Vejetaryen', 'Vegan', 'Glutensiz', 'Laktozsuz', 'Helal']);
const EMPTY = { items: '', calories: '', allergens: [], dietaryOptions: [] };

const FoodMenu = () => {
  const { currentInstitution, canEdit, canView } = useAuth();
  const editable = canEdit('foodMenus');
  const [weekOffset, setWeekOffset] = useState(0);
  const monday = addDays(getWeekStart(), weekOffset * 7);
  const days = [0, 1, 2, 3, 4].map((i) => formatDateInput(addDays(monday, i)));
  const { data: menus, loading, error, set } = useFirestore('foodMenus', { where: [['date', '>=', days[0]], ['date', '<=', days[4]]] });
  const { data: students } = useFirestore('students');
  const { data: careNotes } = useFirestore('careNotes'); // öğrenci kartını göremeyen mutfak için
  const { form, field, toggle, reset } = useForm(EMPTY);
  const [editing, setEditing] = useState(null); // { date, meal }

  const mealOf = (date, meal) => menus.find((m) => m.date === date)?.[meal];
  const weekMeals = menus.flatMap((m) => Object.keys(MEALS).map((k) => m[k]).filter(Boolean));
  const weekAllergens = [...new Set(weekMeals.flatMap((m) => m.allergens))];
  const allergic = (canView('students') ? students.filter((s) => s.status === 'active' && s.allergies) : [...careNotes]).sort(byName);
  const weekLabel = `${formatDate(days[0], 'medium')} – ${formatDate(days[4], 'medium')}`;
  const dayName = (date) => new Date(date).toLocaleDateString('tr-TR', { weekday: 'long' });

  const open = (date, meal) => {
    const current = mealOf(date, meal);
    reset(current ? { ...current, items: current.items.join(', ') } : EMPTY);
    setEditing({ date, meal });
  };

  const save = () => {
    const items = form.items.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    // Yiyecek listesi boşaltılırsa öğün kaldırılır.
    const value = items.length ? { ...form, items, calories: Number(form.calories) || 0 } : null;
    return set(editing.date, { date: editing.date, [editing.meal]: value });
  };

  const share = () => {
    const body = days.map((d) => {
      const lines = Object.entries(MEALS).map(([key, label]) => [label, mealOf(d, key)]).filter(([, m]) => m).map(([label, m]) => `${label}: ${m.items.join(', ')}`);
      return lines.length ? `*${dayName(d)}*\n${lines.join('\n')}` : null;
    }).filter(Boolean).join('\n\n');
    openWhatsApp('', `*Yemek Menüsü (${weekLabel})*\n\n${body}\n\n${currentInstitution.name}`);
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <PageHeader title="Yemek Menüsü" description="Haftalık menü ve alerjenler">
        <Button variant="outline" icon={MessageSquare} onClick={share} disabled={!weekMeals.length}>WhatsApp ile Paylaş</Button>
      </PageHeader>

      <Card className="!p-4">
        <div className="flex items-center justify-between">
          <IconButton icon={ChevronLeft} label="Önceki hafta" onClick={() => setWeekOffset(weekOffset - 1)} />
          <div className="text-center">
            <h3 className="font-bold text-gray-800">{weekLabel}</h3>
            {weekOffset === 0 ? <p className="text-sm text-gray-500">Bu hafta</p> : <button onClick={() => setWeekOffset(0)} className="text-sm text-primary-600">Bu haftaya dön</button>}
          </div>
          <IconButton icon={ChevronRight} label="Sonraki hafta" onClick={() => setWeekOffset(weekOffset + 1)} />
        </div>
      </Card>

      <DataState loading={loading} error={error}>
        <Card className="!p-0 overflow-x-auto">
          <table className="w-full min-w-[640px] table-fixed">
            <thead>
              <tr className="border-b-2 border-gray-200 text-left text-gray-700">
                <th className="p-3 w-28">Gün</th>
                {Object.values(MEALS).map((label) => <th key={label} className="p-3">{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d} className={`border-b border-gray-100 align-top ${d === today() ? 'bg-primary-50' : ''}`}>
                  <td className="p-3">
                    <p className="font-semibold text-gray-800">{dayName(d)}</p>
                    <p className="text-sm text-gray-500">{formatDate(d)}</p>
                  </td>
                  {Object.entries(MEALS).map(([key, label]) => {
                    const meal = mealOf(d, key);
                    return (
                      <td key={key} className="p-2">
                        <button type="button" disabled={!editable} onClick={() => open(d, key)} aria-label={`${dayName(d)} ${label} ${meal ? 'düzenle' : 'ekle'}`} className="group w-full text-left p-2 rounded-lg enabled:hover:bg-gray-100">
                          {meal ? (
                            <span className="space-y-2 block">
                              <span className="block text-sm text-gray-700">{meal.items.join(', ')} {editable && <Edit2 size={12} className="inline text-gray-400" />}</span>
                              <span className="flex flex-wrap gap-1">
                                {meal.calories > 0 && <Badge tone="orange">{meal.calories} kcal</Badge>}
                                {meal.allergens.map((a) => <Badge key={a} tone="red">{a}</Badge>)}
                                {meal.dietaryOptions.map((o) => <Badge key={o} tone="green">{o}</Badge>)}
                              </span>
                            </span>
                          ) : <span className="flex items-center gap-1 text-sm text-gray-400">{editable ? <><Plus size={14} /> Ekle</> : '-'}</span>}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </DataState>

      {allergic.length > 0 && (
        <Card className="bg-yellow-50">
          <h3 className="flex items-center gap-2 font-semibold text-gray-800 mb-1"><AlertTriangle className="text-yellow-600" /> Alerji / özel durum notu olan öğrenciler</h3>
          <p className="text-sm text-gray-700 mb-3">
            {weekAllergens.length ? `Bu haftaki menüde işaretli alerjenler: ${weekAllergens.join(', ')}.` : 'Bu haftaki menüde işaretli alerjen yok.'} Notları menüyle karşılaştırmanız gerekir; otomatik eşleştirme yapılmaz.
          </p>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
            {allergic.map((s) => <li key={s.id}><strong>{s.name}</strong> ({s.className}): {s.allergies}</li>)}
          </ul>
        </Card>
      )}

      <FormModal isOpen={!!editing} onClose={() => setEditing(null)} onSubmit={save} size="md" title={editing ? `${dayName(editing.date)} – ${MEALS[editing.meal]}` : ''}>
        <TextArea label="Yiyecekler (virgülle ayırın)" rows={3} placeholder="Mercimek çorbası, Pilav, Ayran" {...field('items')} />
        <Input label="Tahmini kalori" type="number" min="0" {...field('calories')} />
        <CheckboxGroup label="Alerjenler" options={ALLERGENS} selected={form.allergens} onToggle={(a) => toggle('allergens', a)} />
        <CheckboxGroup label="Diyet uygunluğu" options={DIETS} selected={form.dietaryOptions} onToggle={(o) => toggle('dietaryOptions', o)} />
        <p className="text-sm text-gray-500">Öğünü kaldırmak için yiyecek listesini boşaltıp kaydedin.</p>
      </FormModal>
    </div>
  );
};

export default FoodMenu;
