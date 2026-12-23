import React from 'react';
import { Loader2 } from 'lucide-react';
import { Card } from './Card';

export const PageHeader = ({ title, description, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-4">
    <div>
      <h2 className="text-2xl md:text-3xl font-bold text-gray-800 mb-1">{title}</h2>
      <p className="text-gray-600">{description}</p>
    </div>
    <div className="flex flex-wrap gap-3">{children}</div>
  </div>
);

const tones = {
  purple: ['from-primary-50 to-primary-100', 'text-primary-600', 'text-primary-700', 'bg-primary-200'],
  blue: ['from-blue-50 to-blue-100', 'text-blue-600', 'text-blue-700', 'bg-blue-200'],
  green: ['from-green-50 to-green-100', 'text-green-600', 'text-green-700', 'bg-green-200'],
  yellow: ['from-yellow-50 to-yellow-100', 'text-yellow-600', 'text-yellow-700', 'bg-yellow-200'],
  orange: ['from-orange-50 to-orange-100', 'text-orange-600', 'text-orange-700', 'bg-orange-200'],
  red: ['from-red-50 to-red-100', 'text-red-600', 'text-red-700', 'bg-red-200']
};

/** items: [{ label, value, tone, icon }] */
export const StatTiles = ({ items }) => (
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
    {items.map(({ label, value, tone, icon: Icon }) => {
      const [bg, labelColor, valueColor, iconBg] = tones[tone];
      return (
        <div key={label} className={`bg-gradient-to-br ${bg} rounded-xl shadow-md p-4 md:p-6 flex items-center justify-between gap-2`}>
          <div className="min-w-0">
            <p className={`text-sm font-medium ${labelColor}`}>{label}</p>
            <p className={`text-xl md:text-3xl font-bold ${valueColor}`}>{value}</p>
          </div>
          {Icon && <div className={`hidden md:block p-3 rounded-lg ${iconBg}`}><Icon size={24} className={valueColor} /></div>}
        </div>
      );
    })}
  </div>
);

const badgeTones = {
  green: 'bg-green-100 text-green-700',
  red: 'bg-red-100 text-red-700',
  yellow: 'bg-yellow-100 text-yellow-700',
  blue: 'bg-blue-100 text-blue-700',
  purple: 'bg-primary-100 text-primary-700',
  orange: 'bg-orange-100 text-orange-700',
  gray: 'bg-gray-100 text-gray-700'
};

export const Badge = ({ tone = 'gray', children }) => (
  <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${badgeTones[tone]}`}>{children}</span>
);

export const Avatar = ({ name }) => (
  <div className="w-10 h-10 shrink-0 rounded-full bg-gradient-to-r from-primary-500 to-primary-700 flex items-center justify-center text-white font-semibold">
    {name?.charAt(0).toLocaleUpperCase('tr') || '?'}
  </div>
);

export const IconButton = ({ icon: Icon, label, onClick, className = 'text-gray-600 hover:bg-gray-100' }) => (
  <button type="button" title={label} aria-label={label} onClick={onClick} className={`p-2 rounded-lg transition-colors ${className}`}>
    <Icon size={18} />
  </button>
);

/** Yükleniyor / hata / boş durumlarını gösterir, veri varsa children. */
export const DataState = ({ loading, error, empty, emptyText, children }) => {
  if (error) return <Card className="bg-red-50"><p role="alert" className="text-red-700">{error}</p></Card>;
  if (loading) {
    return (
      <Card>
        <div className="flex items-center justify-center py-10 text-gray-600">
          <Loader2 className="w-8 h-8 mr-3 animate-spin text-primary-600" /> Yükleniyor...
        </div>
      </Card>
    );
  }
  if (empty) return <Card><p className="text-center py-10 text-gray-500">{emptyText}</p></Card>;
  return children;
};

/** columns: ['Ad', ...]; son sütun sağa yaslanır */
export const Table = ({ columns, children }) => (
  <Card className="!p-0 md:!p-4">
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-gray-200">
            {columns.map((c, i) => (
              <th key={c} className={`py-3 px-4 font-semibold text-gray-700 whitespace-nowrap ${i === columns.length - 1 ? 'text-right' : 'text-left'}`}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  </Card>
);

/** options: [{ value, label }] */
export const CheckboxGroup = ({ label, options, selected, onToggle, error, emptyText }) => (
  <fieldset>
    <legend className="block text-sm font-medium text-gray-700 mb-2">{label}</legend>
    {options.length === 0 && <p className="text-sm text-gray-500">{emptyText}</p>}
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto">
      {options.map((o) => (
        <label key={o.value} className="flex items-center gap-2 p-2 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer text-sm">
          <input type="checkbox" checked={selected.includes(o.value)} onChange={() => onToggle(o.value)} className="w-4 h-4 accent-primary-600" />
          {o.label}
        </label>
      ))}
    </div>
    {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
  </fieldset>
);
