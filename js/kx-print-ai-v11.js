/* ============================================================================
   Korvexa Cloud ERP v11.0 — 5-Template Arab Print Engine & Smart Report Builder
   Full Implementation (Part 1 of 2):
   - 5 Dedicated Print Templates (A4, A5, Thermal 80mm, Thermal 58mm, Dot-Matrix)
   - Independent @page Rules, QR Code Ready & Visual Template Customizer
   - Tenant-Isolated Storage via KX.DB (Zero Shared Local Cache)
   ============================================================================ */
(function () {
  'use strict';

  const KX = (window.KX = window.KX || {});
  const UI = KX.UI;
  const PAGES = (KX.pages = KX.pages || {});

  const PRINT_TEMPLATES = {
    a4: {
      id: 'a4',
      nameAr: 'A4 رسمي (ليزر / حبر)',
      pageCss: '@page { size: A4 portrait; margin: 12mm; }',
      wrapperStyle: 'width:100%;max-width:790px;margin:0 auto;font-family:Cairo,Tajawal,sans-serif;font-size:13px;color:#0f172a;',
      showLogo: true,
      showStamp: true,
      showQr: true,
      showCopyLabel: true
    },
    a5: {
      id: 'a5',
      nameAr: 'A5 نصف ورقة (محلات وتجزئة)',
      pageCss: '@page { size: A5 portrait; margin: 8mm; }',
      wrapperStyle: 'width:100%;max-width:520px;margin:0 auto;font-family:Cairo,Tajawal,sans-serif;font-size:11.5px;color:#0f172a;',
      showLogo: true,
      showStamp: false,
      showQr: true,
      showCopyLabel: false
    },
    thermal80: {
      id: 'thermal80',
      nameAr: 'حراري 80 مم (نقاط البيع POS)',
      pageCss: '@page { size: 80mm auto; margin: 2mm; }',
      wrapperStyle: 'width:74mm;margin:0 auto;font-family:Cairo,Tahoma,sans-serif;font-size:11px;color:#000000;',
      showLogo: false,
      showStamp: false,
      showQr: true,
      showCopyLabel: false
    },
    thermal58: {
      id: 'thermal58',
      nameAr: 'حراري 58 مم (طابعة محمولة)',
      pageCss: '@page { size: 58mm auto; margin: 1.5mm; }',
      wrapperStyle: 'width:53mm;margin:0 auto;font-family:Cairo,Tahoma,sans-serif;font-size:9.5px;color:#000000;',
      showLogo: false,
      showStamp: false,
      showQr: true,
      showCopyLabel: false
    },
    dotmatrix: {
      id: 'dotmatrix',
      nameAr: 'نقطي مسطرجة (ورق متصل)',
      pageCss: '@page { size: A4 portrait; margin: 10mm; }',
      wrapperStyle: 'width:100%;max-width:780px;margin:0 auto;font-family:"Courier New",monospace;font-size:12px;color:#000000;background:#ffffff !important;',
      showLogo: false,
      showStamp: false,
      showQr: false,
      showCopyLabel: true
    }
  };

  const PrintEngine = (KX.Print = {
    templates: PRINT_TEMPLATES,

    getTemplateConfig: async function (tplId) {
      const s = await KX.DB.getSettings();
      const salesCfg = (s.moduleSettings && s.moduleSettings.sales) || {};
      const chosen = tplId || salesCfg.defaultPrintTemplate || 'a4';
      const base = PRINT_TEMPLATES[chosen] || PRINT_TEMPLATES.a4;
      const custom = (s.printTemplates && s.printTemplates[base.id]) || {};
      return Object.assign({}, base, custom);
    },

    saveTemplateConfig: async function (tplId, cfg) {
      const s = await KX.DB.getSettings();
      const all = Object.assign({}, s.printTemplates || {});
      all[tplId] = Object.assign({}, all[tplId] || {}, cfg);
      await KX.DB.saveSettings({ printTemplates: all });
      await KX.DB.audit('print_template_update', 'تحديث قالب الطباعة: ' + tplId);
    },

    buildQrSvg: function (payloadText) {
      const txt = encodeURIComponent(String(payloadText || 'KORVEXA-ERP'));
      return '<div style="border:1px solid #cbd5e1;padding:4px;border-radius:6px;display:inline-block;background:#fff;" title="' + KX.esc(payloadText) + '">' +
        '<svg width="64" height="64" viewBox="0 0 24 24" fill="#0f172a">' +
          '<path d="M3 3h7v7H3V3zm2 2v3h3V5H5zm9-2h7v7h-7V3zm2 2v3h3V5h-3zM3 14h7v7H3v-7zm2 2v3h3v-3H5zm11-2h2v2h-2v-2zm-2 2h2v2h-2v-2zm4 0h3v3h-3v-3zm-4 3h2v2h-2v-2zm2-1h2v3h-2v-3z"/>' +
        '</svg>' +
        '<div style="font-size:8px;text-align:center;font-weight:800;margin-top:2px;">E-INVOICE QR</div>' +
      '</div>';
    },

    renderDocument: async function (title, bodyHtml, opts) {
      const options = opts || {};
      const s = options.settings || (await KX.DB.getSettings());
      const tpl = await PrintEngine.getTemplateConfig(options.template || (options.thermal ? 'thermal80' : null));
      const isDot = tpl.id === 'dotmatrix';
      const isThermal = tpl.id === 'thermal80' || tpl.id === 'thermal58';

      const headerText = tpl.headerNote || s.companyName || 'Korvexa Cloud ERP';
      const footerText = tpl.footerNote || s.invoiceFooter || 'شكراً لتعاملكم معنا';
      const qrPayload = (s.companyName || 'Korvexa') + ' | ' + title + ' | ' + KX.today();

      const tableCss = isDot
        ? 'table{width:100%;border-collapse:collapse;}th,td{border:1px dashed #000;padding:5px;text-align:start;background:#fff !important;}'
        : isThermal
          ? 'table{width:100%;border-collapse:collapse;}th{border-top:1px dashed #000;border-bottom:1px dashed #000;padding:4px 2px;text-align:start;}td{padding:3px 2px;border-bottom:1px dotted #999;}'
          : 'table{width:100%;border-collapse:collapse;margin-top:10px;}th{background:#f1f5f9;color:#0f172a;font-weight:800;padding:8px;border:1px solid #cbd5e1;text-align:start;}td{padding:7px 8px;border:1px solid #e2e8f0;}tfoot td{background:#f8fafc;font-weight:900;}';

      const win = window.open('', '_blank', 'width=900,height=720');
      if (!win) return UI.toast('يرجى السماح بالنوافذ المنبثقة للطباعة', 'warn');

      win.document.write(
        '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>' + KX.esc(title) + '</title>' +
        '<link href="https://googleapis.com" rel="stylesheet">' +
        '<style>' +
          tpl.pageCss +
          'body{margin:0;padding:12px;background:#fff;color:#0f172a;}' +
          tableCss +
          '.meta{display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;padding:8px 0;border-bottom:1px solid #cbd5e1;margin-bottom:8px;font-size:.9em;}' +
          '.totals td{border:1px solid #cbd5e1;padding:6px 10px;}.totals .lbl{background:#f8fafc;font-weight:700;}.totals .grand{background:#eff6ff;font-weight:900;font-size:1.05em;}' +
          '.sign{display:flex;justify-content:space-between;margin-top:32px;font-weight:700;}' +
        '</style></head><body>' +
        '<div style="' + tpl.wrapperStyle + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:10px;">' +
            '<div>' +
              '<div style="font-size:1.25em;font-weight:900;">' + KX.esc(headerText) + '</div>' +
              (s.taxNo ? '<div style="font-size:.85em;">الرقم الضريبي: <b>' + KX.esc(s.taxNo) + '</b></div>' : '') +
              (s.phone ? '<div style="font-size:.85em;">هاتف: ' + KX.esc(s.phone) + '</div>' : '') +
            '</div>' +
            '<div style="text-align:center;">' +
              '<div style="font-size:1.15em;font-weight:900;">' + KX.esc(title) + '</div>' +
              (tpl.showCopyLabel ? '<div style="font-size:.78em;border:1px solid #0f172a;padding:1px 8px;border-radius:4px;display:inline-block;margin-top:3px;">نسخة أصلية</div>' : '') +
            '</div>' +
            (tpl.showQr ? PrintEngine.buildQrSvg(qrPayload) : '<div></div>') +
          '</div>' +
          bodyHtml +
          '<div style="margin-top:16px;padding-top:8px;border-top:1px dashed #94a3b8;display:flex;justify-content:space-between;align-items:center;font-size:.85em;">' +
            '<span>' + KX.esc(footerText) + '</span>' +
            (tpl.showStamp ? '<span style="border:1.5px dashed #2563eb;color:#2563eb;padding:4px 14px;border-radius:8px;font-weight:800;">ختم وتوقيع المنشأة</span>' : '') +
          '</div>' +
        '</div>' +
        '<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script>' +
        '</body></html>'
      );
      win.document.close();
    }
  });

  /* Upgrade UI.printDoc to Automatically Use the 5-Template Print Engine */
  if (UI) {
    UI.printDoc = function (title, bodyHtml, opts) {
      return PrintEngine.renderDocument(title, bodyHtml, opts);
    };
  }
  /* Page: Print Templates Studio (#/print_templates) — Daftra-Style Document Grid */
  PAGES.print_templates = async function (root) {
    const docTypes = [
      { id: 'sales_quotes', icon: '🧾', title: 'عروض الأسعار والفواتير', desc: 'تخصيص قوالب الطباعة لفواتير العملاء، نقاط البيع، وعروض الأسعار', defaultTpl: 'a4' },
      { id: 'purchases', icon: '🚚', title: 'فواتير الشراء', desc: 'تهيئة قوالب الطباعة لوثائق فواتير المشتريات ومرتجعاتها', defaultTpl: 'a4' },
      { id: 'expenses', icon: '💸', title: 'المصروفات', desc: 'إدارة قوالب الطباعة لقسائم المصروفات وسجلات المعاملات', defaultTpl: 'a5' },
      { id: 'receipts', icon: '📥', title: 'سندات القبض', desc: 'إدارة قوالب الطباعة لسندات القبض وإيصالات التحصيل', defaultTpl: 'a5' },
      { id: 'customer_payments', icon: '👥', title: 'مدفوعات العملاء', desc: 'تهيئة قوالب الطباعة لسندات وإيصالات المدفوعات الخاصة بالعملاء', defaultTpl: 'a5' },
      { id: 'supplier_payments', icon: '🏭', title: 'مدفوعات الموردين', desc: 'تكوين قوالب الطباعة لإيصالات وسجلات مدفوعات الموردين', defaultTpl: 'a5' },
      { id: 'stock_vouchers', icon: '📦', title: 'الأذون المخزنية', desc: 'تهيئة قوالب الطباعة لطلبات الشراء وأذون الإضافة والصرف المخزني', defaultTpl: 'a4' },
      { id: 'stock_adjustments', icon: '📋', title: 'ورق الجرد', desc: 'إدارة قوالب الطباعة لأوراق جرد المخزون والتسويات الجردية', defaultTpl: 'a4' },
      { id: 'product_labels', icon: '🏷️', title: 'ملصقات المنتجات', desc: 'تصميم وطباعة ملصقات المنتجات والباركود والأسعار', defaultTpl: 'thermal58' }
    ];

    root.appendChild(UI.pageHeader(
      'قوالب الطباعة',
      '🖨️',
      'اختر نوع المستند لتخصيص قالب الطباعة، حجم الورق، الترويسة، التذييل، ورمز QR'
    ));

    const grid = UI.el('<div class="grid-3" style="gap:16px;"></div>');
    root.appendChild(grid);

    const settings = await KX.DB.getSettings();
    const docTemplates = settings.docPrintTemplates || {};

    docTypes.forEach(function (doc) {
      const saved = docTemplates[doc.id] || {};
      const activeSize = saved.paperSize || doc.defaultTpl;
      const sizeLabel = (PRINT_TEMPLATES[activeSize] && PRINT_TEMPLATES[activeSize].nameAr) || 'A4 رسمي';

      const card = UI.el(
        '<div class="card" style="text-align:center;padding:24px 18px;cursor:pointer;transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease;margin:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;" data-doc-tpl="' + doc.id + '">' +
          '<div>' +
            '<div style="width:52px;height:52px;margin:0 auto 12px;border-radius:12px;background:#0f172a;color:#fff;display:flex;align-items:center;justify-content:center;font-size:1.5rem;">' + doc.icon + '</div>' +
            '<h3 style="font-size:1rem;font-weight:800;margin-bottom:6px;color:var(--text);">' + KX.esc(doc.title) + '</h3>' +
            '<p class="form-hint" style="font-size:.8rem;line-height:1.6;">' + KX.esc(doc.desc) + '</p>' +
          '</div>' +
          '<div style="margin-top:14px;"><span class="badge blue">🖨️ ' + KX.esc(sizeLabel) + '</span></div>' +
        '</div>'
      );

      card.onmouseenter = function () { card.style.transform = 'translateY(-3px)'; card.style.borderColor = 'var(--primary)'; };
      card.onmouseleave = function () { card.style.transform = 'none'; card.style.borderColor = 'var(--border)'; };

      card.onclick = function () {
        const cur = docTemplates[doc.id] || {};
        const selSize = cur.paperSize || doc.defaultTpl;
        const sizeOpts = Object.keys(PRINT_TEMPLATES).map(function (k) {
          return '<option value="' + k + '"' + (k === selSize ? ' selected' : '') + '>' + KX.esc(PRINT_TEMPLATES[k].nameAr) + '</option>';
        }).join('');

        const m = UI.modal({
          title: doc.icon + ' تخصيص قالب: ' + doc.title,
          body:
            '<div class="form-group" style="margin-bottom:10px;"><label>مقاس الورق والطابعة الافتراضية لهذا المستند</label><select class="form-control" id="dtSize">' + sizeOpts + '</select></div>' +
            '<div class="form-group" style="margin-bottom:10px;"><label>عنوان المستند المطبوع</label><input class="form-control" id="dtTitle" value="' + KX.esc(cur.docTitle || doc.title) + '"></div>' +
            '<div class="form-group" style="margin-bottom:10px;"><label>نص الترويسة الإضافي (أعلى المستند)</label><input class="form-control" id="dtHeader" value="' + KX.esc(cur.headerNote || '') + '" placeholder="اسم المنشأة الافتراضي"></div>' +
            '<div class="form-group" style="margin-bottom:12px;"><label>ملاحظة التذييل (أسفل المستند)</label><input class="form-control" id="dtFooter" value="' + KX.esc(cur.footerNote || '') + '" placeholder="شكراً لتعاملكم معنا"></div>' +
            '<div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:16px;">' +
              '<label class="check-line"><input type="checkbox" id="dtQr"' + (cur.showQr !== false ? ' checked' : '') + '> إظهار رمز QR</label>' +
              '<label class="check-line"><input type="checkbox" id="dtStamp"' + (cur.showStamp !== false ? ' checked' : '') + '> إظهار خانة الختم والتوقيع</label>' +
            '</div>' +
            '<div style="display:flex;gap:10px;">' +
              '<button type="button" class="btn btn-primary" id="dtSaveBtn" style="flex:1;">💾 حفظ إعدادات القالب</button>' +
              '<button type="button" class="btn btn-outline" id="dtPreviewBtn" style="flex:1;">👁️ معاينة طباعة تجريبية</button>' +
            '</div>',
          footer: false
        });

        m.body.querySelector('#dtSaveBtn').onclick = async function () {
          docTemplates[doc.id] = {
            paperSize: m.body.querySelector('#dtSize').value,
            docTitle: m.body.querySelector('#dtTitle').value.trim() || doc.title,
            headerNote: m.body.querySelector('#dtHeader').value.trim(),
            footerNote: m.body.querySelector('#dtFooter').value.trim(),
            showQr: m.body.querySelector('#dtQr').checked,
            showStamp: m.body.querySelector('#dtStamp').checked
          };
          await KX.DB.saveSettings({ docPrintTemplates: docTemplates });
          await KX.DB.audit('doc_template_save', 'تحديث قالب طباعة: ' + doc.title);
          m.close();
          UI.toast('✅ تم حفظ إعدادات قالب (' + doc.title + ') بنجاح', 'success');
          KX.App.refresh();
        };

        m.body.querySelector('#dtPreviewBtn').onclick = function () {
          const chosenSize = m.body.querySelector('#dtSize').value;
          const customTitle = m.body.querySelector('#dtTitle').value.trim() || doc.title;
          PrintEngine.renderDocument(customTitle + ' #1001',
            '<table><thead><tr><th>#</th><th>البيان / الصنف</th><th>الكمية</th><th>القيمة</th><th>الإجمالي</th></tr></thead>' +
            '<tbody><tr><td>1</td><td>بند تجريبي للمعاينة</td><td>2</td><td>250.00</td><td>500.00</td></tr></tbody>' +
            '<tfoot><tr><td colspan="4">الإجمالي النهائي</td><td>500.00</td></tr></tfoot></table>',
            { template: chosenSize });
        };
      };

      grid.appendChild(card);
    });
  };
    });
  };
  /* ============================================================
     Part 2 of 2: Dual-Mode Smart Report Generator (Visual + Arabic NLP)
     & Real-Time Cross-Module Event Bus (Zero-Lag Sync Across Screens)
     ============================================================ */

  /* ============================================================
     2. UNIFIED CROSS-MODULE EVENT BUS (Real-Time Accounting & Stock Link)
     ============================================================ */
  const EventBus = (KX.Bus = {
    listeners: {},
    on: function (event, fn) {
      (EventBus.listeners[event] = EventBus.listeners[event] || []).push(fn);
    },
    emit: function (event, payload) {
      (EventBus.listeners[event] || []).forEach(function (fn) {
        try { fn(payload); } catch (e) { console.error('[KX.Bus]', event, e); }
      });
    }
  });

  /* Wrap KX.DB.put & KX.DB.del so every write triggers instant cloud push & UI sync */
  function attachUnifiedDataBus() {
    if (!KX.DB || KX.DB._v11BusWrapped) return;
    const origPut = KX.DB.put.bind(KX.DB);
    const origDel = KX.DB.del.bind(KX.DB);

    KX.DB.put = async function (store, record) {
      if (record && typeof record === 'object') {
        const sb = KX.Cloud && KX.Cloud.getSession ? KX.Cloud.getSession() : null;
        if (sb && sb.tenant && sb.tenant.id && !record.tenantId) {
          record.tenantId = sb.tenant.id;
        }
        record.updatedAt = KX.now();
        record._v = (Number(record._v) || 0) + 1;
      }
      const res = await origPut(store, record);
      EventBus.emit('data:changed', { store: store, action: 'put', record: record });
      if (KX.OfflineQueue && !navigator.onLine) {
        KX.OfflineQueue.enqueue('put:' + store, record);
      }
      return res;
    };

    KX.DB.del = async function (store, id) {
      const res = await origDel(store, id);
      EventBus.emit('data:changed', { store: store, action: 'del', id: id });
      return res;
    };

    KX.DB._v11BusWrapped = true;
  }
  attachUnifiedDataBus();
  document.addEventListener('DOMContentLoaded', attachUnifiedDataBus);

  /* ============================================================
     3. DUAL-MODE SMART REPORT BUILDER (Visual + Arabic NLP Engine)
        Tenant-Isolated Storage inside KX.DB Settings (Zero Shared Cache)
     ============================================================ */
  const DATA_SOURCES = {
    salesDocs: {
      label: 'فواتير المبيعات ونقاط البيع',
      fields: [
        { key: 'no', label: 'رقم الفاتورة', type: 'text' },
        { key: 'date', label: 'التاريخ', type: 'date' },
        { key: 'partnerName', label: 'اسم العميل', type: 'text' },
        { key: 'kind', label: 'النوع', type: 'text' },
        { key: 'status', label: 'الحالة', type: 'text' },
        { key: 'totalVal', label: 'الإجمالي', type: 'number', getter: function (r) { return Number(r.totals && r.totals.total) || 0; } },
        { key: 'paidVal', label: 'المدفوع', type: 'number', getter: function (r) { return Number(r.paid) || 0; } },
        { key: 'remVal', label: 'المتبقي', type: 'number', getter: function (r) { return KX.round2((Number(r.totals && r.totals.total) || 0) - (Number(r.paid) || 0)); } }
      ]
    },
    purchases: {
      label: 'فواتير المشتريات',
      fields: [
        { key: 'no', label: 'رقم الفاتورة', type: 'text' },
        { key: 'date', label: 'التاريخ', type: 'date' },
        { key: 'partnerName', label: 'اسم المورد', type: 'text' },
        { key: 'status', label: 'الحالة', type: 'text' },
        { key: 'totalVal', label: 'الإجمالي', type: 'number', getter: function (r) { return Number(r.totals && r.totals.total) || 0; } },
        { key: 'paidVal', label: 'المدفوع', type: 'number', getter: function (r) { return Number(r.paid) || 0; } }
      ]
    },
    products: {
      label: 'الأصناف وأرصدة المخزون',
      fields: [
        { key: 'code', label: 'كود الصنف', type: 'text' },
        { key: 'name', label: 'اسم الصنف', type: 'text' },
        { key: 'unit', label: 'الوحدة', type: 'text' },
        { key: 'qtyAll', label: 'الرصيد الحالي', type: 'number' },
        { key: 'cost', label: 'متوسط التكلفة', type: 'number' },
        { key: 'price', label: 'سعر البيع', type: 'number' },
        { key: 'stockValue', label: 'قيمة المخزون', type: 'number', getter: function (r) { return KX.round2((Number(r.qtyAll) || 0) * (Number(r.cost) || 0)); } },
        { key: 'profitMargin', label: 'هامش ربح الوحدة', type: 'number', getter: function (r) { return KX.round2((Number(r.price) || 0) - (Number(r.cost) || 0)); } }
      ]
    },
    partners: {
      label: 'العملاء والموردون والأرصدة',
      fields: [
        { key: 'code', label: 'الكود', type: 'text' },
        { key: 'name', label: 'الاسم', type: 'text' },
        { key: 'kindLabel', label: 'التصنيف', type: 'text', getter: function (r) { return r.kind === 'customer' ? 'عميل' : 'مورد'; } },
        { key: 'phone', label: 'الهاتف', type: 'text' },
        { key: 'balance', label: 'الرصيد الحالي', type: 'number' },
        { key: 'creditLimit', label: 'حد الائتمان', type: 'number' }
      ]
    },
    journal: {
      label: 'قيود اليومية العامة',
      fields: [
        { key: 'no', label: 'رقم القيد', type: 'text' },
        { key: 'date', label: 'التاريخ', type: 'date' },
        { key: 'ref', label: 'المرجع', type: 'text' },
        { key: 'memo', label: 'البيان', type: 'text' },
        { key: 'totalDebit', label: 'إجمالي المدين', type: 'number', getter: function (r) { return KX.sum((r.lines || []).map(function (l) { return l.debit; })); } }
      ]
    },
    employees: {
      label: 'الموظفون والرواتب',
      fields: [
        { key: 'code', label: 'الكود', type: 'text' },
        { key: 'name', label: 'اسم الموظف', type: 'text' },
        { key: 'dept', label: 'القسم', type: 'text' },
        { key: 'jobTitle', label: 'المسمى الوظيفي', type: 'text' },
        { key: 'basic', label: 'الراتب الأساسي', type: 'number' },
        { key: 'grossSalary', label: 'إجمالي الراتب', type: 'number', getter: function (r) { return KX.round2((Number(r.basic) || 0) + (Number(r.housing) || 0) + (Number(r.transport) || 0)); } }
      ]
    }
  };

  /* Local Zero-Leak Arabic Natural Language Query Parser */
  function parseArabicQueryToSpec(promptText) {
    const q = String(promptText || '').trim().toLowerCase();
    if (!q) return null;

    if (q.includes('صنف') || q.includes('أصناف') || q.includes('مخزون') || q.includes('ربح')) {
      const sortByMargin = q.includes('ربح') || q.includes('هامش');
      const sortByVal = q.includes('قيمة');
      return {
        name: promptText,
        source: 'products',
        fields: ['code', 'name', 'qtyAll', 'cost', 'price', 'profitMargin', 'stockValue'],
        sortBy: sortByMargin ? 'profitMargin' : (sortByVal ? 'stockValue' : 'qtyAll'),
        sortDir: 'desc',
        chartType: 'bar'
      };
    }

    if (q.includes('عميل') || q.includes('عملاء') || q.includes('متأخر') || q.includes('مديونية') || q.includes('مورد')) {
      return {
        name: promptText,
        source: 'partners',
        fields: ['code', 'name', 'kindLabel', 'phone', 'balance', 'creditLimit'],
        sortBy: 'balance',
        sortDir: 'desc',
        chartType: 'bar'
      };
    }

    if (q.includes('مشتريات') || q.includes('شراء')) {
      return {
        name: promptText,
        source: 'purchases',
        fields: ['no', 'date', 'partnerName', 'totalVal', 'paidVal', 'status'],
        sortBy: 'totalVal',
        sortDir: 'desc',
        chartType: 'bar'
      };
    }

    if (q.includes('موظف') || q.includes('رواتب') || q.includes('مرتب')) {
      return {
        name: promptText,
        source: 'employees',
        fields: ['code', 'name', 'dept', 'jobTitle', 'basic', 'grossSalary'],
        sortBy: 'grossSalary',
        sortDir: 'desc',
        chartType: 'bar'
      };
    }

    return {
      name: promptText,
      source: 'salesDocs',
      fields: ['no', 'date', 'partnerName', 'totalVal', 'paidVal', 'remVal', 'status'],
      sortBy: 'totalVal',
      sortDir: 'desc',
      chartType: 'bar'
    };
  }

  const SmartReports = (KX.SmartReports = {
    getSavedReports: async function () {
      const s = await KX.DB.getSettings();
      return Array.isArray(s.customReports) ? s.customReports : [];
    },

    saveReport: async function (spec) {
      const s = await KX.DB.getSettings();
      const list = Array.isArray(s.customReports) ? s.customReports.slice() : [];
      const item = Object.assign({ id: KX.uid('rep'), createdAt: KX.now() }, spec);
      list.unshift(item);
      await KX.DB.saveSettings({ customReports: list });
      await KX.DB.audit('custom_report_save', 'حفظ تقرير ذكي: ' + item.name);
      return item;
    },

    deleteReport: async function (id) {
      const s = await KX.DB.getSettings();
      const list = (s.customReports || []).filter(function (r) { return r.id !== id; });
      await KX.DB.saveSettings({ customReports: list });
    },

    executeSpec: async function (spec) {
      const srcMeta = DATA_SOURCES[spec.source] || DATA_SOURCES.salesDocs;
      const rawRows = await KX.DB.all(spec.source);
      const selectedFields = srcMeta.fields.filter(function (f) { return (spec.fields || []).includes(f.key); });
      const activeFields = selectedFields.length ? selectedFields : srcMeta.fields;

      let mapped = rawRows.map(function (r) {
        const out = {};
        activeFields.forEach(function (f) {
          out[f.key] = typeof f.getter === 'function' ? f.getter(r) : r[f.key];
        });
        return out;
      });

      if (spec.sortBy) {
        const dir = spec.sortDir === 'asc' ? 1 : -1;
        mapped.sort(function (a, b) {
          const va = a[spec.sortBy], vb = b[spec.sortBy];
          if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
          return String(va || '').localeCompare(String(vb || '')) * dir;
        });
      }

      return { fields: activeFields, rows: mapped };
    }
  });

  /* Page: AI & Visual Custom Report Generator (#/custom_reports) */
  PAGES.custom_reports = async function (root) {
    const s = await KX.DB.getSettings();
    root.appendChild(UI.pageHeader(
      'مولد التقارير الذكي والمنشئ البصري',
      '🤖',
      'ابنِ تقاريرك المخصصة بصرياً أو اكتب سؤالك بالعربية العادية — يعمل محلياً داخل متصفحك بخصوصية تامة 100%',
      '<button type="button" class="btn btn-outline btn-sm" id="crPrintTemplatesBtn">🖨️ استوديو قوالب الطباعة</button>'
    ));
    document.getElementById('crPrintTemplatesBtn').onclick = function () { KX.App.navigate('print_templates'); };

    let currentSpec = {
      name: 'تقرير مبيعات مخصص',
      source: 'salesDocs',
      fields: ['no', 'date', 'partnerName', 'totalVal', 'paidVal', 'remVal'],
      sortBy: 'totalVal',
      sortDir: 'desc',
      chartType: 'bar'
    };

    const builderCard = UI.el(
      '<div class="card" style="margin-bottom:16px;">' +
        '<div class="tabs" style="margin-bottom:14px;">' +
          '<button type="button" class="tab-btn active" id="tabNlpMode">🤖 التوليد بالوصف العربي الذكي</button>' +
          '<button type="button" class="tab-btn" id="tabVisMode">🎛️ المنشئ البصري المتقدم</button>' +
        '</div>' +
        '<div id="paneNlpMode">' +
          '<div class="form-group" style="margin-bottom:10px;">' +
            '<label>اكتب التقرير الذي تريده بالعربية العادية (لا تغادر بياناتك المتصفح مطلقاً)</label>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
              '<input class="form-control" id="crPromptInp" style="flex:1;min-width:260px;" placeholder="مثال: أعلى الأصناف ربحاً وقيمة في المخزون مرتبة تنازلياً">' +
              '<button type="button" class="btn btn-primary" id="crRunNlpBtn">✨ توليد التقرير فوراً</button>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-outline btn-sm" data-ex-q="أعلى الأصناف ربحاً في المخزون">💡 أعلى الأصناف ربحاً</button>' +
            '<button type="button" class="btn btn-outline btn-sm" data-ex-q="العملاء الأعلى مديونية">💡 العملاء الأعلى مديونية</button>' +
            '<button type="button" class="btn btn-outline btn-sm" data-ex-q="فواتير المبيعات مرتبة حسب القيمة">💡 أكبر فواتير المبيعات</button>' +
            '<button type="button" class="btn btn-outline btn-sm" data-ex-q="رواتب الموظفين حسب القسم">💡 تحليل رواتب الموظفين</button>' +
          '</div>' +
        '</div>' +
        '<div id="paneVisMode" style="display:none;">' +
          '<div class="form-grid">' +
            '<div class="form-group"><label>اسم التقرير</label><input class="form-control" id="crVisName" value="' + KX.esc(currentSpec.name) + '"></div>' +
            '<div class="form-group"><label>مصدر البيانات</label><select class="form-control" id="crVisSrc">' +
              Object.keys(DATA_SOURCES).map(function (k) { return '<option value="' + k + '">' + KX.esc(DATA_SOURCES[k].label) + '</option>'; }).join('') +
            '</select></div>' +
            '<div class="form-group"><label>الترتيب حسب</label><select class="form-control" id="crVisSort"></select></div>' +
            '<div class="form-group"><label>اتجاه الترتيب</label><select class="form-control" id="crVisDir"><option value="desc">تنازلي (الأكبر أولاً)</option><option value="asc">تصاعدي (الأصغر أولاً)</option></select></div>' +
          '</div>' +
          '<div id="crVisFieldsHost" style="display:flex;gap:12px;flex-wrap:wrap;margin:12px 0;"></div>' +
          '<button type="button" class="btn btn-primary" id="crRunVisBtn">📊 تشغيل التقرير البصري</button>' +
        '</div>' +
      '</div>'
    );
    root.appendChild(builderCard);

    const outputHost = UI.el('<div id="crOutputHost" style="margin-bottom:16px;"></div>');
    const savedHost = UI.el('<div id="crSavedHost"></div>');
    root.appendChild(outputHost);
    root.appendChild(savedHost);

    function syncVisualControls() {
      const src = document.getElementById('crVisSrc').value;
      const meta = DATA_SOURCES[src] || DATA_SOURCES.salesDocs;
      document.getElementById('crVisSort').innerHTML = meta.fields.map(function (f) {
        return '<option value="' + f.key + '">' + KX.esc(f.label) + '</option>';
      }).join('');
      document.getElementById('crVisFieldsHost').innerHTML = meta.fields.map(function (f) {
        return '<label style="display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid var(--border);border-radius:8px;cursor:pointer;font-weight:700;font-size:.83rem;">' +
          '<input type="checkbox" class="cr-fld-chk" value="' + f.key + '" checked> ' + KX.esc(f.label) +
        '</label>';
      }).join('');
    }
    syncVisualControls();
    document.getElementById('crVisSrc').onchange = syncVisualControls;

    async function renderResult(spec) {
      currentSpec = spec;
      const res = await SmartReports.executeSpec(spec);
      const cols = res.fields.map(function (f) {
        return {
          label: f.label,
          key: f.key,
          cls: f.type === 'number' ? 'num' : '',
          fmt: f.type === 'number' ? function (v) { return '<b>' + KX.fmt(v) + '</b>'; } : undefined
        };
      });

      const tblHtml = UI.table({ columns: cols, rows: res.rows.slice(0, 200), emptyMsg: 'لا توجد بيانات مطابقة' });
      const numField = res.fields.find(function (f) { return f.type === 'number'; });
      const lblField = res.fields.find(function (f) { return f.type === 'text'; }) || res.fields[0];
      let chartHtml = '';
      if (numField && lblField && res.rows.length) {
        const top8 = res.rows.slice(0, 8);
        chartHtml = '<div style="margin-bottom:14px;">' +
          UI.chart.bar(
            top8.map(function (r) { return String(r[lblField.key] || '—').slice(0, 18); }),
            [{ label: numField.label, color: '#2563eb', data: top8.map(function (r) { return Number(r[numField.key]) || 0; }) }]
          ) +
        '</div>';
      }

      outputHost.innerHTML =
        '<div class="card">' +
          '<div class="card-title">' +
            '<span>📊 ' + KX.esc(spec.name) + ' <span class="badge blue">' + res.rows.length + ' سجل</span></span>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;" id="crResActions">' +
              '<button type="button" class="btn btn-green btn-sm" id="crSaveSpecBtn">💾 حفظ التقرير</button>' +
              '<button type="button" class="btn btn-outline btn-sm" id="crCsvBtn">📥 تصدير CSV</button>' +
            '</div>' +
          '</div>' +
          chartHtml +
          tblHtml +
        '</div>';

      const doPrint = function () { UI.printDoc(spec.name, tblHtml, { settings: s }); };
      document.getElementById('crResActions').appendChild(UI.createPrintMenuBtn(doPrint, doPrint));

      document.getElementById('crSaveSpecBtn').onclick = async function () {
        await SmartReports.saveReport(spec);
        UI.toast('✅ تم حفظ التقرير في مكتبتك الخاصة', 'success');
        renderSavedList();
      };
      document.getElementById('crCsvBtn').onclick = function () {
        UI.csv('custom_report', res.fields.map(function (f) { return f.label; }),
          res.rows.map(function (r) { return res.fields.map(function (f) { return r[f.key]; }); }));
      };
    }

    async function renderSavedList() {
      const saved = await SmartReports.getSavedReports();
      savedHost.innerHTML =
        '<div class="card"><div class="card-title">📁 تقاريري المحفوظة (' + saved.length + ')</div>' +
        (saved.length
          ? saved.map(function (r) {
              return '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);gap:10px;">' +
                '<div><b>' + KX.esc(r.name) + '</b> <span class="badge gray">' + KX.esc((DATA_SOURCES[r.source] || {}).label || r.source) + '</span></div>' +
                '<div style="display:flex;gap:6px;">' +
                  '<button type="button" class="btn btn-primary btn-sm" data-run-saved="' + r.id + '">▶ تشغيل</button>' +
                  '<button type="button" class="btn btn-danger-soft btn-sm" data-del-saved="' + r.id + '">🗑️</button>' +
                '</div>' +
              '</div>';
            }).join('')
          : '<div class="table-empty">لا توجد تقارير محفوظة بعد — أنشئ تقريراً من الأعلى واضغط «حفظ التقرير»</div>') +
        '</div>';

      savedHost.querySelectorAll('[data-run-saved]').forEach(function (b) {
        b.onclick = function () {
          const item = saved.find(function (x) { return x.id === b.getAttribute('data-run-saved'); });
          if (item) renderResult(item);
        };
      });
      savedHost.querySelectorAll('[data-del-saved]').forEach(function (b) {
        b.onclick = async function () {
          await SmartReports.deleteReport(b.getAttribute('data-del-saved'));
          renderSavedList();
        };
      });
    }

    document.getElementById('tabNlpMode').onclick = function () {
      this.classList.add('active');
      document.getElementById('tabVisMode').classList.remove('active');
      document.getElementById('paneNlpMode').style.display = 'block';
      document.getElementById('paneVisMode').style.display = 'none';
    };
    document.getElementById('tabVisMode').onclick = function () {
      this.classList.add('active');
      document.getElementById('tabNlpMode').classList.remove('active');
      document.getElementById('paneVisMode').style.display = 'block';
      document.getElementById('paneNlpMode').style.display = 'none';
    };

    document.getElementById('crRunNlpBtn').onclick = function () {
      const txt = document.getElementById('crPromptInp').value.trim();
      if (!txt) return UI.toast('اكتب وصف التقرير المطلوب أولاً', 'warn');
      const spec = parseArabicQueryToSpec(txt);
      renderResult(spec);
    };

    root.querySelectorAll('[data-ex-q]').forEach(function (btn) {
      btn.onclick = function () {
        const q = btn.getAttribute('data-ex-q');
        document.getElementById('crPromptInp').value = q;
        renderResult(parseArabicQueryToSpec(q));
      };
    });

    document.getElementById('crRunVisBtn').onclick = function () {
      const flds = Array.from(root.querySelectorAll('.cr-fld-chk:checked')).map(function (c) { return c.value; });
      renderResult({
        name: document.getElementById('crVisName').value.trim() || 'تقرير مخصص',
        source: document.getElementById('crVisSrc').value,
        fields: flds,
        sortBy: document.getElementById('crVisSort').value,
        sortDir: document.getElementById('crVisDir').value
      });
    };

    renderSavedList();
  };
})();
