import { useState } from 'react';
import { supabase, run, friendlyError } from '../lib/supabase.js';
import { useToast } from '../contexts.js';
import { Sheet, SheetHead } from '../ui.jsx';

const REVIEW_REASONS = ['Offensive or abusive', 'Spam or advertising', 'Not about this product', 'Shares personal details'];
const PRODUCT_REASONS = ['Wrong name or brand', 'Wrong photo', 'Wrong aisle', 'Not sold in the UK', 'It’s a duplicate', 'Not food or drink'];

export default function ReportSheet({ review, product, onClose, z }) {
  const showToast = useToast();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await run(supabase.from('reports').insert({ review_id: review?.id, product_id: product?.id, reason, note: note.trim() || null }));
    } catch (err) {
      if (err?.code !== '23505') { setError(friendlyError(err)); setBusy(false); return; }   // 23505: already reported
    }
    showToast('Thanks, we’ll take a look');
    onClose();
  }
  const title = review ? 'Report this review' : 'What’s wrong?';
  return (
    <Sheet label={title} onClose={onClose} z={z}>
      <SheetHead title={title} onClose={onClose}/>
      <form onSubmit={send}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {(review ? REVIEW_REASONS : PRODUCT_REASONS).map(r => (
            <button type="button" key={r} aria-pressed={reason === r} className={`chip${reason === r ? ' active' : ''}`} onClick={() => setReason(r)}>{r}</button>
          ))}
        </div>
        <textarea rows={3} maxLength={500} aria-label="More details" placeholder="Anything else that helps (optional)" value={note} onChange={e => setNote(e.target.value)}/>
        {error && <p className="error-note" role="alert" style={{ marginTop: 12 }}>{error}</p>}
        <button className="btn btn-primary btn-full" style={{ height: 48, marginTop: 16 }} disabled={!reason || busy}>{busy ? 'Sending…' : 'Send'}</button>
      </form>
    </Sheet>
  );
}
