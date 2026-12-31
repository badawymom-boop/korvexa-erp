/* ============================================================================
   Korvexa Cloud ERP v28.2 — Interactive Multi-Level Chart of Accounts,
   Master-Detail Drill-Down, Instant Account Ledger & General Journal
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const PAGES = KX.pages;
  const UI = KX.UI;
  const Acc = (KX.Acc = {});

  Acc.TYPES = ['أصول', 'التزامات', 'حقوق ملكية', 'إيرادات', 'مصروفات'];
  Acc.SOURCES = {
    opening: 'رصيد افتتاحي',
    manual: 'قيد يدوي',
    sale: 'فاتورة مبيعات',
    pos: 'نقاط بيع',
    sret: 'مرتجع مبيعات',
    purchase: 'فاتورة شراء',
    pret: 'مرتجع شراء',
    receipt: 'سند قبض',
    payment: 'سند صرف',
    expense: 'مصروف',
    transfer: 'تحويل خزينة',
    check: 'شيك',
    payroll: 'مسير رواتب',
    asset: 'أصل ثابت',
    depreciation: 'إهلاك شهري',
    adjust: 'تسوية مخزون',
    reversal: 'قيد عكسي'
  };

  Acc.isDebitNormal = function (type) {
    return type === 'أصول' || type === 'مصروفات';
  };

  /* Post a Balanced Double-Entry Journal Entry */
  Acc.post = async function ({ date, ref, memo, source, lines, branchId, currency, exchangeRate }) {
    if (!lines || lines.length < 2) throw new Error('القيد يجب أن يحتوي على سطرين على الأقل');
    let totD = 0, totC = 0;
    const clean = [];
    for (const l of lines) {
      const d = KX.round2(l.debit || 0), c = KX.round2(l.credit || 0);
      if (d === 0 && c === 0) continue;
      if (d < 0 || c < 0) throw new Error('لا يمكن إدخال قيم سالبة في القيد');
      const acc = await KX.DB.get('accounts', l.code);
      if (!acc) throw new Error('الحساب غير موجود: ' + l.code);
      if (acc.active === false) throw new Error('الحساب موقوف/معطّل حالياً: ' + acc.name + ' (' + acc.code + ')');
      totD = KX.round2(totD + d);
      totC = KX.round2(totC + c);
      clean.push({ code: acc.code, name: acc.name, debit: d, credit: c, memo: l.memo || '' });
    }
    if (clean.length < 2) throw new Error('القيد يجب أن يحتوي على طرفين على الأقل');
    if (Math.abs(totD - totC) > 0.009) {
      throw new Error('القيد غير متوازن — المدين (' + KX.fmt(totD) + ') ≠ الدائن (' + KX.fmt(totC) + ')');
    }

    const seq = await KX.DB.nextNo('journal');
    const s = await KX.DB.getSettings();
    const no = (s.prefixes && s.prefixes.journal ? s.prefixes.journal : 'JE-') + String(((s.nextSeq && s.nextSeq.journal) || 1001) + seq - 1);
    const entry = {
      id: KX.uid('je'),
      no: no,
      date: date || KX.today(),
      ref: ref || '',
      memo: memo || '',
      source: source || 'manual',
      branchId: branchId || KX.currentBranch || 'br_main',
      currency: currency || KX.currency(),
      exchangeRate: Number(exchangeRate) || 1,
      lines: clean,
      reversed: false,
      createdAt: KX.now(),
      createdBy: (KX.session && KX.session.username) || 'نظام'
    };
    await KX.DB.put('journal', entry);
    return entry;
  };

  /* Reverse a Journal Entry */
  Acc.reverse = async function (entryId) {
    const e = await KX.DB.get('journal', entryId);
    if (!e) throw new Error('القيد غير موجود');
    if (e.reversed) throw new Error('هذا القيد معكوس بالفعل');
    const revLines = e.lines.map(function (l) {
      return { code: l.code, debit: l.credit, credit: l.debit, memo: 'عكس: ' + (l.memo || '') };
    });
    const rev = await Acc.post({
      date: KX.today(),
      ref: e.no,
      memo: 'قيد عكسي للقيد ' + e.no + (e.memo ? ' — ' + e.memo : ''),
      source: 'reversal',
      lines: revLines,
      branchId: e.branchId
    });
    e.reversed = true;
    e.reversedBy = rev.no;
    await KX.DB.put('journal', e);
    await KX.DB.audit('journal_reverse', 'عكس القيد ' + e.no + ' بالقيد ' + rev.no);
    return rev;
  };

  /* Ensure Sub-Account Exists Under Parent */
  Acc.ensureSubAccount = async function (parentCode, name) {
    const all = await KX.DB.all('accounts');
    const parent = all.find(function (a) { return a.code === parentCode; });
    const type = parent ? parent.type : 'أصول';
    const siblings = all.filter(function (a) { return a.parent === parentCode; });
    const nextNum = siblings.length + 1;
    const code = parentCode + String(nextNum).padStart(2, '0');
    const exists = all.find(function (a) { return a.code === code; });
    if (exists) return exists.code;
    await KX.DB.put('accounts', {
      code: code,
      name: name,
      type: type,
      parent: parentCode,
      isGroup: false,
      active: true,
      system: false,
      createdAt: KX.now()
    });
    return code;
  };

  Acc.adjustPartner = async function (partnerId, delta) {
    if (!partnerId || !delta) return;
    const p = await KX.DB.get('partners', partnerId);
    if (!p) return;
    p.balance = KX.round2((p.balance || 0) + Number(delta));
    await KX.DB.put('partners', p);
  };

  Acc.adjustTreasury = async function (treasuryId, delta) {
    if (!treasuryId || !delta) return;
    const t = await KX.DB.get('treasuries', treasuryId);
    if (!t) return;
    t.balance = KX.round2((t.balance || 0) + Number(delta));
    await KX.DB.put('treasuries', t);
  };

  Acc.computeBalances = async function (upToDate) {
    const accounts = await KX.DB.all('accounts');
    const journal = await KX.DB.all('journal');
    const bal = {};
    accounts.forEach(function (a) { bal[a.code] = { debit: 0, credit: 0, net: 0, acc: a }; });

    journal.forEach(function (e) {
      if (upToDate && e.date > upToDate) return;
      e.lines.forEach(function (l) {
        const b = bal[l.code];
        if (!b) return;
        b.debit = KX.round2(b.debit + (l.debit || 0));
        b.credit = KX.round2(b.credit + (l.credit || 0));
      });
    });

    Object.keys(bal).forEach(function (c) {
      const b = bal[c];
      b.net = Acc.isDebitNormal(b.acc.type) ? KX.round2(b.debit - b.credit) : KX.round2(b.credit - b.debit);
    });
    return bal;
  };

  /* ============================================================
     PAGE: Interactive Daftra-Style Multi-Level Chart of Accounts
     ============================================================ */
  PAGES.coa = async function (root) {
    let accounts = (await KX.DB.all('accounts')).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
    const journal = await KX.DB.all('journal');
    const bal = await Acc.computeBalances();

    const usedCodes = {};
    journal.forEach(function (j) {
      (j.lines || []).forEach(function (l) { usedCodes[l.code] = (usedCodes[l.code] || 0) + 1; });
    });

    if (!document.getElementById('kxCoaTreeCss')) {
      const st = document.createElement('style');
      st.id = 'kxCoaTreeCss';
      st.textContent =
        '.coa-split{display:grid;grid-template-columns:360px 1fr;gap:14px;align-items:start}' +
        '@media(max-width:980px){.coa-split{grid-template-columns:1fr}}' +
        '.coa-node{display:flex;align-items:center;justify-content:space-between;padding:7px 10px;border-radius:8px;border:1px solid transparent;cursor:pointer;transition:all .14s ease;margin-bottom:2px;font-size:.84rem}' +
        '.coa-node:hover{background:var(--primary-50)}' +
        '.coa-node.selected{background:rgba(37,99,235,.12);border-color:var(--primary);font-weight:800}' +
        '.coa-node.disabled{opacity:.5}' +
        '.coa-tog{width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;border-radius:5px;background:rgba(148,163,184,.18);font-size:.7rem;font-weight:900;flex-shrink:0}' +
        '.coa-children{margin-inline-start:18px;padding-inline-start:8px;border-inline-start:1.5px dashed var(--border)}' +
        '.coa-crumb{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 14px;background:#0f172a;color:#e2e8f0;border-radius:10px;font-size:.82rem;font-weight:700;margin-bottom:12px}' +
        '.coa-crumb span[data-nav-code]{cursor:pointer;color:#7dd3fc}' +
        '.coa-crumb span[data-nav-code]:hover{text-decoration:underline}' +
        '.coa-child-row{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--border);cursor:pointer;transition:background .15s}' +
        '.coa-child-row:hover{background:#f8fafc}';
      document.head.appendChild(st);
    }

    const expandedSet = {};
    accounts.forEach(function (a) { if (!a.parent || a.code.length <= 2) expandedSet[a.code] = true; });
    let selectedCode = null;

    const crumbHost = UI.el('<div id="coaCrumbHost"></div>');
    root.appendChild(crumbHost);

    const splitWrap = UI.el(
      '<div class="coa-split">' +
        '<div class="card" style="padding:12px;max-height:78vh;overflow-y:auto;">' +
          '<div style="display:flex;gap:6px;margin-bottom:10px;">' +
            '<input class="form-control" id="coaQ" placeholder="🔍 ابحث في الدليل..." style="padding:6px 10px;font-size:.82rem;">' +
            '<button type="button" class="btn btn-outline btn-sm" id="coaExpandAll" title="فتح الكل">📂</button>' +
            '<button type="button" class="btn btn-outline btn-sm" id="coaCollapseAll" title="طي الكل">📁</button>' +
          '</div>' +
          '<div id="coaTreeHost"></div>' +
        '</div>' +
        '<div id="coaMainStage"></div>' +
      '</div>'
    );
    root.appendChild(splitWrap);

    function getAncestors(code) {
      const chain = [];
      let cur = accounts.find(function (a) { return a.code === code; });
      while (cur) {
        chain.unshift(cur);
        cur = cur.parent ? accounts.find(function (a) { return a.code === cur.parent; }) : null;
      }
      return chain;
    }

    function computeSubtreeBalance(accCode) {
      const direct = (bal[accCode] && bal[accCode].net) || 0;
      const children = accounts.filter(function (a) { return a.parent === accCode; });
      if (!children.length) return direct;
      return KX.round2(direct + KX.sum(children.map(function (c) { return computeSubtreeBalance(c.code); })));
    }

    function suggestChildCode(parentCode) {
      if (!parentCode) return String(accounts.filter(function (a) { return !a.parent; }).length + 1);
      const siblings = accounts.filter(function (a) { return a.parent === parentCode; });
      return parentCode + String(siblings.length + 1).padStart(2, '0');
    }

    async function openAccountModal(mode, targetAcc) {
      const isEdit = mode === 'edit';
      const isMain = mode === 'main' || (isEdit && !targetAcc.parent);
      const parents = accounts.filter(function (a) { return !targetAcc || a.code !== targetAcc.code; });
      const defaultParent = isEdit ? (targetAcc.parent || '') : (targetAcc ? targetAcc.code : (selectedCode || (parents[0] ? parents[0].code : '')));
      const defaultCode = isEdit ? targetAcc.code : (isMain ? suggestChildCode('') : suggestChildCode(defaultParent));

      await UI.formModal({
        title: isEdit ? ('✏️ تعديل حساب: ' + targetAcc.name) : (isMain ? '📁 إضافة حساب رئيسي' : '📄 إضافة حساب جديد'),
        fields: [
          isMain
            ? { name: 'type', label: 'التصنيف المحاسبي *', type: 'select', required: true, value: isEdit ? targetAcc.type : 'أصول', options: Acc.TYPES.map(function (t) { return { value: t, label: t }; }) }
            : {
                name: 'parent',
                label: 'الحساب الأب *',
                type: 'select',
                required: true,
                value: defaultParent,
                options: parents.map(function (p) { return { value: p.code, label: p.code + ' — ' + p.name }; })
              },
          { name: 'code', label: 'رقم / كود الحساب *', type: 'text', required: true, value: defaultCode },
          { name: 'name', label: 'اسم الحساب *', type: 'text', required: true, value: isEdit ? targetAcc.name : '' },
          { name: 'isGroup', label: 'حساب رئيسي (مجلد يتفرع منه حسابات)', type: 'checkbox', value: isEdit ? !!targetAcc.isGroup : isMain },
          { name: 'note', label: 'ملاحظات', type: 'text', value: isEdit ? (targetAcc.note || '') : '' }
        ],
        submitLabel: isEdit ? '💾 حفظ التعديلات' : '✅ حفظ الحساب',
        onSubmit: async function (v) {
          const code = String(v.code || '').trim();
          const name = String(v.name || '').trim();
          if (!code || !name) throw new Error('يرجى إدخال كود واسم الحساب');
          if (!isEdit && accounts.some(function (a) { return a.code === code; })) throw new Error('كود الحساب موجود بالفعل');

          let type = v.type;
          let parent = '';
          if (!isMain && v.parent) {
            parent = v.parent;
            const pObj = accounts.find(function (a) { return a.code === parent; });
            if (pObj) {
              type = pObj.type;
              pObj.isGroup = true;
              await KX.DB.put('accounts', pObj);
              expandedSet[parent] = true;
            }
          }
          if (isEdit && targetAcc.code !== code) {
            if (usedCodes[targetAcc.code]) throw new Error('لا يمكن تغيير كود حساب عليه قيود');
            await KX.DB.del('accounts', targetAcc.code);
          }

          await KX.DB.put('accounts', Object.assign({}, targetAcc || {}, {
            code: code, name: name, type: type || 'أصول', parent: parent,
            isGroup: !!v.isGroup, note: v.note || '',
            active: targetAcc ? (targetAcc.active !== false) : true,
            system: false, createdAt: (targetAcc && targetAcc.createdAt) || KX.now()
          }));
          UI.toast('✅ تم حفظ الحساب بنجاح', 'success');
          accounts = (await KX.DB.all('accounts')).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
          renderAll();
        }
      });
    }
    function renderBreadcrumbs() {
      const chain = selectedCode ? getAncestors(selectedCode) : [];
      let html = '<div class="coa-crumb"><span data-nav-code="">🌳 دليل الحسابات</span>';
      chain.forEach(function (item) {
        html += ' <span>›</span> <span data-nav-code="' + item.code + '">' + KX.esc(item.name) + ' <small class="mono">#' + KX.esc(item.code) + '</small></span>';
      });
      html += '</div>';
      crumbHost.innerHTML = html;
      crumbHost.querySelectorAll('[data-nav-code]').forEach(function (el) {
        el.onclick = function () {
          const c = el.getAttribute('data-nav-code');
          selectedCode = c || null;
          if (selectedCode) expandedSet[selectedCode] = true;
          renderAll();
        };
      });
    }

    function renderTree() {
      const q = document.getElementById('coaQ').value.trim().toLowerCase();
      const host = document.getElementById('coaTreeHost');

      if (q) {
        const filtered = accounts.filter(function (a) { return (a.code + ' ' + a.name).toLowerCase().includes(q); });
        host.innerHTML = filtered.map(function (a) {
          const isSel = a.code === selectedCode;
          return '<div class="coa-node' + (isSel ? ' selected' : '') + '" data-sel-acc="' + a.code + '">' +
            '<span>' + (a.isGroup ? '📁' : '📄') + ' <b class="mono">' + KX.esc(a.code) + '</b> ' + KX.esc(a.name) + '</span>' +
          '</div>';
        }).join('') || '<div class="table-empty">لا توجد نتائج</div>';
        bindTreeClicks();
        return;
      }

      function buildBranch(parentCode) {
        const nodes = accounts.filter(function (a) {
          return parentCode ? a.parent === parentCode : (!a.parent || !accounts.some(function (p) { return p.code === a.parent; }));
        });
        return nodes.map(function (a) {
          const kids = accounts.filter(function (c) { return c.parent === a.code; });
          const hasKids = kids.length > 0;
          const isExp = !!expandedSet[a.code];
          const isSel = a.code === selectedCode;
          return '<div>' +
            '<div class="coa-node' + (isSel ? ' selected' : '') + (a.active === false ? ' disabled' : '') + '" data-sel-acc="' + a.code + '">' +
              '<div style="display:flex;align-items:center;gap:6px;min-width:0;">' +
                (hasKids ? '<span class="coa-tog" data-tog-acc="' + a.code + '">' + (isExp ? '▾' : '▸') + '</span>' : '<span style="width:20px;"></span>') +
                '<span>' + (hasKids || a.isGroup ? '📁' : '📄') + '</span>' +
                '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + KX.esc(a.name) + '</span>' +
              '</div>' +
              '<small class="mono text-muted">' + KX.esc(a.code) + '</small>' +
            '</div>' +
            (hasKids && isExp ? '<div class="coa-children">' + buildBranch(a.code) + '</div>' : '') +
          '</div>';
        }).join('');
      }

      host.innerHTML = buildBranch('');
      bindTreeClicks();
    }

    function bindTreeClicks() {
      const host = document.getElementById('coaTreeHost');
      host.querySelectorAll('[data-tog-acc]').forEach(function (t) {
        t.onclick = function (e) {
          e.stopPropagation();
          const c = t.getAttribute('data-tog-acc');
          expandedSet[c] = !expandedSet[c];
          renderTree();
        };
      });
      host.querySelectorAll('[data-sel-acc]').forEach(function (row) {
        row.onclick = function () {
          selectedCode = row.getAttribute('data-sel-acc');
          expandedSet[selectedCode] = true;
          renderAll();
        };
      });
    }

    function renderStage() {
      const stage = document.getElementById('coaMainStage');
      const curAcc = selectedCode ? accounts.find(function (a) { return a.code === selectedCode; }) : null;
      const children = selectedCode
        ? accounts.filter(function (a) { return a.parent === selectedCode; })
        : accounts.filter(function (a) { return !a.parent || !accounts.some(function (p) { return p.code === a.parent; }); });

      const isLeaf = curAcc && children.length === 0 && !curAcc.isGroup;
      const totalStageBal = curAcc ? computeSubtreeBalance(curAcc.code) : KX.sum(children.map(function (c) { return computeSubtreeBalance(c.code); }));
      const natureLabel = curAcc ? (Acc.isDebitNormal(curAcc.type) ? 'مدين' : 'دائن') : 'إجمالي الدليل';

      const topBarHtml =
        '<div class="card" style="padding:14px 18px;margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">' +
          '<div style="display:flex;align-items:center;gap:12px;">' +
            (isLeaf
              ? '<button type="button" class="btn btn-green" id="stageAddJe">+ أضف قيد</button>'
              : '<button type="button" class="btn btn-green" id="stageAddAcc">+ أضف حساب</button>') +
            '<div style="padding:6px 14px;background:#f8fafc;border:1px solid var(--border);border-radius:10px;">' +
              '<div class="num" style="font-size:1.05rem;font-weight:900;">' + KX.money(totalStageBal) + '</div>' +
              '<div class="form-hint">' + natureLabel + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="text-align:end;">' +
            '<h3 style="font-size:1.1rem;font-weight:900;">' + KX.esc(curAcc ? curAcc.name : 'دليل الحسابات الرئيسي') + (curAcc ? ' <small class="mono text-primary">#' + KX.esc(curAcc.code) + '</small>' : '') + '</h3>' +
            '<div class="form-hint">' + (curAcc ? (curAcc.type + (curAcc.active === false ? ' • موقوف' : '')) : 'الأقسام الرئيسية للشجرة المحاسبية') + '</div>' +
          '</div>' +
        '</div>';

      if (isLeaf) {
        const moves = [];
        let running = 0;
        const isDrNorm = Acc.isDebitNormal(curAcc.type);
        const sortedJe = journal.slice().sort(function (a, b) { return (a.date + a.createdAt).localeCompare(b.date + b.createdAt); });

        sortedJe.forEach(function (j) {
          (j.lines || []).forEach(function (ln) {
            if (ln.code === curAcc.code) {
              const before = running;
              const dr = Number(ln.debit || 0);
              const cr = Number(ln.credit || 0);
              running = KX.round2(running + (isDrNorm ? (dr - cr) : (cr - dr)));
              moves.push({ id: j.id, date: j.date, no: j.no, memo: ln.memo || j.memo, debit: dr, credit: cr, before: before, after: running });
            }
          });
        });

        stage.innerHTML = topBarHtml +
          '<div class="card" style="padding:0;overflow:hidden;">' +
            UI.table({
              columns: [
                { label: 'المستند', fmt: function (r) { return '<b>' + KX.esc(r.no) + '</b> <small class="text-muted">(' + KX.dateAr(r.date) + ')</small><div class="form-hint">' + KX.esc(r.memo || '—') + '</div>'; } },
                { label: 'مدين', cls: 'num', fmt: function (r) { return r.debit ? ('<b>' + KX.fmt(r.debit) + '</b>') : '—'; } },
                { label: 'دائن', cls: 'num', fmt: function (r) { return r.credit ? ('<b>' + KX.fmt(r.credit) + '</b>') : '—'; } },
                { label: 'الرصيد بعد', cls: 'num', fmt: function (r) { return '<b>' + KX.money(r.after) + '</b>'; } },
                { label: 'الرصيد قبل', cls: 'num', fmt: function (r) { return '<span class="text-muted">' + KX.money(r.before) + '</span>'; } }
              ],
              rows: moves.slice().reverse(),
              emptyMsg: 'لا توجد قيود مسجلة على هذا الحساب بعد — اضغط «+ أضف قيد»',
              onRow: function (r) { KX.App.navigate('journal_detail', r.id); }
            }) +
          '</div>';

        document.getElementById('stageAddJe').onclick = function () { KX.App.navigate('new_journal'); };
        return;
      }

      const listHtml = children.map(function (c, idx) {
        const cBal = computeSubtreeBalance(c.code);
        const cNat = Acc.isDebitNormal(c.type) ? 'مدين' : 'دائن';
        const hasKids = accounts.some(function (x) { return x.parent === c.code; });
        return '<div class="coa-child-row" data-drill-code="' + c.code + '">' +
          '<div style="display:flex;align-items:center;gap:12px;">' +
            '<div style="position:relative;" onclick="event.stopPropagation();">' +
              '<button type="button" class="btn btn-outline btn-sm" data-c-menu="' + idx + '" style="padding:3px 9px;">•••</button>' +
              '<div class="kx-user-menu" id="coaChildDD_' + idx + '" style="width:185px;inset-inline-start:0;top:calc(100% + 4px);">' +
                '<button type="button" data-c-act="open" data-code="' + c.code + '">👁️ عرض</button>' +
                '<button type="button" data-c-act="edit" data-code="' + c.code + '">✏️ تعديل</button>' +
                '<button type="button" data-c-act="sub" data-code="' + c.code + '">➕ إضافة فرعي</button>' +
                '<button type="button" data-c-act="toggle" data-code="' + c.code + '">' + (c.active === false ? '▶️ تفعيل' : '⏸️ إيقاف') + '</button>' +
                '<hr class="kx-dd-sep">' +
                '<button type="button" class="danger" data-c-act="del" data-code="' + c.code + '">🗑️ حذف</button>' +
              '</div>' +
            '</div>' +
            '<div>' +
              '<div class="num" style="font-weight:900;font-size:.95rem;">' + KX.fmt(cBal) + '</div>' +
              '<div class="form-hint">' + cNat + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:12px;text-align:end;">' +
            '<div>' +
              '<div style="font-weight:800;font-size:.95rem;">' + KX.esc(c.name) + '</div>' +
              '<div class="form-hint mono">#' + KX.esc(c.code) + '</div>' +
            '</div>' +
            '<div style="width:36px;height:36px;border-radius:9px;background:#1e3a8a;color:#fff;display:flex;align-items:center;justify-content:center;font-size:1.1rem;">' + (hasKids || c.isGroup ? '📁' : '📄') + '</div>' +
          '</div>' +
        '</div>';
      }).join('') || '<div class="table-empty">لا توجد حسابات فرعية — اضغط «+ أضف حساب»</div>';

      stage.innerHTML = topBarHtml + '<div class="card" style="padding:0;overflow:visible;">' + listHtml + '</div>';

      document.getElementById('stageAddAcc').onclick = function () {
        openAccountModal(curAcc ? 'sub' : 'main', curAcc);
      };

      stage.querySelectorAll('[data-drill-code]').forEach(function (row) {
        row.onclick = function () {
          selectedCode = row.getAttribute('data-drill-code');
          expandedSet[selectedCode] = true;
          renderAll();
        };
      });

      stage.querySelectorAll('[data-c-menu]').forEach(function (btn) {
        btn.onclick = function (e) {
          e.stopPropagation();
          const ddId = 'coaChildDD_' + btn.getAttribute('data-c-menu');
          stage.querySelectorAll('.kx-user-menu').forEach(function (m) { if (m.id !== ddId) m.classList.remove('open'); });
          document.getElementById(ddId).classList.toggle('open');
        };
      });

      stage.querySelectorAll('[data-c-act]').forEach(function (btn) {
        btn.onclick = async function (e) {
          e.stopPropagation();
          const act = btn.getAttribute('data-c-act');
          const code = btn.getAttribute('data-code');
          const target = accounts.find(function (a) { return a.code === code; });
          if (!target) return;

          if (act === 'open') { selectedCode = code; expandedSet[code] = true; renderAll(); }
          if (act === 'edit') { openAccountModal('edit', target); }
          if (act === 'sub') { openAccountModal('sub', target); }
          if (act === 'toggle') {
            target.active = (target.active === false);
            await KX.DB.put('accounts', target);
            accounts = (await KX.DB.all('accounts')).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
            renderAll();
          }
          if (act === 'del') {
            if (accounts.some(function (x) { return x.parent === code; })) return UI.toast('احذف الحسابات الفرعية أولاً', 'error');
            if (usedCodes[code]) return UI.toast('الحساب عليه قيود محاسبية — أوقفه بدلاً من الحذف', 'error');
            if (!(await UI.confirm('حذف الحساب نهائياً؟', { danger: true }))) return;
            await KX.DB.del('accounts', code);
            accounts = (await KX.DB.all('accounts')).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
            renderAll();
          }
        };
      });
    }

    function renderAll() {
      renderBreadcrumbs();
      renderTree();
      renderStage();
    }

    document.getElementById('coaQ').oninput = renderTree;
    document.getElementById('coaExpandAll').onclick = function () {
      accounts.forEach(function (a) { expandedSet[a.code] = true; });
      renderTree();
    };
    document.getElementById('coaCollapseAll').onclick = function () {
      Object.keys(expandedSet).forEach(function (k) { delete expandedSet[k]; });
      renderTree();
    };

    renderAll();
  };

  /* ============================================================
     General Journal & New/Edit Manual Journal Entry (#/new_journal)
     ============================================================ */
  PAGES.journal = async function (root) {
    const rows = (await KX.DB.all('journal')).sort(function (a, b) {
      return (b.date + b.createdAt).localeCompare(a.date + a.createdAt);
    });

    root.appendChild(UI.pageHeader(
      'دفتر اليومية العامة',
      '📒',
      'جميع القيود الآلية واليدوية المتوازنة — عرض، تعديل القيود اليدوية، أو إنشاء قيد عكسي',
      '<div class="flex-row" style="gap:8px;">' +
        '<button class="btn btn-primary" id="jrNew">➕ قيد يومية جديد</button>' +
        UI.analyticsBtnHtml('jrAnalyticsBtn') +
      '</div>'
    ));

    document.getElementById('jrAnalyticsBtn').onclick = function () {
      UI.openAnalytics({
        title: 'دفتر اليومية العامة',
        getDataset: function (days) {
          const now = Date.now();
          const curStart = new Date(now - days * 86400000).toISOString().slice(0, 10);
          let curTot = 0, curCnt = 0;
          const bySource = {};

          rows.forEach(function (r) {
            if (r.date >= curStart && !r.reversed) {
              const dSum = KX.sum((r.lines || []).map(function (l) { return l.debit; }));
              curTot += dSum;
              curCnt++;
              const srcLbl = Acc.SOURCES[r.source] || r.source || 'يدوي';
              bySource[srcLbl] = (bySource[srcLbl] || 0) + dSum;
            }
          });

          return {
            kpis: [
              { label: 'إجمالي الحركة المالية بالفترة', val: curTot, prev: 0, color: 'c-cyan' },
              { label: 'عدد القيود المرحّلة', val: curCnt, prev: 0, color: 'c-green' }
            ],
            trendTitle: 'حجم القيود حسب المصدر',
            trendLabels: Object.keys(bySource).length ? Object.keys(bySource) : ['لا توجد قيود'],
            trendSeries: [{ label: 'القيمة', color: '#2563eb', data: Object.keys(bySource).length ? Object.values(bySource) : [0] }],
            breakdownTitle: 'التوزيع حسب مصدر القيد',
            breakdownItems: Object.keys(bySource).map(function (k) { return { label: k, val: bySource[k] }; }),
            sourceTitle: 'أكبر مصادر القيود',
            sourceItems: Object.keys(bySource).map(function (k) { return { label: k, val: bySource[k] }; }),
            donutTitle: 'نسبة مصادر القيود',
            donutItems: Object.keys(bySource).map(function (k, idx) {
              return { label: k, value: bySource[k], color: UI.chart.PALETTE[idx % UI.chart.PALETTE.length] };
            })
          };
        }
      });
    };

    let curPage = 1;
    const pageSize = 20;
    let fState = { q: '', source: '', fromDate: '', toDate: '' };

    const fb = UI.filterBar({
      searchPlaceholder: 'بحث برقم القيد أو المرجع أو البيان…',
      expanded: false,
      filters: [
        {
          name: 'source', label: 'مصدر القيد', type: 'select',
          options: [{ value: '', label: 'جميع المصادر' }].concat(Object.keys(Acc.SOURCES).map(function (k) {
            return { value: k, label: Acc.SOURCES[k] };
          }))
        },
        { name: 'fromDate', label: 'من تاريخ', type: 'date' },
        { name: 'toDate', label: 'إلى تاريخ', type: 'date' }
      ],
      onFilter: function (st) { fState = st; curPage = 1; render(); },
      onReset: function (st) { fState = st; curPage = 1; render(); }
    });
    root.appendChild(fb.el);

    const card = UI.el('<div class="card"><div id="jrTable"></div><div id="jrPager"></div></div>');
    root.appendChild(card);

    function render() {
      const filtered = rows.filter(function (r) {
        if (fState.source && r.source !== fState.source) return false;
        if (fState.fromDate && r.date < fState.fromDate) return false;
        if (fState.toDate && r.date > fState.toDate) return false;
        if (fState.q) {
          const hay = [r.no, r.ref, r.memo, (r.lines || []).map(function (l) { return l.code + ' ' + l.name; }).join(' ')].join(' ').toLowerCase();
          if (hay.indexOf(fState.q) === -1) return false;
        }
        return true;
      });

      const slice = filtered.slice((curPage - 1) * pageSize, curPage * pageSize);

      document.getElementById('jrTable').innerHTML = UI.table({
        columns: [
          { label: 'رقم القيد', key: 'no', fmt: function (v, r) { return '<b class="mono">' + KX.esc(v) + '</b>' + (r.reversed ? ' <span class="badge red">معكوس</span>' : ''); } },
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'المصدر', key: 'source', fmt: function (v) { return UI.badge(Acc.SOURCES[v] || v || 'يدوي', 'blue'); } },
          { label: 'المرجع', key: 'ref', fmt: function (v) { return '<span class="mono">' + KX.esc(v || '—') + '</span>'; } },
          { label: 'البيان', key: 'memo', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'الإجمالي', fmt: function (v, r) { return '<b>' + KX.money(KX.sum((r.lines || []).map(function (l) { return l.debit; }))) + '</b>'; }, cls: 'num' },
          {
            label: 'الإجراءات',
            cls: 'num',
            actions: function (r) {
              const acts = [
                { icon: '👁️', label: 'عرض سطور القيد', onClick: function () { KX.App.navigate('journal_detail', r.id); } }
              ];
              if (!r.reversed && r.source === 'manual') {
                acts.push({
                  icon: '✏️',
                  label: 'تعديل القيد اليدوي',
                  onClick: function () { KX.App.navigate('new_journal', r.id); }
                });
              }
              if (!r.reversed) {
                acts.push({
                  icon: '↩️',
                  label: 'إنشاء قيد عكسي',
                  danger: true,
                  onClick: async function () {
                    const ok = await UI.confirm('إنشاء قيد عكسي لإلغاء أثر القيد ' + r.no + '؟', { danger: true });
                    if (!ok) return;
                    try {
                      await Acc.reverse(r.id);
                      UI.toast('✅ تم إنشاء القيد العكسي بنجاح', 'success');
                      KX.App.navigate('journal');
                    } catch (e) { UI.toast(e.message, 'error'); }
                  }
                });
              }
              return acts;
            }
          }
        ],
        rows: slice,
        emptyMsg: 'لا توجد قيود مطابقة',
        onRow: function (r) { KX.App.navigate('journal_detail', r.id); }
      });

      const ph = document.getElementById('jrPager');
      ph.innerHTML = '';
      ph.appendChild(UI.pagination({ total: filtered.length, pageSize: pageSize, page: curPage, onPage: function (p) { curPage = p; render(); } }));
    }

    render();
    document.getElementById('jrNew').onclick = function () { KX.App.navigate('new_journal'); };
  };

  PAGES.new_journal = async function (root, editId) {
    const accounts = (await KX.DB.all('accounts')).filter(function (a) { return a.active !== false; }).sort(function (a, b) {
      return String(a.code).localeCompare(String(b.code));
    });
    const existing = editId ? await KX.DB.get('journal', editId) : null;

    root.appendChild(UI.pageHeader(
      existing ? ('تعديل قيد يومية يدوي: ' + existing.no) : 'إنشاء قيد يومية يدوي',
      '✍️',
      'أدخل سطور المدين والدائن — لا يُحفظ القيد إلا إذا كان متوازناً 100%',
      '<button type="button" class="btn btn-outline btn-sm" id="njBack">↩ رجوع لدفتر اليومية</button>'
    ));
    document.getElementById('njBack').onclick = function () { KX.App.navigate('journal'); };

    const lines = existing && Array.isArray(existing.lines) && existing.lines.length >= 2
      ? existing.lines.map(function (l) { return { code: l.code, debit: l.debit || 0, credit: l.credit || 0, memo: l.memo || '' }; })
      : [{ code: '1101', debit: 0, credit: 0, memo: '' }, { code: '4101', debit: 0, credit: 0, memo: '' }];

    const card = UI.el(
      '<div class="card">' +
        '<div class="form-grid" style="margin-bottom:14px;">' +
          '<div class="form-group"><label>تاريخ القيد *</label><input type="date" class="form-control" id="njDate" value="' + (existing ? existing.date : KX.today()) + '"></div>' +
          '<div class="form-group"><label>رقم المرجع</label><input class="form-control" id="njRef" value="' + KX.esc(existing ? (existing.ref || '') : '') + '" placeholder="مثال: REF-101"></div>' +
          '<div class="form-group" style="grid-column:1/-1;"><label>بيان القيد *</label><input class="form-control" id="njMemo" value="' + KX.esc(existing ? (existing.memo || '') : '') + '" placeholder="شرح القيد المحاسبي"></div>' +
        '</div>' +
        '<div id="njLinesHost"></div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;flex-wrap:wrap;gap:10px;">' +
          '<button type="button" class="btn btn-outline btn-sm" id="njAddLine">➕ إضافة سطر</button>' +
          '<div id="njTotals" style="font-weight:900;font-size:.95rem;"></div>' +
          '<button type="button" class="btn btn-green" id="njSave">💾 ' + (existing ? 'حفظ تعديلات القيد' : 'ترحيل القيد') + '</button>' +
        '</div>' +
      '</div>'
    );
    root.appendChild(card);

    function accOpts(selCode) {
      return accounts.map(function (a) {
        return '<option value="' + KX.esc(a.code) + '"' + (a.code === selCode ? ' selected' : '') + '>' + KX.esc(a.code + ' — ' + a.name) + '</option>';
      }).join('');
    }

    function renderLines() {
      const host = document.getElementById('njLinesHost');
      host.innerHTML =
        '<div class="table-wrap"><table class="kx-table"><thead><tr><th>الحساب</th><th>البيان الفرعي</th><th>مدين</th><th>دائن</th><th></th></tr></thead><tbody>' +
        lines.map(function (l, i) {
          return '<tr>' +
            '<td><select class="form-control" data-acc="' + i + '">' + accOpts(l.code) + '</select></td>' +
            '<td><input class="form-control" data-memo="' + i + '" value="' + KX.esc(l.memo || '') + '"></td>' +
            '<td><input type="number" class="form-control num" data-dr="' + i + '" value="' + (l.debit || '') + '" min="0" step="0.01"></td>' +
            '<td><input type="number" class="form-control num" data-cr="' + i + '" value="' + (l.credit || '') + '" min="0" step="0.01"></td>' +
            '<td>' + (lines.length > 2 ? '<button type="button" class="btn btn-danger-soft btn-sm" data-del="' + i + '">✕</button>' : '') + '</td>' +
          '</tr>';
        }).join('') +
        '</tbody></table></div>';

      host.querySelectorAll('[data-acc]').forEach(function (s) {
        s.onchange = function () { lines[Number(s.getAttribute('data-acc'))].code = s.value; };
      });
      host.querySelectorAll('[data-memo]').forEach(function (inp) {
        inp.oninput = function () { lines[Number(inp.getAttribute('data-memo'))].memo = inp.value; };
      });
      host.querySelectorAll('[data-dr]').forEach(function (inp) {
        inp.oninput = function () {
          const idx = Number(inp.getAttribute('data-dr'));
          lines[idx].debit = Number(inp.value || 0);
          if (lines[idx].debit > 0) { lines[idx].credit = 0; const crEl = host.querySelector('[data-cr="' + idx + '"]'); if (crEl) crEl.value = ''; }
          updateTotals();
        };
      });
      host.querySelectorAll('[data-cr]').forEach(function (inp) {
        inp.oninput = function () {
          const idx = Number(inp.getAttribute('data-cr'));
          lines[idx].credit = Number(inp.value || 0);
          if (lines[idx].credit > 0) { lines[idx].debit = 0; const drEl = host.querySelector('[data-dr="' + idx + '"]'); if (drEl) drEl.value = ''; }
          updateTotals();
        };
      });
      host.querySelectorAll('[data-del]').forEach(function (btn) {
        btn.onclick = function () { lines.splice(Number(btn.getAttribute('data-del')), 1); renderLines(); };
      });
      updateTotals();
    }

    function updateTotals() {
      const d = KX.sum(lines.map(function (l) { return l.debit; }));
      const c = KX.sum(lines.map(function (l) { return l.credit; }));
      const diff = KX.round2(d - c);
      document.getElementById('njTotals').innerHTML =
        'إجمالي المدين: <span style="color:var(--green);">' + KX.money(d) + '</span> &nbsp;|&nbsp; ' +
        'إجمالي الدائن: <span style="color:var(--amber);">' + KX.money(c) + '</span> &nbsp;|&nbsp; ' +
        (Math.abs(diff) < 0.01 ? '<span class="badge green">✅ متوازن</span>' : '<span class="badge red">الفرق: ' + KX.fmt(Math.abs(diff)) + '</span>');
    }

    renderLines();
    document.getElementById('njAddLine').onclick = function () {
      lines.push({ code: accounts[0] ? accounts[0].code : '1101', debit: 0, credit: 0, memo: '' });
      renderLines();
    };

    document.getElementById('njSave').onclick = async function () {
      const date = document.getElementById('njDate').value || KX.today();
      const ref = document.getElementById('njRef').value.trim();
      const memo = document.getElementById('njMemo').value.trim();
      if (!memo) return UI.toast('أدخل بيان القيد أولاً', 'warn');

      try {
        if (existing) {
          if (KX.SettingsEngine && (await KX.SettingsEngine.isDateLocked(date))) {
            throw new Error('⛔ الفترة المحاسبية مغلقة حتى تاريخ الإقفال المحدد.');
          }
          let totD = 0, totC = 0;
          const clean = [];
          for (const l of lines) {
            const d = KX.round2(l.debit || 0), c = KX.round2(l.credit || 0);
            if (d === 0 && c === 0) continue;
            const acc = await KX.DB.get('accounts', l.code);
            if (!acc) throw new Error('الحساب غير موجود: ' + l.code);
            totD = KX.round2(totD + d);
            totC = KX.round2(totC + c);
            clean.push({ code: acc.code, name: acc.name, debit: d, credit: c, memo: l.memo || '' });
          }
          if (clean.length < 2 || Math.abs(totD - totC) > 0.009) throw new Error('القيد غير متوازن');
          existing.date = date;
          existing.ref = ref;
          existing.memo = memo;
          existing.lines = clean;
          await KX.DB.put('journal', existing);
          await KX.DB.audit('journal_edit', 'تعديل القيد اليدوي ' + existing.no);
          UI.toast('✅ تم حفظ تعديلات القيد ' + existing.no, 'success');
          KX.App.navigate('journal_detail', existing.id);
        } else {
          const entry = await Acc.post({ date: date, ref: ref, memo: memo, source: 'manual', lines: lines });
          await KX.DB.audit('journal_create', 'قيد يدوي ' + entry.no);
          UI.toast('✅ تم ترحيل القيد ' + entry.no, 'success');
          KX.App.navigate('journal_detail', entry.id);
        }
      } catch (e) {
        UI.toast(e.message, 'error');
      }
    };
  };
})();
