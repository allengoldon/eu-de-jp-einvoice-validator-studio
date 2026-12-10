/*
 * DevPulse EU/DE & JP E-Invoice Compliance Studio — Zero-Upload Multilingual Controller (EN/DE/JA)
 * Strict CSP compatible: no inline scripts, DOM textContent/createElement only, connect-src 'none'.
 */
(function () {
  "use strict";

  var Engine = typeof globalThis !== "undefined" ? globalThis.EuDeJpEinvoiceEngine : null;

  var I18N = {
    en: {
      tabXrechnung: "1. XRechnung / EN 16931 XML & JSON",
      tabDeIds: "2. DE Leitweg-ID & USt-IdNr (DE+9)",
      tabJpInvoice: "3. JP T-Number & 10%/8% Auditor",
      runAuditBtn: "Run Compliance Audit",
      runDeIdsBtn: "Verify German Identifiers",
      runJpAuditBtn: "Audit JP Qualified Invoice",
      downloadBtn: "Download",
      copyBtn: "Copy",
      themeLight: "Light Theme",
      themeDark: "Dark Theme",
      kpiXrStatus: "Compliance Status",
      kpiXrScore: "EN 16931 Score",
      kpiXrLineSum: "Line Items Net Sum",
      kpiXrPayable: "Payable Amount",
      kpiDeLeitweg: "Leitweg-ID (Mod 97-10)",
      kpiDeUst: "USt-IdNr (DE + 9)",
      kpiDeSteuer: "Steuer-IdNr (11 Digits)",
      kpiDeIban: "DE IBAN (Mod 97)",
      kpiJpStatus: "JP Invoice Status",
      kpiJpTnum: "T-Number (T + 13)",
      kpiJpTax10: "10% Tax (1x Rounding)",
      kpiJpTax8: "8% Reduced Tax (1x)",
      toastCopied: "Copied audit report to clipboard.",
      toastDownloaded: "Downloaded audit report locally."
    },
    de: {
      tabXrechnung: "1. XRechnung / EN 16931 XML & JSON",
      tabDeIds: "2. Leitweg-ID & USt-IdNr (DE+9)",
      tabJpInvoice: "3. JP T-Nummer & 10%/8% Prüfung",
      runAuditBtn: "E-Rechnung prüfen",
      runDeIdsBtn: "DE-Kennnummern prüfen",
      runJpAuditBtn: "JP-Rechnung prüfen",
      downloadBtn: "Herunterladen",
      copyBtn: "Kopieren",
      themeLight: "Helles Design",
      themeDark: "Dunkles Design",
      kpiXrStatus: "Prüfstatus",
      kpiXrScore: "EN 16931 Punktzahl",
      kpiXrLineSum: "Summe Positionen Netto",
      kpiXrPayable: "Zahlbetrag (BT-115)",
      kpiDeLeitweg: "Leitweg-ID (Mod 97-10)",
      kpiDeUst: "USt-IdNr (DE + 9)",
      kpiDeSteuer: "Steuer-IdNr (11 Ziffern)",
      kpiDeIban: "DE-IBAN (Mod 97)",
      kpiJpStatus: "JP-Rechnungsstatus",
      kpiJpTnum: "T-Nummer (T + 13)",
      kpiJpTax10: "10% Steuer (1x Rundung)",
      kpiJpTax8: "8% Ermäßigt (1x Rundung)",
      toastCopied: "Prüfbericht in die Zwischenablage kopiert.",
      toastDownloaded: "Prüfbericht lokal heruntergeladen."
    },
    ja: {
      tabXrechnung: "1. XRechnung / EN 16931 XML・JSON検証",
      tabDeIds: "2. 独 Leitweg-ID・USt-IdNr 検証",
      tabJpInvoice: "3. 日本インボイス T番号・10%/8%監査",
      runAuditBtn: "コンプライアンス検証実行",
      runDeIdsBtn: "ドイツ税務ID・IBAN検証",
      runJpAuditBtn: "適格請求書を監査する",
      downloadBtn: "ダウンロード",
      copyBtn: "コピー",
      themeLight: "ライトテーマ",
      themeDark: "ダークテーマ",
      kpiXrStatus: "適合ステータス",
      kpiXrScore: "EN 16931 スコア",
      kpiXrLineSum: "明細純額合計",
      kpiXrPayable: "請求支払額 (BT-115)",
      kpiDeLeitweg: "Leitweg-ID (Mod 97-10)",
      kpiDeUst: "USt-IdNr (DE + 9桁)",
      kpiDeSteuer: "Steuer-IdNr (11桁)",
      kpiDeIban: "DE IBAN (Mod 97)",
      kpiJpStatus: "適格請求書 判定",
      kpiJpTnum: "登録番号 (T + 13桁)",
      kpiJpTax10: "10% 消費税 (税率毎1回)",
      kpiJpTax8: "8% 軽減税率 (税率毎1回)",
      toastCopied: "監査レポートをクリップボードにコピーしました。",
      toastDownloaded: "監査レポートをローカルに保存しました。"
    }
  };

  var state = {
    lang: "en",
    activeMode: "xrechnung",
    xrReportMode: "md",
    deReportMode: "md",
    jpReportMode: "md",
    lastXrResult: null,
    lastDeResult: null,
    lastJpResult: null
  };

  function byId(id) {
    return typeof document !== "undefined" && document.getElementById ? document.getElementById(id) : null;
  }

  function clearChildren(el) {
    while (el && el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function setText(id, val) {
    var el = byId(id);
    if (el) { el.textContent = val; }
  }

  function t(key) {
    var pack = I18N[state.lang] || I18N.en;
    return pack[key] || I18N.en[key] || key;
  }

  function showToast(msg) {
    var toast = byId("toastMsg");
    if (!toast) { return; }
    toast.textContent = msg;
    toast.classList.remove("hidden");
    if (typeof setTimeout === "function") {
      setTimeout(function () {
        toast.classList.add("hidden");
      }, 2500);
    }
  }

  function applyTheme(theme) {
    if (typeof document === "undefined" || !document.documentElement) { return; }
    var next = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    var btn = byId("themeToggleBtn");
    if (btn) {
      btn.textContent = next === "dark" ? t("themeLight") : t("themeDark");
    }
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("devpulse_einvoice_theme", next);
      }
    } catch (_e) {
      // Ignore storage failures
    }
  }

  function initTheme() {
    var saved = "light";
    try {
      if (typeof localStorage !== "undefined") {
        var raw = localStorage.getItem("devpulse_einvoice_theme");
        if (raw === "dark" || raw === "light") { saved = raw; }
      }
    } catch (_e) {
      saved = "light";
    }
    applyTheme(saved);
    var btn = byId("themeToggleBtn");
    if (btn) {
      btn.addEventListener("click", function () {
        var cur = document.documentElement.getAttribute("data-theme") || "light";
        applyTheme(cur === "dark" ? "light" : "dark");
      });
    }
  }

  function applyLanguage(langCode) {
    var code = (langCode === "de" || langCode === "ja") ? langCode : "en";
    state.lang = code;
    if (typeof document !== "undefined" && document.documentElement) {
      document.documentElement.setAttribute("data-ui-lang", code);
    }
    var map = { en: "langBtnEn", de: "langBtnDe", ja: "langBtnJa" };
    for (var k in map) {
      if (Object.prototype.hasOwnProperty.call(map, k)) {
        var b = byId(map[k]);
        if (b) { b.classList.toggle("active", k === code); }
      }
    }

    setText("modeTabXrechnung", t("tabXrechnung"));
    setText("modeTabDeIds", t("tabDeIds"));
    setText("modeTabJpInvoice", t("tabJpInvoice"));
    setText("xrRunBtn", t("runAuditBtn"));
    setText("deRunBtn", t("runDeIdsBtn"));
    setText("jpRunBtn", t("runJpAuditBtn"));
    setText("xrDownloadBtn", t("downloadBtn"));
    setText("deDownloadBtn", t("downloadBtn"));
    setText("jpDownloadBtn", t("downloadBtn"));
    setText("xrCopyBtn", t("copyBtn"));
    setText("deCopyBtn", t("copyBtn"));
    setText("jpCopyBtn", t("copyBtn"));
    setText("xrStatusLabel", t("kpiXrStatus"));
    setText("xrScoreLabel", t("kpiXrScore"));
    setText("xrLineSumLabel", t("kpiXrLineSum"));
    setText("xrPayableLabel", t("kpiXrPayable"));
    setText("deLeitwegLabel", t("kpiDeLeitweg"));
    setText("deUstLabel", t("kpiDeUst"));
    setText("deSteuerLabel", t("kpiDeSteuer"));
    setText("deIbanLabel", t("kpiDeIban"));
    setText("jpStatusLabel", t("kpiJpStatus"));
    setText("jpTnumLabel", t("kpiJpTnum"));
    setText("jpTax10Label", t("kpiJpTax10"));
    setText("jpTax8Label", t("kpiJpTax8"));

    var curTheme = (typeof document !== "undefined" && document.documentElement)
      ? (document.documentElement.getAttribute("data-theme") || "light")
      : "light";
    var themeBtn = byId("themeToggleBtn");
    if (themeBtn) {
      themeBtn.textContent = curTheme === "dark" ? t("themeLight") : t("themeDark");
    }
  }

  function copyText(content) {
    if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(content).then(function () {
        showToast(t("toastCopied"));
      }).catch(function () {
        fallbackCopy(content);
      });
    } else {
      fallbackCopy(content);
    }
  }

  function fallbackCopy(content) {
    if (typeof document === "undefined" || !document.body) { return; }
    var ta = document.createElement("textarea");
    ta.value = content;
    ta.className = "sr-only-copy";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(t("toastCopied"));
    } catch (_e) {
      // ignore
    }
    document.body.removeChild(ta);
  }

  function downloadFile(filename, content, mimeType) {
    if (typeof Blob === "undefined" || typeof URL === "undefined" || typeof document === "undefined") { return; }
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(t("toastDownloaded"));
  }

  function renderChecksTable(tbodyId, checks) {
    var tbody = byId(tbodyId);
    if (!tbody) { return; }
    clearChildren(tbody);
    for (var i = 0; i < checks.length; i++) {
      var ck = checks[i];
      var tr = document.createElement("tr");

      var tdId = document.createElement("td");
      var codeEl = document.createElement("code");
      codeEl.textContent = ck.id;
      tdId.appendChild(codeEl);

      var tdRule = document.createElement("td");
      tdRule.textContent = ck.rule;

      var tdStatus = document.createElement("td");
      var badge = document.createElement("span");
      badge.className = "badge " + (ck.status === "PASS" ? "badge-pass" : (ck.status === "WARN" ? "badge-warn" : "badge-fail"));
      badge.textContent = ck.status;
      tdStatus.appendChild(badge);

      var tdDetail = document.createElement("td");
      tdDetail.textContent = ck.detail;

      tr.appendChild(tdId);
      tr.appendChild(tdRule);
      tr.appendChild(tdStatus);
      tr.appendChild(tdDetail);
      tbody.appendChild(tr);
    }
  }

  function switchMode(mode) {
    state.activeMode = mode;
    var panels = {
      xrechnung: byId("panelXrechnung"),
      deids: byId("panelDeIds"),
      jpinvoice: byId("panelJpInvoice")
    };
    var tabs = {
      xrechnung: byId("modeTabXrechnung"),
      deids: byId("modeTabDeIds"),
      jpinvoice: byId("modeTabJpInvoice")
    };
    for (var key in panels) {
      if (Object.prototype.hasOwnProperty.call(panels, key)) {
        if (panels[key]) { panels[key].classList.toggle("hidden", key !== mode); }
        if (tabs[key]) { tabs[key].classList.toggle("active", key === mode); }
      }
    }
  }

  // ---- Panel 1: XRechnung / EN 16931 XML & JSON ----
  function renderXrOutput() {
    var ta = byId("xrReportArea");
    if (!ta || !state.lastXrResult) { return; }
    if (state.xrReportMode === "json") {
      ta.value = JSON.stringify(state.lastXrResult, null, 2);
    } else {
      ta.value = Engine.buildAuditMarkdownReport(state.lastXrResult);
    }
  }

  function runXrechnungAudit() {
    if (!Engine) { return; }
    var inputEl = byId("xrXmlInput");
    var strictEl = byId("xrStrictToggle");
    if (!inputEl) { return; }
    var res = Engine.auditEinvoiceDocument(inputEl.value, {
      strictXRechnung: strictEl ? strictEl.checked : true
    });
    state.lastXrResult = res;

    var statusEl = byId("xrStatusValue");
    if (statusEl) {
      statusEl.textContent = res.status;
      statusEl.className = "kpi-value " + (res.status === "PASS" ? "kpi-success" : (res.status === "WARN" ? "kpi-warn" : "kpi-danger"));
    }
    setText("xrStatusSub", res.profileDetected + " · " + res.syntax);
    setText("xrScoreValue", res.score + " / 100");
    setText("xrScoreSub", res.counts ? (res.counts.pass + " pass / " + res.counts.warn + " warn / " + res.counts.fail + " fail") : (res.error || ""));

    var curr = res.model && res.model.currency ? res.model.currency : "EUR";
    var lineSum = res.computedLineSum !== undefined ? res.computedLineSum.toFixed(2) + " " + curr : "—";
    var payable = res.model && res.model.monetaryTotals && res.model.monetaryTotals.payableAmount !== null
      ? Number(res.model.monetaryTotals.payableAmount).toFixed(2) + " " + curr
      : "—";
    setText("xrLineSumValue", lineSum);
    setText("xrLineSumSub", res.model ? (res.model.lines.length + " line(s)") : "Parse error");
    setText("xrPayableValue", payable);
    setText("xrPayableSub", res.model ? ("Invoice " + (res.model.invoiceId || "N/A")) : "N/A");

    renderChecksTable("xrChecksBody", res.checks || []);
    renderXrOutput();
  }

  function initXrechnungPanel() {
    if (!Engine) { return; }
    var presets = Engine.getSamplePresets();
    var inputEl = byId("xrXmlInput");
    if (inputEl && !inputEl.value.trim()) {
      inputEl.value = presets.xrechnungValidXml;
    }
    var map = {
      xrPresetValidBtn: presets.xrechnungValidXml,
      xrPresetPeppolBtn: presets.peppolValidXml,
      xrPresetCiiBtn: presets.ciiValidXml,
      xrPresetBrokenBtn: presets.brokenXrechnungXml
    };
    for (var btnId in map) {
      if (Object.prototype.hasOwnProperty.call(map, btnId)) {
        (function (id, sample) {
          var b = byId(id);
          if (b) {
            b.addEventListener("click", function () {
              if (inputEl) { inputEl.value = sample; }
              runXrechnungAudit();
            });
          }
        })(btnId, map[btnId]);
      }
    }

    var fileInput = byId("xrFileInput");
    if (fileInput) {
      fileInput.addEventListener("change", function () {
        if (!fileInput.files || !fileInput.files[0]) { return; }
        var reader = new FileReader();
        reader.onload = function () {
          if (inputEl && typeof reader.result === "string") {
            inputEl.value = reader.result;
            runXrechnungAudit();
          }
        };
        reader.readAsText(fileInput.files[0]);
      });
    }

    var runBtn = byId("xrRunBtn");
    if (runBtn) { runBtn.addEventListener("click", runXrechnungAudit); }
    var strictEl = byId("xrStrictToggle");
    if (strictEl) { strictEl.addEventListener("change", runXrechnungAudit); }

    var mdBtn = byId("xrModeMdBtn");
    var jsonBtn = byId("xrModeJsonBtn");
    if (mdBtn) {
      mdBtn.addEventListener("click", function () {
        state.xrReportMode = "md";
        mdBtn.classList.add("active");
        if (jsonBtn) { jsonBtn.classList.remove("active"); }
        renderXrOutput();
      });
    }
    if (jsonBtn) {
      jsonBtn.addEventListener("click", function () {
        state.xrReportMode = "json";
        jsonBtn.classList.add("active");
        if (mdBtn) { mdBtn.classList.remove("active"); }
        renderXrOutput();
      });
    }
    var copyBtn = byId("xrCopyBtn");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var ta = byId("xrReportArea");
        if (ta) { copyText(ta.value); }
      });
    }
    var dlBtn = byId("xrDownloadBtn");
    if (dlBtn) {
      dlBtn.addEventListener("click", function () {
        var ta = byId("xrReportArea");
        if (!ta) { return; }
        var isJson = state.xrReportMode === "json";
        downloadFile(
          isJson ? "einvoice-audit-report.json" : "einvoice-audit-report.md",
          ta.value,
          isJson ? "application/json" : "text/markdown"
        );
      });
    }

    runXrechnungAudit();
  }

  // ---- Panel 2: DE Identifiers ----
  function renderDeOutput() {
    var ta = byId("deReportArea");
    if (!ta || !state.lastDeResult) { return; }
    if (state.deReportMode === "json") {
      ta.value = JSON.stringify(state.lastDeResult, null, 2);
    } else {
      ta.value = Engine.buildAuditMarkdownReport(state.lastDeResult);
    }
  }

  function runDeIdsAudit() {
    if (!Engine) { return; }
    var leitwegVal = byId("deLeitwegInput") ? byId("deLeitwegInput").value : "";
    var ustVal = byId("deUstInput") ? byId("deUstInput").value : "";
    var steuerVal = byId("deSteuerInput") ? byId("deSteuerInput").value : "";
    var ibanVal = byId("deIbanInput") ? byId("deIbanInput").value : "";

    var rLeitweg = Engine.validateLeitwegId(leitwegVal);
    var rUst = Engine.validateGermanUstId(ustVal);
    var rSteuer = Engine.validateGermanSteuerId(steuerVal);
    var rIban = Engine.validateGermanIban(ibanVal);

    var checks = [
      { id: "DE-LEITWEG", rule: "KoSIT Leitweg-ID (ISO 7064 Mod 97-10)", status: rLeitweg.valid ? "PASS" : "FAIL", detail: rLeitweg.detail },
      { id: "DE-USTID", rule: "USt-IdNr DE + 9 Digits (Mod 11, 10)", status: rUst.valid ? "PASS" : "FAIL", detail: rUst.detail },
      { id: "DE-STEUERID", rule: "Steuer-IdNr 11 Digits (§139b AO)", status: rSteuer.valid ? "PASS" : "FAIL", detail: rSteuer.detail },
      { id: "DE-IBAN", rule: "German IBAN 22 Chars (Mod 97)", status: rIban.valid ? "PASS" : "FAIL", detail: rIban.detail }
    ];

    var passCount = (rLeitweg.valid ? 1 : 0) + (rUst.valid ? 1 : 0) + (rSteuer.valid ? 1 : 0) + (rIban.valid ? 1 : 0);
    state.lastDeResult = {
      profileDetected: "German Tax & Routing Identifiers",
      status: passCount === 4 ? "PASS" : "FAIL",
      score: Math.round((passCount / 4) * 100),
      identifiers: { leitweg: rLeitweg, ustId: rUst, steuerId: rSteuer, iban: rIban },
      checks: checks
    };

    var updateKpi = function (valId, subId, res, okSub) {
      var el = byId(valId);
      if (el) {
        el.textContent = res.valid ? "VALID" : "INVALID";
        el.className = "kpi-value " + (res.valid ? "kpi-success" : "kpi-danger");
      }
      setText(subId, res.valid ? okSub : res.reasonCode);
    };

    updateKpi("deLeitwegValue", "deLeitwegSub", rLeitweg, rLeitweg.regionHint || "Verified");
    updateKpi("deUstValue", "deUstSub", rUst, "Check digit " + rUst.expectedCheckDigit);
    updateKpi("deSteuerValue", "deSteuerSub", rSteuer, "Check digit " + rSteuer.expectedCheckDigit);
    updateKpi("deIbanValue", "deIbanSub", rIban, "BLZ " + rIban.bankCode);

    renderChecksTable("deChecksBody", checks);
    renderDeOutput();
  }

  function initDeIdsPanel() {
    var validBtn = byId("dePresetValidBtn");
    var invalidBtn = byId("dePresetInvalidBtn");
    if (validBtn) {
      validBtn.addEventListener("click", function () {
        if (byId("deLeitwegInput")) { byId("deLeitwegInput").value = "04011000-1234512345-06"; }
        if (byId("deUstInput")) { byId("deUstInput").value = "DE298451230"; }
        if (byId("deSteuerInput")) { byId("deSteuerInput").value = "86095742719"; }
        if (byId("deIbanInput")) { byId("deIbanInput").value = "DE89370400440532013000"; }
        runDeIdsAudit();
      });
    }
    if (invalidBtn) {
      invalidBtn.addEventListener("click", function () {
        if (byId("deLeitwegInput")) { byId("deLeitwegInput").value = "991-00000-19"; }
        if (byId("deUstInput")) { byId("deUstInput").value = "DE111111118"; }
        if (byId("deSteuerInput")) { byId("deSteuerInput").value = "12345678901"; }
        if (byId("deIbanInput")) { byId("deIbanInput").value = "DE00370400440532013000"; }
        runDeIdsAudit();
      });
    }
    var runBtn = byId("deRunBtn");
    if (runBtn) { runBtn.addEventListener("click", runDeIdsAudit); }

    var mdBtn = byId("deModeMdBtn");
    var jsonBtn = byId("deModeJsonBtn");
    if (mdBtn) {
      mdBtn.addEventListener("click", function () {
        state.deReportMode = "md";
        mdBtn.classList.add("active");
        if (jsonBtn) { jsonBtn.classList.remove("active"); }
        renderDeOutput();
      });
    }
    if (jsonBtn) {
      jsonBtn.addEventListener("click", function () {
        state.deReportMode = "json";
        jsonBtn.classList.add("active");
        if (mdBtn) { mdBtn.classList.remove("active"); }
        renderDeOutput();
      });
    }
    var copyBtn = byId("deCopyBtn");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var ta = byId("deReportArea");
        if (ta) { copyText(ta.value); }
      });
    }
    var dlBtn = byId("deDownloadBtn");
    if (dlBtn) {
      dlBtn.addEventListener("click", function () {
        var ta = byId("deReportArea");
        if (!ta) { return; }
        var isJson = state.deReportMode === "json";
        downloadFile(
          isJson ? "de-tax-id-verification.json" : "de-tax-id-verification.md",
          ta.value,
          isJson ? "application/json" : "text/markdown"
        );
      });
    }

    runDeIdsAudit();
  }

  // ---- Panel 3: Japan Qualified Invoice System ----
  function populateJpForm(preset) {
    if (byId("jpTnumInput")) { byId("jpTnumInput").value = preset.tNumber || ""; }
    if (byId("jpIssuerInput")) { byId("jpIssuerInput").value = preset.issuerName || ""; }
    if (byId("jpRecipientInput")) { byId("jpRecipientInput").value = preset.recipientName || ""; }
    if (byId("jpDateInput")) { byId("jpDateInput").value = preset.issueDate || ""; }
    if (byId("jpTaxModeSelect")) { byId("jpTaxModeSelect").value = preset.taxMode || "excluded"; }
    if (byId("jpRoundingSelect")) { byId("jpRoundingSelect").value = preset.roundingMode || "floor"; }
    if (byId("jpSimplifiedToggle")) { byId("jpSimplifiedToggle").checked = Boolean(preset.isSimplifiedInvoice); }
    if (byId("jpSub10Input")) { byId("jpSub10Input").value = preset.declaredSubtotal10 !== undefined ? String(preset.declaredSubtotal10) : ""; }
    if (byId("jpTax10Input")) { byId("jpTax10Input").value = preset.declaredTax10 !== undefined ? String(preset.declaredTax10) : ""; }
    if (byId("jpSub8Input")) { byId("jpSub8Input").value = preset.declaredSubtotal8 !== undefined ? String(preset.declaredSubtotal8) : ""; }
    if (byId("jpTax8Input")) { byId("jpTax8Input").value = preset.declaredTax8 !== undefined ? String(preset.declaredTax8) : ""; }
    if (byId("jpGrandInput")) { byId("jpGrandInput").value = preset.declaredGrandTotal !== undefined ? String(preset.declaredGrandTotal) : ""; }
    if (byId("jpItemsInput")) { byId("jpItemsInput").value = JSON.stringify(preset.items || [], null, 2); }
  }

  function renderJpOutput() {
    var ta = byId("jpReportArea");
    if (!ta || !state.lastJpResult) { return; }
    if (state.jpReportMode === "json") {
      ta.value = JSON.stringify(state.lastJpResult, null, 2);
    } else {
      ta.value = Engine.buildAuditMarkdownReport(state.lastJpResult);
    }
  }

  function runJpAudit() {
    if (!Engine) { return; }
    var itemsRaw = byId("jpItemsInput") ? byId("jpItemsInput").value : "[]";
    var errBox = byId("jpErrorAlert");
    var parsedItems = [];
    try {
      parsedItems = JSON.parse(itemsRaw);
      if (!Array.isArray(parsedItems)) { throw new Error("Items JSON must be an array."); }
      if (errBox) {
        errBox.textContent = "";
        errBox.classList.add("hidden");
      }
    } catch (e) {
      if (errBox) {
        errBox.textContent = "Line Items JSON error: " + e.message;
        errBox.classList.remove("hidden");
      }
      return;
    }

    var res = Engine.auditJapanQualifiedInvoice({
      tNumber: byId("jpTnumInput") ? byId("jpTnumInput").value : "",
      issuerName: byId("jpIssuerInput") ? byId("jpIssuerInput").value : "",
      recipientName: byId("jpRecipientInput") ? byId("jpRecipientInput").value : "",
      issueDate: byId("jpDateInput") ? byId("jpDateInput").value : "",
      taxMode: byId("jpTaxModeSelect") ? byId("jpTaxModeSelect").value : "excluded",
      roundingMode: byId("jpRoundingSelect") ? byId("jpRoundingSelect").value : "floor",
      isSimplifiedInvoice: byId("jpSimplifiedToggle") ? byId("jpSimplifiedToggle").checked : false,
      declaredSubtotal10: byId("jpSub10Input") ? byId("jpSub10Input").value : "",
      declaredTax10: byId("jpTax10Input") ? byId("jpTax10Input").value : "",
      declaredSubtotal8: byId("jpSub8Input") ? byId("jpSub8Input").value : "",
      declaredTax8: byId("jpTax8Input") ? byId("jpTax8Input").value : "",
      declaredGrandTotal: byId("jpGrandInput") ? byId("jpGrandInput").value : "",
      items: parsedItems
    });
    state.lastJpResult = res;

    var stEl = byId("jpStatusValue");
    if (stEl) {
      stEl.textContent = res.status + " (" + res.score + "/100)";
      stEl.className = "kpi-value " + (res.status === "PASS" ? "kpi-success" : "kpi-danger");
    }
    setText("jpStatusSub", "Grand Total: ¥" + res.computed.grandTotal.toLocaleString("en-US"));

    var tEl = byId("jpTnumValue");
    if (tEl) {
      tEl.textContent = res.tNumberResult.valid ? "VALID" : "INVALID";
      tEl.className = "kpi-value " + (res.tNumberResult.valid ? "kpi-success" : "kpi-danger");
    }
    setText("jpTnumSub", res.tNumberResult.normalized || "Missing T-Number");
    setText("jpTax10Value", "¥" + res.computed.tax10.toLocaleString("en-US"));
    setText("jpTax10Sub", "Base ¥" + res.computed.subtotal10.toLocaleString("en-US") + " (per-line=" + res.computed.perLineTax10Sum + ")");
    setText("jpTax8Value", "¥" + res.computed.tax8.toLocaleString("en-US"));
    setText("jpTax8Sub", "Base ¥" + res.computed.subtotal8.toLocaleString("en-US") + " (per-line=" + res.computed.perLineTax8Sum + ")");

    renderChecksTable("jpChecksBody", res.checks || []);
    renderJpOutput();
  }

  function initJpPanel() {
    if (!Engine) { return; }
    var presets = Engine.getSamplePresets();
    populateJpForm(presets.jpValidPreset);

    var validBtn = byId("jpPresetValidBtn");
    var brokenBtn = byId("jpPresetBrokenBtn");
    var retailBtn = byId("jpPresetRetailBtn");
    if (validBtn) {
      validBtn.addEventListener("click", function () {
        populateJpForm(presets.jpValidPreset);
        runJpAudit();
      });
    }
    if (brokenBtn) {
      brokenBtn.addEventListener("click", function () {
        populateJpForm(presets.jpBrokenPreset);
        runJpAudit();
      });
    }
    if (retailBtn) {
      retailBtn.addEventListener("click", function () {
        populateJpForm({
          invoiceNumber: "JP-RETAIL-108",
          issueDate: "2026-12-10",
          issuerName: "Shibuya Espresso & Foods KK",
          tNumber: "T5201040109988",
          recipientName: "",
          isSimplifiedInvoice: true,
          taxMode: "included",
          roundingMode: "floor",
          declaredSubtotal10: 1100,
          declaredTax10: 100,
          declaredSubtotal8: 1080,
          declaredTax8: 80,
          declaredGrandTotal: 2180,
          items: [
            { name: "Dine-in Espresso Set (10%)", qty: 1, unitPrice: 1100, lineAmount: 1100, taxRate: 10, reducedRateMarked: false },
            { name: "Takeout Coffee Beans ※ (8% Reduced)", qty: 1, unitPrice: 1080, lineAmount: 1080, taxRate: 8, reducedRateMarked: true }
          ]
        });
        runJpAudit();
      });
    }

    var runBtn = byId("jpRunBtn");
    if (runBtn) { runBtn.addEventListener("click", runJpAudit); }

    var mdBtn = byId("jpModeMdBtn");
    var jsonBtn = byId("jpModeJsonBtn");
    if (mdBtn) {
      mdBtn.addEventListener("click", function () {
        state.jpReportMode = "md";
        mdBtn.classList.add("active");
        if (jsonBtn) { jsonBtn.classList.remove("active"); }
        renderJpOutput();
      });
    }
    if (jsonBtn) {
      jsonBtn.addEventListener("click", function () {
        state.jpReportMode = "json";
        jsonBtn.classList.add("active");
        if (mdBtn) { mdBtn.classList.remove("active"); }
        renderJpOutput();
      });
    }
    var copyBtn = byId("jpCopyBtn");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var ta = byId("jpReportArea");
        if (ta) { copyText(ta.value); }
      });
    }
    var dlBtn = byId("jpDownloadBtn");
    if (dlBtn) {
      dlBtn.addEventListener("click", function () {
        var ta = byId("jpReportArea");
        if (!ta) { return; }
        var isJson = state.jpReportMode === "json";
        downloadFile(
          isJson ? "jp-qualified-invoice-audit.json" : "jp-qualified-invoice-audit.md",
          ta.value,
          isJson ? "application/json" : "text/markdown"
        );
      });
    }

    runJpAudit();
  }

  function boot() {
    initTheme();

    var wb = byId("einvoiceWorkbench");
    var initialLang = "en";
    if (typeof document !== "undefined" && document.documentElement) {
      var htmlLang = document.documentElement.getAttribute("lang") || "en";
      if (htmlLang === "de" || htmlLang === "ja") { initialLang = htmlLang; }
    }
    applyLanguage(initialLang);

    var langBtnEn = byId("langBtnEn");
    var langBtnDe = byId("langBtnDe");
    var langBtnJa = byId("langBtnJa");
    if (langBtnEn) { langBtnEn.addEventListener("click", function () { applyLanguage("en"); }); }
    if (langBtnDe) { langBtnDe.addEventListener("click", function () { applyLanguage("de"); }); }
    if (langBtnJa) { langBtnJa.addEventListener("click", function () { applyLanguage("ja"); }); }

    if (wb) {
      var defaultTab = wb.getAttribute("data-default-tab") || "xrechnung";
      switchMode(defaultTab);
      var t1 = byId("modeTabXrechnung");
      var t2 = byId("modeTabDeIds");
      var t3 = byId("modeTabJpInvoice");
      if (t1) { t1.addEventListener("click", function () { switchMode("xrechnung"); }); }
      if (t2) { t2.addEventListener("click", function () { switchMode("deids"); }); }
      if (t3) { t3.addEventListener("click", function () { switchMode("jpinvoice"); }); }

      initXrechnungPanel();
      initDeIdsPanel();
      initJpPanel();
    }
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", boot);
    } else {
      boot();
    }
  }
})();
