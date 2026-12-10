/* Offline jsc/Node unit tests for EuDeJpEinvoiceEngine */
(function () {
  "use strict";

  var E = typeof globalThis !== "undefined" ? globalThis.EuDeJpEinvoiceEngine : null;
  if (!E) {
    throw new Error("EuDeJpEinvoiceEngine not loaded");
  }

  function assert(cond, msg) {
    if (!cond) {
      throw new Error("Assertion failed: " + msg);
    }
  }

  function assertEq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error("Assertion failed (" + msg + "): expected=" + JSON.stringify(expected) + " actual=" + JSON.stringify(actual));
    }
  }

  // Test 1: German USt-IdNr, Leitweg-ID, Steuer-IdNr, DE IBAN check digits
  (function testGermanIdentifiers() {
    var u1 = E.validateGermanUstId("DE298451230");
    assert(u1.valid, "DE298451230 should be valid");
    var u2 = E.validateGermanUstId("DE314159262");
    assert(u2.valid, "DE314159262 should be valid");
    var uBad = E.validateGermanUstId("DE111111118");
    assert(!uBad.valid, "DE111111118 should fail check digit");
    assertEq(uBad.expectedCheckDigit, 7, "DE11111111x expected check digit");

    var l1 = E.validateLeitwegId("04011000-1234512345-06");
    assert(l1.valid, "04011000-1234512345-06 should be valid");
    assertEq(l1.regionHint, "Bremen", "04 region hint");
    var l2 = E.validateLeitwegId("991-33001-88");
    assert(l2.valid, "991-33001-88 should be valid");
    var lBad = E.validateLeitwegId("991-00000-19");
    assert(!lBad.valid, "991-00000-19 should fail Mod 97-10");

    var ibanOk = E.validateGermanIban("DE89 3704 0044 0532 0130 00");
    assert(ibanOk.valid, "DE89370400440532013000 should be valid");
    assertEq(ibanOk.bankCode, "37040044", "IBAN bank code");

    var steuerBad = E.validateGermanSteuerId("12345678901");
    assert(!steuerBad.valid, "12345678901 has no repeated digit");
  })();

  // Test 2: Japan T-Number check digit & full-width normalization
  (function testJapanTNumber() {
    var t1 = E.validateJapanTNumber("T7000012050002");
    assert(t1.valid, "T7000012050002 should be valid");
    var t2 = E.validateJapanTNumber("Ｔ３１００００１２３４５６７");
    assert(t2.valid, "Full-width T3100001234567 should normalize and pass");
    assertEq(t2.normalized, "T3100001234567", "Normalized T-number");

    var tBad = E.validateJapanTNumber("T9100001234567");
    assert(!tBad.valid, "T9100001234567 should fail check digit");
    assertEq(tBad.expectedCheckDigit, 3, "Expected check digit 3");
  })();

  // Test 3: XRechnung 3.0 UBL, Peppol BIS 3.0 UBL, CII XML & Broken XRechnung audits
  (function testEinvoiceXmlAudits() {
    var presets = E.getSamplePresets();

    var xrPass = E.auditEinvoiceDocument(presets.xrechnungValidXml, { strictXRechnung: true });
    assertEq(xrPass.status, "PASS", "Valid XRechnung 3.0 UBL should PASS: " + JSON.stringify(xrPass.checks));
    assertEq(xrPass.score, 100, "Valid XRechnung score 100");
    assertEq(xrPass.computedLineSum, 1407.14, "Line sum 1407.14");

    var pepPass = E.auditEinvoiceDocument(presets.peppolValidXml, {});
    assertEq(pepPass.status, "PASS", "Valid Peppol BIS 3.0 should PASS");

    var ciiPass = E.auditEinvoiceDocument(presets.ciiValidXml, { strictXRechnung: true });
    assertEq(ciiPass.status, "PASS", "Valid CII XML should PASS");
    assertEq(ciiPass.model.invoiceId, "CII-2026-019", "CII invoice ID");

    var xrFail = E.auditEinvoiceDocument(presets.brokenXrechnungXml, { strictXRechnung: true });
    assertEq(xrFail.status, "FAIL", "Broken XRechnung should FAIL");
    assert(xrFail.counts.fail >= 4, "Broken XRechnung should flag multiple rule failures");

    var malformed = E.auditEinvoiceDocument("<Invoice><ID>123</CreditNote>", {});
    assertEq(malformed.status, "FAIL", "Malformed XML must FAIL");
  })();

  // Test 4: Japan Qualified Invoice 10% / 8% dual-tax single-per-rate rounding audit
  (function testJapanQualifiedInvoice() {
    var presets = E.getSamplePresets();

    var jpPass = E.auditJapanQualifiedInvoice(presets.jpValidPreset);
    assertEq(jpPass.status, "PASS", "Valid JP Qualified Invoice should PASS: " + JSON.stringify(jpPass.checks));
    assertEq(jpPass.computed.subtotal10, 10380, "10% subtotal");
    assertEq(jpPass.computed.tax10, 1038, "10% tax single rounding");
    assertEq(jpPass.computed.subtotal8, 2140, "8% subtotal");
    assertEq(jpPass.computed.tax8, 171, "8% tax single rounding");
    assertEq(jpPass.computed.grandTotal, 13729, "JP grand total");

    var jpFail = E.auditJapanQualifiedInvoice(presets.jpBrokenPreset);
    assertEq(jpFail.status, "FAIL", "Broken JP invoice should FAIL");
    var checkMap = {};
    for (var i = 0; i < jpFail.checks.length; i++) {
      checkMap[jpFail.checks[i].id] = jpFail.checks[i].status;
    }
    assertEq(checkMap["JP-INV-01"], "FAIL", "Bad T-number caught");
    assertEq(checkMap["JP-INV-04"], "FAIL", "Missing 8% reduced mark caught");
    assertEq(checkMap["JP-INV-06"], "FAIL", "Per-line rounding drift caught");

    var jpTaxIncluded = E.auditJapanQualifiedInvoice({
      invoiceNumber: "JP-INC-1",
      issueDate: "2026-12-10",
      issuerName: "Retail Store KK",
      tNumber: "T3100001234567",
      isSimplifiedInvoice: true,
      taxMode: "included",
      roundingMode: "floor",
      items: [
        { name: "Drink ※", qty: 1, unitPrice: 1080, lineAmount: 1080, taxRate: 8, reducedRateMarked: true },
        { name: "Supply", qty: 1, unitPrice: 1100, lineAmount: 1100, taxRate: 10, reducedRateMarked: false }
      ]
    });
    assertEq(jpTaxIncluded.status, "PASS", "Simplified tax-included JP invoice should PASS");
    assertEq(jpTaxIncluded.computed.tax8, 80, "Tax-included 8% = 80");
    assertEq(jpTaxIncluded.computed.tax10, 100, "Tax-included 10% = 100");
    assertEq(jpTaxIncluded.computed.grandTotal, 2180, "Tax-included grand total = 2180");
  })();

  // Test 5: Markdown & JSON report generation + EN 16931 JSON document audit
  (function testReportsAndJsonAudit() {
    var jsonInvoice = JSON.stringify({
      customizationId: "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0",
      invoiceId: "JSON-2026-01",
      issueDate: "2026-12-10",
      typeCode: "380",
      currency: "EUR",
      buyerReference: "991-33001-88",
      seller: { name: "Berlin Cloud GmbH", country: "DE", vatId: "DE298451230", endpointId: "billing@berlin.example" },
      buyer: { name: "Bund Agency", country: "DE" },
      lines: [{ id: "1", name: "SaaS", qty: 2, priceAmount: 500, lineExtensionAmount: 1000, vatCategory: "S", vatRate: 19 }],
      taxTotalAmount: 190,
      taxSubtotals: [{ taxableAmount: 1000, taxAmount: 190, category: "S", percent: 19 }],
      monetaryTotals: { lineExtensionAmount: 1000, taxExclusiveAmount: 1000, taxInclusiveAmount: 1190, payableAmount: 1190 }
    });
    var res = E.auditEinvoiceDocument(jsonInvoice, { strictXRechnung: true });
    assertEq(res.status, "PASS", "EN 16931 JSON invoice should PASS");
    var md = E.buildAuditMarkdownReport(res);
    assert(md.indexOf("# DevPulse E-Invoice Compliance Audit Report") !== -1, "Markdown header");
    assert(md.indexOf("BR-CO-16") !== -1, "Markdown includes BR-CO-16");
  })();

  print("ALL_JS_TESTS_PASSED=5");
})();
