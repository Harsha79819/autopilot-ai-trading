import { OptionTrade, ReflectTradeNote } from '../types';

interface PdfReportInput {
  accountEmail: string;
  cashBalance: number;
  realizedPnl: number;
  winRatePct: number;
  totalFees: number;
  trades: OptionTrade[];
  notesMap?: Record<string, ReflectTradeNote>;
}

/**
 * Generates a clean, formatted AutoPilot AI Trade & Audit Log Report and opens the browser Print-to-PDF dialog.
 */
export function exportTradeLogPdf({
  accountEmail,
  cashBalance,
  realizedPnl,
  winRatePct,
  totalFees,
  trades,
  notesMap,
}: PdfReportInput): void {
  const esc = (val: unknown) =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const rowsHtml =
    trades.length > 0
      ? trades
          .map((tr) => {
            const note = notesMap?.[`OPTIONS:${tr.id}`];
            const hasNote = Boolean(note && (note.note_text?.trim() || (note.tags && note.tags.length > 0)));
            const noteRow = hasNote
              ? `<tr class="note-row"><td colspan="7" style="background:#faf5ff;color:#3b0764;font-size:10.5px;padding:6px 10px;">
                  ${note?.note_text ? `<strong>Note:</strong> ${esc(note.note_text)}` : ''}
                  ${note?.tags && note.tags.length > 0 ? `${note?.note_text ? ' &nbsp;|&nbsp; ' : ''}<strong>Tags:</strong> ${esc(note.tags.join(' '))}` : ''}
                  ${note?.emotion_tag ? ` &nbsp;|&nbsp; <strong>Mood:</strong> ${esc(note.emotion_tag)}` : ''}
                </td></tr>`
              : '';
            return `
          <tr>
            <td>${esc(tr.symbol)}</td>
            <td>${esc(tr.quantity)}</td>
            <td>₹${Number(tr.entry_premium).toFixed(2)}</td>
            <td>₹${Number(tr.exit_premium).toFixed(2)}</td>
            <td style="color:${tr.realized_pnl >= 0 ? '#059669' : '#dc2626'};font-weight:700">
              ${tr.realized_pnl >= 0 ? '+' : ''}₹${Number(tr.realized_pnl).toFixed(2)} (${Number(tr.return_pct).toFixed(1)}%)
            </td>
            <td>${esc(tr.exit_reason)}</td>
            <td>${esc(tr.exit_time ? new Date(tr.exit_time).toLocaleString('en-IN') : '')}</td>
          </tr>${noteRow}`;
          })
          .join('')
      : `<tr><td colspan="7" style="text-align:center;color:#64748b;padding:18px;">No closed trades recorded yet.</td></tr>`;

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>AutoPilot AI - Trade Log Report</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 28px; }
    .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #7c3aed; padding-bottom: 12px; margin-bottom: 18px; }
    .brand { font-size: 20px; font-weight: 800; color: #4c1d95; }
    .meta { font-size: 11px; color: #475569; text-align: right; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; background: #f8fafc; }
    .kpi-label { font-size: 10px; text-transform: uppercase; color: #64748b; }
    .kpi-val { font-size: 16px; font-weight: 800; margin-top: 3px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #e2e8f0; padding: 7px 8px; text-align: left; }
    th { background: #ede9fe; color: #4c1d95; font-weight: 700; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">AutoPilot AI • Trading &amp; Audit Log</div>
      <div style="font-size:12px;color:#475569;">Account: ${esc(accountEmail)}</div>
    </div>
    <div class="meta">Generated: ${esc(new Date().toLocaleString('en-IN'))} IST</div>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Cash Balance</div><div class="kpi-val">₹${cashBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div></div>
    <div class="kpi"><div class="kpi-label">Realized P&amp;L</div><div class="kpi-val" style="color:${realizedPnl >= 0 ? '#059669' : '#dc2626'}">${realizedPnl >= 0 ? '+' : ''}₹${realizedPnl.toFixed(2)}</div></div>
    <div class="kpi"><div class="kpi-label">Win Rate</div><div class="kpi-val">${winRatePct}%</div></div>
    <div class="kpi"><div class="kpi-label">Total Charges</div><div class="kpi-val">₹${totalFees.toFixed(2)}</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Contract</th><th>Qty</th><th>Entry</th><th>Exit</th><th>Realized P&amp;L</th><th>Exit Reason</th><th>Exit Time</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
  }, 250);
}
