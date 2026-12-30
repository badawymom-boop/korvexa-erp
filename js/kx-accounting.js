/* ============================================================================
   Korvexa Cloud ERP v25.0 — Interactive Daftra-Style Chart of Accounts Tree,
   Split-Screen Account Inspector, Full Main/Sub CRUD & Editable Journals
   Full Replacement (Part 1 of 2):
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
     PAGE: Interactive Daftra-Style Chart of Accounts Tree
     ============================================================ */
  PAGES.coa = async function (root) {
    let accounts = (await KX.DB.all('accounts')).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
    const journal = await KX.DB.all('journal');
    const bal = await Acc.computeBalances();

    const usedCodes = {};
    journal.forEach(function (j) {
      (j.lines || []).forEach(function (l) { usedCodes[l.code] = (usedCodes[l.code] || 0) + 1; });
    });

    /* Inject Clean Tree Styles */
    if (!document.getElementById('kxCoaTreeCss')) {
      const st = document.createElement('style');
      st.id = 'kxCoaTreeCss';
      st.textContent =
        '.coa-split{display:grid;grid-template-columns:1.25fr 1fr;gap:16px;align-items:start}' +
        '@media(max-width:980px){.coa-split{grid-template-columns:1fr}}' +
        '.coa-node{display:flex;align-items:center;justify-content:space-between;padding:9px 12px;border-radius:10px;border:1px solid transparent;cursor:pointer;transition:all .15s ease;margin-bottom:3px}' +
        '.coa-node:hover{background:var(--primary-50)}' +
        '.coa-node.selected{background:rgba(37,99,235,.1);border-color:var(--primary)}' +
        '.coa-node.disabled{opacity:.55}' +
        '.coa-tog{width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;border-radius:6px;background:rgba(148,163,184,.16);font-size:.75rem;font-weight:900;flex-shrink:0}' +
        '.coa-children{margin-inline-start:22px;padding-inline-start:10px;border-inline-start:1.5px dashed var(--border)}';
      document.head.appendChild(st);
    }

    root.appendChild(UI.pageHeader(
      'دليل الحسابات (الشجرة المحاسبية)',
      '🌳',
      'استعراض شجري تفاعلي للحسابات الرئيسية والفرعية — إضافة، تعديل، تعطيل، إعادة تفعيل، وحذف',
      '<div class="flex-row" style="gap:8px;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn-outline btn-sm" id="coaExpandAll">📂 فتح الكل</button>' +
        '<button type="button" class="btn btn-outline btn-sm" id="coaCollapseAll">📁 طي الكل</button>' +
        '<button type="button" class="btn btn-green" id="coaAddMain">➕ حساب رئيسي</button>' +
        '<button type="button" class="btn btn-primary" id="coaAddSub">➕ حساب فرعي</button>' +
      '</div>'
    ));

    const expandedSet = {};
    accounts.forEach(function (a) { if (!a.parent || a.code.length <= 2) expandedSet[a.code] = true; });
    let selectedCode = accounts[0] ? accounts[0].code : null;

    const toolbar = UI.el(
      '<div class="card" style="padding:12px 16px;margin-bottom:14px;">' +
        '<div class="filters" style="margin:0;">' +
          '<div class="form-group" style="flex:1;min-width:220px;"><input class="form-control" id="coaQ" placeholder="🔍 ابحث بالكود أو اسم الحساب داخل الشجرة…"></div>' +
          '<div class="form-group"><select class="form-control" id="coaType"><option value="">جميع التصنيفات</option>' +
            Acc.TYPES.map(function (t) { return '<option value="' + t + '">' + t + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="form-group"><select class="form-control" id="coaStatus"><option value="">جميع الحالات</option><option value="active">نشط ويعمل</option><option value="disabled">موقوف / معطّل</option></select></div>' +
        '</div>' +
      '</div>'
    );
    root.appendChild(toolbar);

    const splitWrap = UI.el(
      '<div class="coa-split">' +
        '<div class="card" style="max-height:76vh;overflow-y:auto;"><div class="card-title">🌳 شجرة دليل الحسابات</div><div id="coaTreeHost"></div></div>' +
        '<div class="card" id="coaInspectorHost" style="position:sticky;top:16px;"></div>' +
      '</div>'
    );
    root.appendChild(splitWrap);

    function suggestChildCode(parentCode) {
      const siblings = accounts.filter(function (a) { return a.parent === parentCode; });
      const next = siblings.length + 1;
      return parentCode + String(next).padStart(parentCode.length <= 2 ? 2 : 2, '0');
    }

    async function openAccountModal(mode, targetAcc) {
      const isEdit = mode === 'edit';
      const isMain = mode === 'main' || (isEdit && !targetAcc.parent);
      const parents = accounts.filter(function (a) { return !targetAcc || a.code !== targetAcc.code; });
      const defaultParent = isEdit ? (targetAcc.parent || '') : (targetAcc ? targetAcc.code : (parents[0] ? parents[0].code : ''));
      const defaultCode = isEdit ? targetAcc.code : (isMain ? String((accounts.filter(function (a) { return !a.parent; }).length + 1)) : suggestChildCode(defaultParent));

      await UI.formModal({
        title: isEdit ? ('✏️ تعديل حساب: ' + targetAcc.name) : (isMain ? '📁 إضافة حساب رئيسي جديد' : '📄 إضافة حساب فرعي جديد'),
        fields: [
          isMain
            ? { name: 'type', label: 'طبيعة / تصنيف الحساب الرئيسي *', type: 'select', required: true, value: isEdit ? targetAcc.type : 'أصول', options: Acc.TYPES.map(function (t) { return { value: t, label: t }; }) }
            : {
                name: 'parent',
                label: 'الحساب الأب (الرئيسي / الأعلى) *',
                type: 'select',
                required: true,
                value: defaultParent,
                options: parents.map(function (p) { return { value: p.code, label: p.code + ' — ' + p.name + ' (' + p.type + ')' }; })
              },
          { name: 'code', label: 'رقم / كود الحساب *', type: 'text', required: true, value: defaultCode },
          { name: 'name', label: 'اسم الحساب *', type: 'text', required: true, value: isEdit ? targetAcc.name : '' },
          { name: 'isGroup', label: 'حساب رئيسي تجميعي (يتفرع منه حسابات أخرى)', type: 'checkbox', value: isEdit ? !!targetAcc.isGroup : isMain },
          { name: 'note', label: 'وصف / ملاحظات', type: 'text', value: isEdit ? (targetAcc.note || '') : '' }
        ],
        submitLabel: isEdit ? '💾 حفظ التعديلات' : '✅ إضافة للشجرة',
        onSubmit: async function (v) {
          const code = String(v.code || '').trim();
          const name = String(v.name || '').trim();
          if (!code || !name) throw new Error('يرجى إدخال كود واسم الحساب');

          if (!isEdit && accounts.some(function (a) { return a.code === code; })) {
            throw new Error('كود الحساب (' + code + ') موجود بالفعل');
          }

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
            if (usedCodes[targetAcc.code]) throw new Error('لا يمكن تغيير كود حساب عليه قيود محاسبية');
            await KX.DB.del('accounts', targetAcc.code);
          }

          const rec = Object.assign({}, targetAcc || {}, {
            code: code,
            name: name,
            type: type || 'أصول',
            parent: parent,
            isGroup: !!v.isGroup,
            note: v.note || '',
            active: targetAcc ? (targetAcc.active !== false) : true,
            system: false,
            createdAt: (targetAcc && targetAcc.createdAt) || KX.now()
          });

          await KX.DB.put('accounts', rec);
          await KX.DB.audit(isEdit ? 'coa_edit' : 'coa_add', (isEdit ? 'تعديل حساب: ' : 'إضافة حساب: ') + code + ' — ' + name);
          UI.toast(isEdit ? '✅ تم تحديث الحساب بنجاح' : '✅ تمت إضافة الحساب إلى الشجرة', 'success');
          accounts = (await KX.DB.all('accounts')).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
          selectedCode = code;
          renderTree();
          renderInspector();
        }
      });
    }

    function computeSubtreeBalance(accCode) {
      const direct = (bal[accCode] && bal[accCode].net) || 0;
      const children = accounts.filter(function (a) { return a.parent === accCode; });
      if (!children.length) return direct;
      return KX.round2(direct + KX.sum(children.map(function (c) { return computeSubtreeBalance(c.code); })));
    }

    function renderTree() {
      const q = document.getElementById('coaQ').value.trim().toLowerCase();
      const fType = document.getElementById('coaType').value;
      const fStatus = document.getElementById('coaStatus').value;
      const host = document.getElementById('coaTreeHost');

      const filtered = accounts.filter(function (a) {
        if (fType && a.type !== fType) return false;
        if (fStatus === 'active' && a.active === false) return false;
        if (fStatus === 'disabled' && a.active !== false) return false;
        if (q && !(a.code + ' ' + a.name).toLowerCase().includes(q)) return false;
        return true;
      });

      if (q || fType || fStatus) {
        host.innerHTML = filtered.map(function (a) {
          const isSel = a.code === selectedCode;
          const isDis = a.active === false;
          const totalBal = computeSubtreeBalance(a.code);
          return '<div class="coa-node' + (isSel ? ' selected' : '') + (isDis ? ' disabled' : '') + '" data-sel-acc="' + a.code + '">' +
            '<div style="display:flex;align-items:center;gap:8px;">' +
              '<span>' + (a.isGroup ? '📁' : '📄') + '</span>' +
              '<b class="mono" style="color:var(--primary);">' + KX.esc(a.code) + '</b>' +
              '<span>' + KX.esc(a.name) + '</span>' +
              (isDis ? '<span class="badge red" style="font-size:.66rem;">موقوف</span>' : '') +
            '</div>' +
            '<b class="num" style="font-size:.85rem;">' + KX.fmt(totalBal) + '</b>' +
          '</div>';
        }).join('') || '<div class="table-empty">لا توجد حسابات مطابقة</div>';
        bindNodeEvents();
        return;
      }

      function buildBranch(parentCode) {
        const nodes = accounts.filter(function (a) {
          return parentCode ? a.parent === parentCode : (!a.parent || !accounts.some(function (p) { return p.code === a.parent; }));
        });
        if (!nodes.length) return '';

        return nodes.map(function (a) {
          const children = accounts.filter(function (c) { return c.parent === a.code; });
          const hasKids = children.length > 0;
          const isExp = !!expandedSet[a.code];
          const isSel = a.code === selectedCode;
          const isDis = a.active === false;
          const totalBal = computeSubtreeBalance(a.code);

          return '<div>' +
            '<div class="coa-node' + (isSel ? ' selected' : '') + (isDis ? ' disabled' : '') + '" data-sel-acc="' + a.code + '">' +
              '<div style="display:flex;align-items:center;gap:7px;min-width:0;">' +
                (hasKids
                  ? '<span class="coa-tog" data-tog-acc="' + a.code + '">' + (isExp ? '▾' : '▸') + '</span>'
                  : '<span style="width:22px;display:inline-block;"></span>') +
                '<span>' + (hasKids || a.isGroup ? '📁' : '📄') + '</span>' +
                '<b class="mono" style="color:var(--primary);font-size:.84rem;">' + KX.esc(a.code) + '</b>' +
                '<span style="font-weight:' + (hasKids || a.isGroup ? '800' : '600') + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + KX.esc(a.name) + '</span>' +
                (isDis ? '<span class="badge red" style="font-size:.66rem;">موقوف</span>' : '') +
              '</div>' +
              '<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">' +
                '<b class="num" style="font-size:.84rem;">' + KX.fmt(totalBal) + '</b>' +
                '<button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px;font-size:.72rem;" data-quick-sub="' + a.code + '" title="إضافة حساب فرعي تحته">+</button>' +
              '</div>' +
            '</div>' +
            (hasKids && isExp ? '<div class="coa-children">' + buildBranch(a.code) + '</div>' : '') +
          '</div>';
        }).join('');
      }

      host.innerHTML = buildBranch('');
      bindNodeEvents();
    }

    function bindNodeEvents() {
      const host = document.getElementById('coaTreeHost');
      host.querySelectorAll('[data-tog-acc]').forEach(function (t) {
        t.onclick = function (e) {
          e.stopPropagation();
          const c = t.getAttribute('data-tog-acc');
          expandedSet[c] = !expandedSet[c];
          renderTree();
        };
      });
      host.querySelectorAll('[data-quick-sub]').forEach(function (b) {
        b.onclick = function (e) {
          e.stopPropagation();
          const c = b.getAttribute('data-quick-sub');
          const accObj = accounts.find(function (a) { return a.code === c; });
          if (accObj) openAccountModal('sub', accObj);
        };
      });
      host.querySelectorAll('[data-sel-acc]').forEach(function (row) {
        row.onclick = function () {
          selectedCode = row.getAttribute('data-sel-acc');
          renderTree();
          renderInspector();
        };
      });
    }

    function renderInspector() {
      const pane = document.getElementById('coaInspectorHost');
      const r = accounts.find(function (a) { return a.code === selectedCode; }) || accounts[0];
      if (!r) {
        pane.innerHTML = '<div class="table-empty">اختر حساباً من الشجرة لعرض تفاصيله</div>';
        return;
      }
      const isActive = r.active !== false;
      const hasChildren = accounts.some(function (c) { return c.parent === r.code; });
      const hasEntries = !!usedCodes[r.code];
      const b = bal[r.code] || { debit: 0, credit: 0, net: 0 };
      const subtreeBal = computeSubtreeBalance(r.code);
      const parentObj = r.parent ? accounts.find(function (a) { return a.code === r.parent; }) : null;

      const recentMoves = [];
      journal.forEach(function (j) {
        (j.lines || []).forEach(function (ln) {
          if (ln.code === r.code) recentMoves.push({ id: j.id, date: j.date, no: j.no, memo: j.memo, debit: ln.debit || 0, credit: ln.credit || 0 });
        });
      });

      pane.innerHTML =
        '<div class="card-title">' +
          '<span>' + (hasChildren || r.isGroup ? '📁' : '📄') + ' ' + KX.esc(r.name) + '</span>' +
          (isActive ? UI.badge('نشط ويعمل', 'green') : UI.badge('موقوف / معطّل', 'red')) +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;background:var(--primary-50);padding:12px;border-radius:12px;margin-bottom:14px;font-size:.86rem;">' +
          '<div><span class="form-hint">كود الحساب</span><div><b class="mono" style="color:var(--primary);">' + KX.esc(r.code) + '</b></div></div>' +
          '<div><span class="form-hint">التصنيف المحاسبي</span><div><b>' + KX.esc(r.type) + '</b></div></div>' +
          '<div><span class="form-hint">الحساب الرئيسي (الأب)</span><div><b>' + (parentObj ? KX.esc(parentObj.code + ' — ' + parentObj.name) : 'حساب رئيسي (المستوى الأول)') + '</b></div></div>' +
          '<div><span class="form-hint">طبيعة الحساب</span><div><b>' + (Acc.isDebitNormal(r.type) ? 'مدين بطبيعته' : 'دائن بطبيعته') + '</b></div></div>' +
        '</div>' +
        '<div class="kpi-row" style="margin-bottom:14px;">' +
          UI.stat('إجمالي الرصيد (شامل الفرعي)', KX.money(subtreeBal), 'c-cyan') +
          UI.stat('حركة المدين المباشر', KX.money(b.debit), 'c-green') +
          UI.stat('حركة الدائن المباشر', KX.money(b.credit), 'c-amber') +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
          '<button type="button" class="btn btn-primary btn-sm" id="insAddSub">➕ إضافة حساب فرعي</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="insEdit">✏️ تعديل الحساب</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="insToggle">' + (isActive ? '⏸️ إيقاف / تعطيل' : '▶️ إعادة التفعيل') + '</button>' +
          '<button type="button" class="btn btn-danger-soft btn-sm" id="insDel">🗑️ حذف</button>' +
        '</div>' +
        '<div class="card-title" style="font-size:.9rem;">📋 آخر الحركات والقيود على الحساب (' + recentMoves.length + ')</div>' +
        UI.table({
          columns: [
            { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
            { label: 'القيد', key: 'no', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
            { label: 'مدين', key: 'debit', fmt: function (v) { return v ? KX.fmt(v) : '—'; }, cls: 'num' },
            { label: 'دائن', key: 'credit', fmt: function (v) { return v ? KX.fmt(v) : '—'; }, cls: 'num' }
          ],
          rows: recentMoves.slice().reverse().slice(0, 8),
          emptyMsg: 'لا توجد قيود مباشرة على هذا الحساب',
          onRow: function (m) { KX.App.navigate('journal_detail', m.id); }
        });

      document.getElementById('insAddSub').onclick = function () { openAccountModal('sub', r); };
      document.getElementById('insEdit').onclick = function () { openAccountModal('edit', r); };
      document.getElementById('insToggle').onclick = async function () {
        r.active = !isActive;
        await KX.DB.put('accounts', r);
        await KX.DB.audit('coa_toggle', (r.active ? 'تفعيل حساب: ' : 'إيقاف حساب: ') + r.code + ' — ' + r.name);
        UI.toast(r.active ? '✅ تم إعادة تفعيل الحساب للعمل' : '⏸️ تم إيقاف الحساب مؤقتاً', 'info');
        accounts = (await KX.DB.all('accounts')).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
        renderTree();
        renderInspector();
      };
      document.getElementById('insDel').onclick = async function () {
        if (hasChildren) return UI.toast('لا يمكن حذف حساب يندرج تحته حسابات فرعية — احذف الفرعية أولاً', 'error');
        if (hasEntries) return UI.toast('لا يمكن حذف حساب عليه قيود محاسبية — يمكنك إيقافه/تعطيله بدلاً من الحذف', 'error');
        if (!(await UI.confirm('هل أنت متأكد من حذف الحساب "' + r.name + '" نهائياً؟', { danger: true }))) return;
        await KX.DB.del('accounts', r.code);
        await KX.DB.audit('coa_delete', 'حذف حساب: ' + r.code + ' — ' + r.name);
        UI.toast('🗑️ تم حذف الحساب من الدليل', 'success');
        accounts = (await KX.DB.all('accounts')).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
        selectedCode = accounts[0] ? accounts[0].code : null;
        renderTree();
        renderInspector();
      };
    }

    document.getElementById('coaQ').oninput = renderTree;
    document.getElementById('coaType').onchange = renderTree;
    document.getElementById('coaStatus').onchange = renderTree;

    document.getElementById('coaExpandAll').onclick = function () {
      accounts.forEach(function (a) { expandedSet[a.code] = true; });
      renderTree();
    };
    document.getElementById('coaCollapseAll').onclick = function () {
      Object.keys(expandedSet).forEach(function (k) { delete expandedSet[k]; });
      renderTree();
    };
    document.getElementById('coaAddMain').onclick = function () { openAccountModal('main', null); };
    document.getElementById('coaAddSub').onclick = function () {
      const cur = accounts.find(function (a) { return a.code === selectedCode; });
      openAccountModal('sub', cur || null);
    };

    renderTree();
    renderInspector();
  };
  /* ============================================================
     Part 2 of 2: General Journal (With Manual Entry Editing & Reversal)
     & New/Edit Journal Entry Screen (#/new_journal)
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

  /* ============================================================
     PAGE: New / Edit Manual Journal Entry (#/new_journal)
     ============================================================ */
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
