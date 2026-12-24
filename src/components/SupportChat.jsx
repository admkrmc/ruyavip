import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, MessageCircle, Minus, Send } from 'lucide-react';
import { useLive } from '../hooks/useLive';
import { create } from '../services/firestore';
import { formatDate } from '../utils/dateHelpers';
import { errorMessage } from '../utils/errors';

const WIDTH = 340;
const HEIGHT = 420;
const MARGIN = 8;
const LIMIT = 1000;
const clamp = (value, max) => Math.min(Math.max(MARGIN, value), Math.max(MARGIN, max));
const fit = ({ x, y }) => ({ x: clamp(x, window.innerWidth - WIDTH - MARGIN), y: clamp(y, window.innerHeight - HEIGHT - MARGIN) });

/**
 * Destek izni açıkken firma ile kurucu arasındaki yazışma. Başlığından tutulup taşınır, küçültülebilir.
 * side: 'firm' | 'school'. Destek görünümü yazmayı kapatır; tek istisna bu yazışmadır.
 */
const SupportChat = ({ institutionId, side, uid, name, title }) => {
  const path = `supportAccess/${institutionId}/chat`;
  const { data, error } = useLive(path, { orderBy: ['createdAt', 'desc'], limit: 100 });
  const [position, setPosition] = useState(() => fit({ x: window.innerWidth, y: window.innerHeight - HEIGHT - 60 }));
  const [open, setOpen] = useState(true);
  const [seen, setSeen] = useState(0);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const drag = useRef(null);
  const end = useRef(null);

  const messages = [...data].reverse();
  const incoming = data.filter((m) => m.from !== side).length;
  const unread = open ? 0 : Math.max(0, incoming - seen);

  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [data, open]);
  useEffect(() => {
    const refit = () => setPosition((p) => fit(p));
    window.addEventListener('resize', refit);
    return () => window.removeEventListener('resize', refit);
  }, []);

  const start = (e) => {
    if (e.target.closest('button')) return;
    drag.current = { x: e.clientX - position.x, y: e.clientY - position.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => { if (drag.current) setPosition(fit({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y })); };
  const stop = () => { drag.current = null; };

  const send = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText('');
    setProblem('');
    try {
      await create(path, { from: side, uid, name, body }, { inViewOnly: true });
    } catch (err) {
      setText(body);
      setProblem(errorMessage(err));
    }
  };

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} aria-label={unread ? `Destek yazışması, ${unread} yeni` : 'Destek yazışmasını aç'}
        className="fixed right-4 bottom-14 z-[60] flex items-center gap-2 px-4 py-3 rounded-full bg-primary-700 text-white font-medium shadow-2xl hover:bg-primary-800">
        <MessageCircle size={20} /> Destek
        {unread > 0 && <span className="min-w-5 h-5 px-1 rounded-full bg-red-600 text-xs font-bold flex items-center justify-center">{unread}</span>}
      </button>
    );
  }
  return (
    <section aria-label="Destek yazışması" style={{ left: position.x, top: position.y, width: WIDTH, height: HEIGHT, maxWidth: `calc(100vw - ${2 * MARGIN}px)` }}
      className="fixed z-[60] flex flex-col bg-white rounded-xl shadow-2xl border border-gray-300 overflow-hidden">
      <header onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}
        className="flex items-center gap-2 px-3 py-2 bg-primary-700 text-white cursor-move select-none touch-none">
        <GripHorizontal size={18} className="shrink-0 opacity-70" />
        <h2 className="flex-1 truncate text-sm font-semibold">{title}</h2>
        <button aria-label="Yazışmayı küçült" onClick={() => { setSeen(incoming); setOpen(false); }} className="p-1 rounded hover:bg-white/20"><Minus size={18} /></button>
      </header>
      <div role="log" className="flex-1 overflow-y-auto p-3 space-y-2 bg-gray-50">
        {!messages.length && !error && <p className="py-8 text-center text-sm text-gray-500">{side === 'firm' ? 'Kurucuya yazın, ekranında anında görünür.' : 'Sorununuzu buraya yazın, destek ekibi buradan yanıtlar.'}</p>}
        {messages.map((m) => (
          <div key={m.id} className={`max-w-[85%] w-fit px-3 py-2 rounded-lg text-sm ${m.from === side ? 'ml-auto bg-primary-100 text-gray-900' : 'bg-white border border-gray-200 text-gray-800'}`}>
            <p className="whitespace-pre-line break-words">{m.body}</p>
            <p className="mt-1 text-xs text-gray-500">{m.name} • {formatDate(m.createdAt || new Date(), 'time')}</p>
          </div>
        ))}
        <div ref={end} />
      </div>
      {(problem || error) && <p role="alert" className="px-3 py-2 bg-red-50 text-red-700 text-xs">{problem || error}</p>}
      <form onSubmit={send} className="flex gap-2 p-2 border-t border-gray-200">
        <input aria-label="Destek mesajı" value={text} maxLength={LIMIT} onChange={(e) => setText(e.target.value)} placeholder="Yazın..." autoComplete="off"
          className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-gray-300 outline-none focus:border-primary-500" />
        <button type="submit" aria-label="Destek mesajını gönder" disabled={!text.trim()} className="p-2 rounded-lg bg-primary-700 text-white disabled:opacity-40"><Send size={18} /></button>
      </form>
    </section>
  );
};

export default SupportChat;
