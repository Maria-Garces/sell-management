(() => {
  const KEY = 'galletas_bcv_v1', PRICE = 2.5;
  const $ = (id) => document.getElementById(id);
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  let state = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } })() || { rate: 0, rateUpdatedAt: null, boxes: [], sales: [] };
  const save = () => localStorage.setItem(KEY, JSON.stringify(state));
  const fUsd = (n) => '$' + Number(n || 0).toFixed(2);
  const fBs = (n) => 'Bs. ' + Number(n || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fBsR = (n) => 'Bs. ' + Math.round(Number(n || 0)).toLocaleString('es-VE');
  const fDate = (i) => new Date(i).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: '2-digit' });
  const esc = (s) => String(s || '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));

  async function fetchBcv() {
    $('rateStatus').textContent = 'Consultando BCV...';
    const c = new AbortController(), t = setTimeout(() => c.abort(), 7000);
    try {
      const r = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', { signal: c.signal });
      clearTimeout(t);
      const d = await r.json();
      if (d && Number(d.promedio) > 0) {
        state.rate = Number(d.promedio);
        state.rateUpdatedAt = d.fechaActualizacion || new Date().toISOString();
        save();
        $('rateInput').value = state.rate.toFixed(2);
        $('rateStatus').textContent = `En línea · BCV (${new Date(state.rateUpdatedAt).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })})`;
        return render();
      }
      throw 0;
    } catch {
      clearTimeout(t);
      $('rateStatus').textContent = state.rate > 0 ? `Sin conexión · Tasa guardada (${state.rate.toFixed(2)})` : 'Sin conexión · Ingresa tasa manual';
    }
  }

  $('rateInput').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    if (!isNaN(v) && v >= 0) { state.rate = v; save(); $('rateStatus').textContent = 'Tasa manual'; render(); }
  });
  $('btnFetchRate').addEventListener('click', fetchBcv);

  document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn,.section').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    $('tab-' + b.dataset.tab).classList.add('active');
  }));

  function updatePreview() {
    const q = Math.max(1, parseInt($('saleQty').value || 1, 10)), type = $('saleType').value;
    const usd = q * PRICE, bs = usd * (state.rate || 0), wrap = $('saleCustomBsWrap'), inp = $('saleCustomBs');
    wrap.style.display = type === 'bs' ? 'flex' : 'none';
    if (type === 'bs' && !inp.dataset.touched) inp.value = bs.toFixed(2);
    if (type !== 'bs') inp.dataset.touched = '';
    $('salePreview').innerHTML = `Total: <strong>${fUsd(usd)}</strong> · Hoy: <strong>${fBs(bs)}</strong> (Redond: <strong>${fBsR(bs)}</strong>)`;
  }
  $('saleQty').addEventListener('input', () => { $('saleCustomBs').dataset.touched = ''; updatePreview(); });
  $('saleType').addEventListener('change', updatePreview);
  $('saleCustomBs').addEventListener('input', (e) => e.target.dataset.touched = '1');

  $('saleForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const client = $('saleClient').value.trim(), qty = Math.max(1, parseInt($('saleQty').value, 10)), type = $('saleType').value;
    const totalUsd = qty * PRICE, now = new Date().toISOString();
    let status = 'pending', paidUsd = 0, payments = [];
    if (type === 'bs') {
      if (!state.rate || state.rate <= 0) return alert('Ingresa la tasa BCV primero.');
      const bsVal = parseFloat($('saleCustomBs').value) || (totalUsd * state.rate);
      status = 'paid'; paidUsd = totalUsd;
      payments.push({ id: uid(), date: now, method: 'bs', amountUsd: totalUsd, amountBs: bsVal, rateUsed: state.rate });
    } else if (type === 'usd') {
      status = 'paid'; paidUsd = totalUsd;
      payments.push({ id: uid(), date: now, method: 'usd', amountUsd: totalUsd, amountBs: 0, rateUsed: null });
    }
    state.sales.unshift({ id: uid(), date: now, client, qty, unitPriceUsd: PRICE, totalUsd, paidUsd, status, payments });
    save(); e.target.reset(); $('saleQty').value = 1; $('saleCustomBs').dataset.touched = ''; updatePreview(); render();
  });

  const defBoxCost = () => $('boxCostUsd').value = (Math.max(1, parseInt($('boxQty').value || 1, 10)) * ($('boxPayMethod').value === 'usd' ? 40 : 60)).toFixed(2);
  $('boxQty').addEventListener('input', defBoxCost);
  $('boxPayMethod').addEventListener('change', defBoxCost);

  $('boxForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = Math.max(1, parseInt($('boxQty').value, 10)), per = Math.max(1, parseInt($('boxPacketsPer').value, 10));
    const payMethod = $('boxPayMethod').value, costUsd = parseFloat($('boxCostUsd').value) || 0;
    state.boxes.unshift({ id: uid(), date: new Date().toISOString(), qtyBoxes: q, qtyPackets: q * per, payMethod, costUsd });
    save(); e.target.reset(); $('boxQty').value = 1; $('boxPacketsPer').value = 40; defBoxCost(); render();
  });

  window.openPayModal = (id) => {
    const s = state.sales.find(x => x.id === id); if (!s) return;
    const dUsd = Math.max(0, s.totalUsd - s.paidUsd), dBs = dUsd * (state.rate || 0);
    $('paySaleId').value = s.id;
    $('payModalInfo').innerHTML = `<strong>${esc(s.client)}</strong> · ${s.qty} paq.<br/>Debe: <strong>${fUsd(dUsd)}</strong><br/>Hoy BCV: <strong>${fBs(dBs)}</strong> (Redond: <strong>${fBsR(dBs)}</strong>)`;
    $('payMethod').value = 'bs'; $('payAmountBs').value = dBs.toFixed(2); $('payAmountUsd').value = dUsd.toFixed(2);
    $('payFullSettle').checked = true; togglePay(); $('payModal').classList.add('open');
  };
  const togglePay = () => {
    const m = $('payMethod').value;
    $('payAmountBsWrap').style.display = m === 'bs' ? 'flex' : 'none';
    $('payAmountUsdWrap').style.display = m === 'usd' ? 'flex' : 'none';
  };
  $('payMethod').addEventListener('change', togglePay);
  $('btnCloseModal').addEventListener('click', () => $('payModal').classList.remove('open'));

  $('payForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const s = state.sales.find(x => x.id === $('paySaleId').value); if (!s) return;
    const dUsd = Math.max(0, s.totalUsd - s.paidUsd), m = $('payMethod').value, full = $('payFullSettle').checked, now = new Date().toISOString();
    if (m === 'bs') {
      if (!state.rate || state.rate <= 0) return alert('Ingresa la tasa BCV.');
      const bs = parseFloat($('payAmountBs').value) || 0; if (bs <= 0) return alert('Monto inválido.');
      const eq = full ? dUsd : Math.min(dUsd, bs / state.rate);
      s.payments.push({ id: uid(), date: now, method: 'bs', amountUsd: eq, amountBs: bs, rateUsed: state.rate });
      s.paidUsd += eq;
    } else {
      const usd = parseFloat($('payAmountUsd').value) || 0; if (usd <= 0) return alert('Monto inválido.');
      const eq = full ? dUsd : Math.min(dUsd, usd);
      s.payments.push({ id: uid(), date: now, method: 'usd', amountUsd: eq, amountBs: 0, rateUsed: null });
      s.paidUsd += eq;
    }
    if (s.paidUsd >= s.totalUsd - 0.01) { s.paidUsd = s.totalUsd; s.status = 'paid'; }
    save(); $('payModal').classList.remove('open'); render();
  });

  window.copyWa = (id) => {
    const s = state.sales.find(x => x.id === id); if (!s) return;
    const dUsd = Math.max(0, s.totalUsd - s.paidUsd), dBs = dUsd * (state.rate || 0);
    const msg = `Hola ${s.client}, tu cuenta de las galletitas (${s.qty} paq.) es ${fUsd(dUsd)}. Al BCV de hoy (${Number(state.rate).toFixed(2)}) son ${fBs(dBs)} (redondeado ${fBsR(dBs)}). ¡Gracias!`;
    if (navigator.clipboard) navigator.clipboard.writeText(msg).then(() => alert('Copiado para WhatsApp ✅')).catch(() => prompt('Copia el mensaje:', msg));
    else prompt('Copia el mensaje:', msg);
  };
  window.delSale = (id) => { if (confirm('¿Eliminar venta?')) { state.sales = state.sales.filter(s => s.id !== id); save(); render(); } };
  window.delBox = (id) => { if (confirm('¿Eliminar caja?')) { state.boxes = state.boxes.filter(b => b.id !== id); save(); render(); } };

  $('btnExport').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    a.download = `respaldo-galletitas-${new Date().toISOString().slice(0,10)}.json`; a.click();
  });
  $('importFile').addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const p = JSON.parse(rd.result);
        if (!Array.isArray(p.sales) || !Array.isArray(p.boxes)) throw 0;
        state = p; save(); $('rateInput').value = state.rate || ''; render(); alert('Respaldo restaurado ✅');
      } catch { alert('Archivo inválido.'); }
    };
    rd.readAsText(f); e.target.value = '';
  });

  const rowSale = (s, pendTab = false) => {
    const dUsd = Math.max(0, s.totalUsd - s.paidUsd), dBs = dUsd * (state.rate || 0), p = s.status === 'pending';
    return `<div class="item"><div class="item-info"><strong>${esc(s.client)}</strong> <span class="badge ${p ? 'badge-pending' : 'badge-paid'}">${p ? 'Por cobrar' : 'Pagado'}</span><div class="item-meta">${fDate(s.date)} · ${s.qty} paq. (${fUsd(s.totalUsd)})${p ? ` · Debe: <strong>${fUsd(dUsd)}</strong> (${fBs(dBs)} / ${fBsR(dBs)})` : ' · Cobrado'}</div></div><div class="actions">${p ? `<button class="btn btn-green btn-sm" onclick="openPayModal('${s.id}')">💵 Cobrar</button><button class="btn btn-secondary btn-sm" onclick="copyWa('${s.id}')">📲 Copiar</button>` : ''}${!pendTab ? `<button class="btn btn-danger" onclick="delSale('${s.id}')">🗑</button>` : ''}</div></div>`;
  };

  function render() {
    const rate = state.rate || 0;
    $('lblRate').textContent = rate.toFixed(2);
    $('priceGrid').innerHTML = [1, 2, 3, 4, 5].map(q => {
      const u = q * PRICE, b = u * rate;
      return `<div class="calc-pill"><div class="title">${q} paq. (${fUsd(u)})</div><div class="exact">${fBs(b)}</div><div class="round">Redond: ${fBsR(b)}</div></div>`;
    }).join('');
    const stock = state.boxes.reduce((a, b) => a + b.qtyPackets, 0) - state.sales.reduce((a, s) => a + s.qty, 0);
    const inv = state.boxes.reduce((a, b) => a + b.costUsd, 0);
    let col = 0, div = 0, bs = 0;
    state.sales.forEach(s => s.payments.forEach(p => { col += p.amountUsd; if (p.method === 'usd') div += p.amountUsd; else bs += p.amountBs; }));
    const pends = state.sales.filter(s => s.status === 'pending'), pUsd = pends.reduce((a, s) => a + Math.max(0, s.totalUsd - s.paidUsd), 0);
    const bal = col - inv;
    $('kpiStock').textContent = `${stock} paq.`; $('kpiStockBoxes').textContent = `${(stock / 40).toFixed(1)} cajas equiv.`;
    $('kpiPendingUsd').textContent = fUsd(pUsd); $('kpiPendingBs').textContent = `${fBs(pUsd * rate)} hoy`;
    $('kpiCollectedUsd').textContent = fUsd(col); $('kpiCollectedBreakdown').textContent = `${fUsd(div)} div. · ${fBs(bs)}`;
    $('kpiInvestedUsd').textContent = fUsd(inv); $('kpiBoxesCount').textContent = `${state.boxes.reduce((a, b) => a + b.qtyBoxes, 0)} cajas`;
    $('kpiBalanceUsd').textContent = fUsd(bal); $('kpiBalanceCard').className = 'kpi ' + (bal >= 0 ? 'green' : 'red');
    $('kpiProjectedUsd').textContent = fUsd(col + pUsd - inv); $('pendingCount').textContent = pends.length;
    $('recentSalesList').innerHTML = state.sales.length ? state.sales.slice(0, 5).map(s => rowSale(s)).join('') : '<div class="empty">Sin ventas aún.</div>';
    $('allSalesList').innerHTML = state.sales.length ? state.sales.map(s => rowSale(s)).join('') : '<div class="empty">Sin ventas todavía.</div>';
    $('pendingList').innerHTML = pends.length ? pends.map(s => rowSale(s, true)).join('') : '<div class="empty">🎉 ¡Sin fiados pendientes!</div>';
    $('boxesList').innerHTML = state.boxes.length ? state.boxes.map(b => `<div class="item"><div class="item-info"><strong>${b.qtyBoxes} caja(s) · ${b.qtyPackets} paq.</strong><div class="item-meta">${fDate(b.date)} · ${b.payMethod === 'usd' ? 'Divisas' : 'Bs (BCV)'} · <strong>${fUsd(b.costUsd)}</strong></div></div><button class="btn btn-danger" onclick="delBox('${b.id}')">🗑</button></div>`).join('') : '<div class="empty">Registra tu primera caja arriba.</div>';
    updatePreview();
  }
  if (state.rate > 0) $('rateInput').value = state.rate.toFixed(2);
  render(); fetchBcv();
})();
