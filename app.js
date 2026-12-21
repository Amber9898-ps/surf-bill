let members = JSON.parse(localStorage.getItem('surf_m')) || ['阿浪', '晓峰', '海豹', '小羽'];
let expenses = JSON.parse(localStorage.getItem('surf_e')) || [];
let paidStatus = JSON.parse(localStorage.getItem('surf_p')) || {};
let selectedSplit = new Set(members);
let recognition = null, isRecording = false;

let rates = JSON.parse(localStorage.getItem('surf_r')) || {
  CNY: 1, IDR: 0.00045, USD: 7.24, PHP: 0.125, THB: 0.20, JPY: 0.047, AUD: 4.75
};
const symbols = { CNY: '¥', IDR: 'Rp', USD: '$', PHP: '₱', THB: '฿', JPY: '円', AUD: 'A$' };

const getToday = () => new Date().toISOString().split('T')[0];

function convert(amt, from, to) {
  if (from === to) return amt;
  return (amt * (rates[from] || 1)) / (rates[to] || 1);
}

window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('expense-date').value = getToday();
  fetchRates();
  renderChips();
  renderExpenses();
  renderSummary();
  renderManage();
  initSpeech();
});

async function fetchRates() {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/CNY');
    const data = await res.json();
    if (data?.rates) {
      for (let c in rates) if (c !== 'CNY' && data.rates[c]) rates[c] = 1 / data.rates[c];
      localStorage.setItem('surf_r', JSON.stringify(rates));
      document.getElementById('rate-tag').innerText = '汇率已同步实时国际牌价';
    }
  } catch (e) {
    document.getElementById('rate-tag').innerText = '使用离线基准汇率';
  }
}

function updateCurrencyHint() {
  const c = document.getElementById('expense-currency').value;
  const a = parseFloat(document.getElementById('expense-amount').value);
  const el = document.getElementById('cny-convert-hint');
  if (c === 'CNY' || isNaN(a) || a <= 0) {
    el.classList.add('hidden');
  } else {
    el.innerText = `≈ 折合人民币: ¥${convert(a, c, 'CNY').toFixed(2)}`;
    el.classList.remove('hidden');
  }
}

function saveState() {
  localStorage.setItem('surf_m', JSON.stringify(members));
  localStorage.setItem('surf_e', JSON.stringify(expenses));
  localStorage.setItem('surf_p', JSON.stringify(paidStatus));
  renderChips();
  renderExpenses();
  renderSummary();
  renderManage();
}

function switchTab(id) {
  ['record', 'summary', 'members'].forEach(t => {
    document.getElementById(`tab-${t}`).classList.toggle('hidden', t !== id);
    const btn = document.getElementById(`btn-tab-${t}`);
    btn.classList.toggle('text-cyan-600', t === id);
    btn.classList.toggle('text-slate-400', t !== id);
  });
  if (id === 'summary') renderSummary();
}

function renderChips() {
  const box = document.getElementById('split-members-container');
  document.getElementById('member-count').innerText = members.length;
  box.innerHTML = '';
  members.forEach(m => {
    const sel = selectedSplit.has(m);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `px-3 py-1.5 rounded-xl text-xs font-medium border ${sel ? 'bg-cyan-500 text-white border-cyan-500' : 'bg-white text-slate-600 border-slate-200'}`;
    b.innerText = m;
    b.onclick = () => { sel ? selectedSplit.delete(m) : selectedSplit.add(m); renderChips(); };
    box.appendChild(b);
  });
}

function selectAllMembers() {
  selectedSplit = selectedSplit.size === members.length ? new Set() : new Set(members);
  renderChips();
}

function initSpeech() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  recognition = new SR();
  recognition.lang = 'zh-CN';
  recognition.onstart = () => {
    isRecording = true;
    document.getElementById('voice-btn').classList.add('bg-rose-500', 'animate-pulse');
    document.getElementById('voice-hint').innerText = '倾听中... 说完请停顿';
    document.getElementById('voice-result').classList.remove('hidden');
    document.getElementById('voice-result').innerText = '识别中...';
  };
  recognition.onresult = (e) => {
    const txt = e.results[0][0].transcript;
    document.getElementById('voice-result').innerText = `已识别: “${txt}”`;
    const num = txt.match(/\d+(\.\d+)?/);
    if (num) {
      document.getElementById('expense-amount').value = parseFloat(num[0]);
      updateCurrencyHint();
    }
    const matched = members.filter(m => txt.includes(m));
    selectedSplit = (txt.includes('全员') || txt.includes('大家') || !matched.length) ? new Set(members) : new Set(matched);
    renderChips();
    let d = txt.replace(/\d+(\.\d+)?/g, '').replace(/[元块钱支出分摊平摊万全员大家]/g, '');
    members.forEach(m => d = d.replaceAll(m, ''));
    d = d.replace(/[，。！？\s]/g, '').trim();
    if (d) document.getElementById('expense-desc').value = d;
  };
  const stop = () => {
    isRecording = false;
    document.getElementById('voice-btn').classList.remove('bg-rose-500', 'animate-pulse');
    document.getElementById('voice-hint').innerText = '点击麦克风说话记账';
  };
  recognition.onerror = stop;
  recognition.onend = stop;
}

function toggleVoice() {
  if (!recognition) { alert('请在 iPhone Safari 浏览器中使用语音'); return; }
  isRecording ? recognition.stop() : recognition.start();
}

function saveExpense() {
  const desc = document.getElementById('expense-desc').value.trim() || '冲浪杂项';
  const amt = parseFloat(document.getElementById('expense-amount').value);
  const curr = document.getElementById('expense-currency').value;
  const date = document.getElementById('expense-date').value || getToday();
  const splitWith = Array.from(selectedSplit);

  if (isNaN(amt) || amt <= 0) { alert('请输入有效金额'); return; }
  if (!splitWith.length) { alert('请选择平摊人'); return; }

  expenses.unshift({ id: Date.now(), desc, curr, rawAmt: amt, cnyAmt: convert(amt, curr, 'CNY'), splitWith, date });
  saveState();

  document.getElementById('expense-desc').value = '';
  document.getElementById('expense-amount').value = '';
  document.getElementById('cny-convert-hint').classList.add('hidden');
  selectedSplit = new Set(members);
  renderChips();
  document.getElementById('voice-result').classList.add('hidden');
}

function deleteExpense(id) {
  if (confirm('确认删除本条记录？')) {
    expenses = expenses.filter(e => e.id !== id);
    saveState();
  }
}

function renderExpenses() {
  const list = document.getElementById('expenses-list');
  let totalCNY = 0;
  list.innerHTML = '';
  if (!expenses.length) {
    list.innerHTML = '<p class="text-xs text-slate-400 py-4 text-center">暂无支出明细，开始记一笔吧 🌊</p>';
    document.getElementById('total-spent').innerText = '总支出: ¥0.00';
    return;
  }
  expenses.forEach(e => {
    totalCNY += e.cnyAmt;
    const tag = e.curr !== 'CNY' ? `<span class="text-[10px] bg-amber-50 text-amber-600 px-1 rounded border border-amber-200">${e.rawAmt}${e.curr}</span>` : '';
    const div = document.createElement('div');
    div.className = 'pt-2 flex justify-between items-start text-xs';
    div.innerHTML = `
      <div class="space-y-0.5">
        <div class="flex items-center space-x-1 font-bold text-slate-800 text-sm">
          <span>${e.desc}</span>${tag}
          <span class="text-[10px] font-normal text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">${e.date}</span>
        </div>
        <p class="text-[11px] text-slate-500">分摊(${e.splitWith.length}人): ${e.splitWith.join('、')}</p>
      </div>
      <div class="text-right flex items-center space-x-2">
        <div><span class="font-black text-sm text-slate-800 block">¥${e.cnyAmt.toFixed(2)}</span>
        <span class="text-[10px] text-slate-400">¥${(e.cnyAmt / e.splitWith.length).toFixed(2)}/人</span></div>
        <button onclick="deleteExpense(${e.id})" class="text-slate-300 hover:text-rose-500 p-1 font-bold">✕</button>
      </div>`;
    list.appendChild(div);
  });
  document.getElementById('total-spent').innerText = `总支出: ¥${totalCNY.toFixed(2)}`;
}

function togglePaid(id, name) {
  const k = `${id}_${name}`;
  paidStatus[k] = !paidStatus[k];
  localStorage.setItem('surf_p', JSON.stringify(paidStatus));
  renderSummary();
}

function renderSummary() {
  const box = document.getElementById('members-settlement-list');
  const dateFilter = document.getElementById('summary-date-filter');
  const selDate = dateFilter.value;
  const targetCurr = document.getElementById('summary-currency').value;
  const sym = symbols[targetCurr] || '';
  const digits = (targetCurr === 'IDR' || targetCurr === 'JPY') ? 0 : 2;
  box.innerHTML = '';

  document.querySelectorAll('.sum-curr-label').forEach(el => el.innerText = targetCurr);

  const dates = Array.from(new Set(expenses.map(e => e.date)));
  const curOpts = Array.from(dateFilter.options).map(o => o.value);
  dates.forEach(d => {
    if (!curOpts.includes(d)) {
      const opt = document.createElement('option');
      opt.value = opt.innerText = d;
      dateFilter.appendChild(opt);
    }
  });

  const curExpenses = selDate === 'ALL' ? expenses : expenses.filter(e => e.date === selDate);
  let grandTotal = 0, totalUnpaid = 0;
  const stats = {};
  members.forEach(m => stats[m] = { total: 0, unpaid: 0, items: [] });

  curExpenses.forEach(e => {
    const totalInTarget = convert(e.cnyAmt, 'CNY', targetCurr);
    const perTarget = totalInTarget / e.splitWith.length;
    grandTotal += totalInTarget;
    e.splitWith.forEach(name => {
      if (stats[name]) {
        const isPaid = !!paidStatus[`${e.id}_${name}`];
        stats[name].total += perTarget;
        if (!isPaid) { stats[name].unpaid += perTarget; totalUnpaid += perTarget; }
        stats[name].items.push({ id: e.id, desc: e.desc, amt: perTarget, date: e.date, isPaid });
      }
    });
  });

  document.getElementById('summary-total').innerText = `${sym}${grandTotal.toFixed(digits)}`;
  document.getElementById('summary-unpaid-total').innerText = `待收: ${sym}${totalUnpaid.toFixed(digits)}`;

  members.forEach(name => {
    const info = stats[name];
    const isAllPaid = info.total > 0 && info.unpaid === 0;
    const card = document.createElement('div');
    card.className = 'bg-white rounded-2xl p-4 shadow-sm border border-slate-200';

    let listHtml = info.items.length ? info.items.map(it => `
      <li class="flex justify-between items-center text-xs py-2 border-b border-dashed border-slate-100 last:border-0">
        <div class="flex items-center space-x-2 truncate pr-2">
          <input type="checkbox" ${it.isPaid ? 'checked' : ''} onchange="togglePaid(${it.id}, '${name}')" class="w-4 h-4 rounded text-cyan-600">
          <span class="${it.isPaid ? 'line-through text-slate-400' : 'text-slate-700 font-medium'} truncate">${it.desc}</span>
          <span class="text-[10px] text-slate-400 shrink-0">(${it.date})</span>
        </div>
        <span class="font-bold ${it.isPaid ? 'line-through text-slate-400' : 'text-rose-500'}">${sym}${it.amt.toFixed(digits)}</span>
      </li>
    `).join('') : '<div class="text-[11px] text-slate-400 py-1">当前无应付账目</div>';

    card.innerHTML = `
      <div onclick="toggleDetail('${name}')" class="flex justify-between items-center cursor-pointer">
        <div class="flex items-center space-x-2">
          <div class="w-8 h-8 rounded-full ${isAllPaid ? 'bg-emerald-100 text-emerald-700' : 'bg-cyan-100 text-cyan-700'} font-bold flex items-center justify-center text-xs">
            ${isAllPaid ? '✓' : name.slice(0, 1)}
          </div>
          <span class="font-bold text-sm text-slate-800">${name}</span>
          ${isAllPaid ? '<span class="text-[10px] bg-emerald-50 text-emerald-600 px-1 rounded">已结清</span>' : ''}
        </div>
        <div class="text-right flex items-center space-x-2">
          <div>
            <span class="text-base font-black ${info.unpaid > 0 ? 'text-rose-500' : 'text-slate-400'}">${sym}${info.unpaid.toFixed(digits)}</span>
            ${info.total !== info.unpaid ? `<span class="block text-[10px] text-slate-400">总应付: ${sym}${info.total.toFixed(digits)}</span>` : ''}
          </div>
          <span id="arr-${name}" class="text-xs text-slate-300">▼</span>
        </div>
      </div>
      <div id="dt-${name}" class="mt-3 pt-2 border-t border-slate-100 hidden">
        <ul class="space-y-0.5">${listHtml}</ul>
      </div>`;
    box.appendChild(card);
  });
}

function toggleDetail(name) {
  const el = document.getElementById(`dt-${name}`);
  const arr = document.getElementById(`arr-${name}`);
  const isHide = el.classList.contains('hidden');
  el.classList.toggle('hidden', !isHide);
  arr.style.transform = isHide ? 'rotate(180deg)' : 'rotate(0deg)';
}

function copyWechatBill() {
  if (!expenses.length) { alert('暂无账单数据'); return; }
  const selDate = document.getElementById('summary-date-filter').value;
  const targetCurr = document.getElementById('summary-currency').value;
  const sym = symbols[targetCurr] || '';
  const digits = (targetCurr === 'IDR' || targetCurr === 'JPY') ? 0 : 2;

  const curExpenses = selDate === 'ALL' ? expenses : expenses.filter(e => e.date === selDate);
  let totalUnpaid = 0;
  const unpaids = {};
  members.forEach(m => unpaids[m] = 0);

  curExpenses.forEach(e => {
    const totalInTarget = convert(e.cnyAmt, 'CNY', targetCurr);
    const per = totalInTarget / e.splitWith.length;
    e.splitWith.forEach(name => {
      if (unpaids[name] !== undefined && !paidStatus[`${e.id}_${name}`]) {
        unpaids[name] += per;
        totalUnpaid += per;
      }
    });
  });

  let t = `🏄‍♂️【冲浪旅行团对账单】\n📅 日期: ${selDate === 'ALL' ? '全部' : selDate}\n💱 币种: ${targetCurr}\n💰 待收总额: ${sym}${totalUnpaid.toFixed(digits)}\n-----------------------\n`;
  members.forEach(m => {
    t += unpaids[m] > 0.01 ? `@${m} : 待付 ${sym}${unpaids[m].toFixed(digits)}\n` : `@${m} : ✅ 已结清\n`;
  });
  t += `-----------------------\n所有币种已按当天实时汇率折算，麻烦各位核对后转账，感谢配合！🌊`;

  navigator.clipboard.writeText(t).then(() => alert('催账单已复制！可直接发到微信群')).catch(() => alert('请截屏分享'));
}

function renderManage() {
  const ul = document.getElementById('members-manage-list');
  ul.innerHTML = '';
  members.forEach((m, idx) => {
    const li = document.createElement('li');
    li.className = 'py-2 flex justify-between items-center';
    li.innerHTML = `<span>${m}</span><button onclick="removeMember(${idx})" class="text-rose-500 text-xs px-2 py-1 bg-rose-50 rounded">删除</button>`;
    ul.appendChild(li);
  });
}

function addBatchMembers() {
  const ipt = document.getElementById('batch-member-names');
  const val = ipt.value.trim();
  if (!val) return;
  const names = val.split(/[\s,，、\n]+/).filter(Boolean);
  let cnt = 0;
  names.forEach(n => {
    if (!members.includes(n)) {
      members.push(n);
      selectedSplit.add(n);
      cnt++;
    }
  });
  ipt.value = '';
  saveState();
  alert(`成功添加了 ${cnt} 位新成员！`);
}

function removeMember(idx) {
  const name = members[idx];
  if (confirm(`确认移除“${name}”吗？`)) {
    members.splice(idx, 1);
    selectedSplit.delete(name);
    saveState();
  }
}

function clearAllData() {
  if (confirm('⚠️ 警告：这会清空本次所有消费流水和支付标记，开启新行程吗？')) {
    localStorage.removeItem('surf_e');
    localStorage.removeItem('surf_p');
    expenses = [];
    paidStatus = {};
    saveState();
    alert('账目已全部清空，开始新的旅程吧！');
  }
}

