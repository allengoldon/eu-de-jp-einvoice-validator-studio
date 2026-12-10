/*
 * DevPulse EU/DE & JP E-Invoice Compliance Engine
 * Pure zero-dependency JavaScript (runs in Browser and macOS JavaScriptCore jsc).
 * Strict CSP safe: zero network calls, safe DOM textContent/createElement only.
 */
(function (root) {
  "use strict";

  function roundCents(value) {
    return Math.round((Number(value) + 1e-12) * 100) / 100;
  }

  function formatMoney(value, currency) {
    var num = Number(value);
    if (!isFinite(num)) { num = 0; }
    if (currency === "JPY") {
      return "¥" + Math.round(num).toLocaleString("en-US");
    }
    return num.toFixed(2) + (currency ? " " + currency : "");
  }

  function decodeXmlEntities(text) {
    return String(text || "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#x([0-9a-fA-F]+);/g, function (_m, hex) {
        return String.fromCharCode(parseInt(hex, 16));
      })
      .replace(/&#([0-9]+);/g, function (_m, dec) {
        return String.fromCharCode(parseInt(dec, 10));
      })
      .replace(/&amp;/g, "&");
  }

  function parseXmlAttributes(attrText) {
    var attrs = {};
    var re = /([A-Za-z_][A-Za-z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    var match;
    while ((match = re.exec(attrText)) !== null) {
      attrs[match[1]] = decodeXmlEntities(match[2] !== undefined ? match[2] : match[3]);
    }
    return attrs;
  }

  function parseXmlDocument(xmlText) {
    var raw = String(xmlText || "").replace(/^\uFEFF/, "").trim();
    if (!raw) {
      return { ok: false, error: "Empty XML input.", root: null };
    }
    if (raw.charAt(0) !== "<") {
      return { ok: false, error: "XML document must start with '<'.", root: null };
    }

    var stack = [];
    var rootNode = null;
    var i = 0;
    var n = raw.length;

    while (i < n) {
      var lt = raw.indexOf("<", i);
      if (lt === -1) {
        var trailing = raw.slice(i).trim();
        if (trailing) {
          return { ok: false, error: "Unexpected text outside root element.", root: null };
        }
        break;
      }

      if (lt > i) {
        var textChunk = raw.slice(i, lt);
        if (stack.length > 0) {
          stack[stack.length - 1].textParts.push(decodeXmlEntities(textChunk));
        } else if (textChunk.trim()) {
          return { ok: false, error: "Unexpected character data before or after root element.", root: null };
        }
      }

      if (raw.slice(lt, lt + 4) === "<!--") {
        var endComment = raw.indexOf("-->", lt + 4);
        if (endComment === -1) {
          return { ok: false, error: "Unterminated XML comment.", root: null };
        }
        i = endComment + 3;
        continue;
      }

      if (raw.slice(lt, lt + 9) === "<![CDATA[") {
        var endCdata = raw.indexOf("]]>", lt + 9);
        if (endCdata === -1) {
          return { ok: false, error: "Unterminated CDATA section.", root: null };
        }
        if (stack.length > 0) {
          stack[stack.length - 1].textParts.push(raw.slice(lt + 9, endCdata));
        }
        i = endCdata + 3;
        continue;
      }

      if (raw.slice(lt, lt + 2) === "<?") {
        var endPi = raw.indexOf("?>", lt + 2);
        if (endPi === -1) {
          return { ok: false, error: "Unterminated XML processing instruction.", root: null };
        }
        i = endPi + 2;
        continue;
      }

      if (raw.slice(lt, lt + 2) === "<!") {
        var endDecl = raw.indexOf(">", lt + 2);
        if (endDecl === -1) {
          return { ok: false, error: "Unterminated XML declaration.", root: null };
        }
        i = endDecl + 1;
        continue;
      }

      var gt = -1;
      var inQuote = "";
      for (var k = lt + 1; k < n; k++) {
        var ch = raw.charAt(k);
        if (inQuote) {
          if (ch === inQuote) { inQuote = ""; }
        } else if (ch === '"' || ch === "'") {
          inQuote = ch;
        } else if (ch === ">") {
          gt = k;
          break;
        }
      }
      if (gt === -1) {
        return { ok: false, error: "Unclosed XML tag starting at index " + lt + ".", root: null };
      }

      var inner = raw.slice(lt + 1, gt).trim();
      if (!inner) {
        return { ok: false, error: "Empty XML tag <> encountered.", root: null };
      }

      if (inner.charAt(0) === "/") {
        var closeName = inner.slice(1).trim();
        if (stack.length === 0) {
          return { ok: false, error: "Unexpected closing tag </" + closeName + ">.", root: null };
        }
        var popped = stack.pop();
        if (popped.qName !== closeName) {
          return { ok: false, error: "Mismatched closing tag </" + closeName + "> for <" + popped.qName + ">.", root: null };
        }
        popped.text = popped.textParts.join("").trim();
        delete popped.textParts;
      } else {
        var selfClosing = false;
        if (inner.charAt(inner.length - 1) === "/") {
          selfClosing = true;
          inner = inner.slice(0, inner.length - 1).trim();
        }
        var spaceMatch = /\s/.exec(inner);
        var qName = spaceMatch ? inner.slice(0, spaceMatch.index) : inner;
        var attrStr = spaceMatch ? inner.slice(spaceMatch.index + 1) : "";
        if (!/^[A-Za-z_][A-Za-z0-9_.:-]*$/.test(qName)) {
          return { ok: false, error: "Invalid XML tag name: " + qName, root: null };
        }
        var colon = qName.indexOf(":");
        var node = {
          qName: qName,
          prefix: colon === -1 ? "" : qName.slice(0, colon),
          localName: colon === -1 ? qName : qName.slice(colon + 1),
          attrs: parseXmlAttributes(attrStr),
          children: [],
          textParts: [],
          text: ""
        };

        if (stack.length > 0) {
          stack[stack.length - 1].children.push(node);
        } else {
          if (rootNode !== null) {
            return { ok: false, error: "Multiple root elements found in XML document.", root: null };
          }
          rootNode = node;
        }

        if (selfClosing) {
          node.text = "";
          delete node.textParts;
        } else {
          stack.push(node);
        }
      }

      i = gt + 1;
    }

    if (stack.length > 0) {
      return { ok: false, error: "Unclosed XML tag <" + stack[stack.length - 1].qName + ">.", root: null };
    }
    if (!rootNode) {
      return { ok: false, error: "No root element found in XML document.", root: null };
    }
    return { ok: true, error: null, root: rootNode };
  }

  function findChild(node, localName) {
    if (!node || !node.children) { return null; }
    for (var i = 0; i < node.children.length; i++) {
      if (node.children[i].localName === localName) {
        return node.children[i];
      }
    }
    return null;
  }

  function findChildren(node, localName) {
    var out = [];
    if (!node || !node.children) { return out; }
    for (var i = 0; i < node.children.length; i++) {
      if (node.children[i].localName === localName) {
        out.push(node.children[i]);
      }
    }
    return out;
  }

  function findPath(node, localNames) {
    var cur = node;
    for (var i = 0; i < localNames.length; i++) {
      if (!cur) { return null; }
      cur = findChild(cur, localNames[i]);
    }
    return cur;
  }

  function pathText(node, localNames) {
    var target = findPath(node, localNames);
    return target && target.text ? target.text : "";
  }

  function parseAmount(value) {
    if (value === null || value === undefined || value === "") { return null; }
    var num = Number(String(value).replace(/,/g, "").trim());
    return isFinite(num) ? num : null;
  }

  function mod97NumericString(digitsStr) {
    var rem = 0;
    for (var i = 0; i < digitsStr.length; i++) {
      var code = digitsStr.charCodeAt(i) - 48;
      if (code < 0 || code > 9) { return -1; }
      rem = (rem * 10 + code) % 97;
    }
    return rem;
  }

  function mapAlnumToDigits(str) {
    var out = "";
    var upper = String(str || "").toUpperCase();
    for (var i = 0; i < upper.length; i++) {
      var ch = upper.charAt(i);
      var code = upper.charCodeAt(i);
      if (code >= 48 && code <= 57) {
        out += ch;
      } else if (code >= 65 && code <= 90) {
        out += String(code - 55);
      } else {
        return null;
      }
    }
    return out;
  }

  function validateGermanUstId(raw) {
    var normalized = String(raw || "").replace(/\s+/g, "").toUpperCase();
    if (!normalized) {
      return {
        valid: false,
        normalized: "",
        formatOk: false,
        checkDigitOk: false,
        expectedCheckDigit: null,
        actualCheckDigit: null,
        reasonCode: "EMPTY",
        detail: "USt-IdNr is empty."
      };
    }
    if (!/^DE[0-9]{9}$/.test(normalized)) {
      return {
        valid: false,
        normalized: normalized,
        formatOk: false,
        checkDigitOk: false,
        expectedCheckDigit: null,
        actualCheckDigit: null,
        reasonCode: "FORMAT_INVALID",
        detail: "German USt-IdNr must match DE followed by exactly 9 digits."
      };
    }
    var digitsStr = normalized.slice(2);
    var firstNonZero = digitsStr.charAt(0) !== "0";
    var product = 10;
    for (var i = 0; i < 8; i++) {
      var d = parseInt(digitsStr.charAt(i), 10);
      var sum = (d + product) % 10;
      if (sum === 0) { sum = 10; }
      product = (2 * sum) % 11;
    }
    var expected = (11 - product) % 10;
    var actual = parseInt(digitsStr.charAt(8), 10);
    var checkOk = expected === actual && firstNonZero;
    return {
      valid: checkOk,
      normalized: normalized,
      formatOk: firstNonZero,
      checkDigitOk: expected === actual,
      expectedCheckDigit: expected,
      actualCheckDigit: actual,
      reasonCode: checkOk ? "OK" : (!firstNonZero ? "LEADING_ZERO" : "CHECK_DIGIT_MISMATCH"),
      detail: checkOk
        ? "Valid German USt-IdNr (ISO/IEC 7064 Mod 11, 10 check digit " + expected + " verified)."
        : (!firstNonZero
            ? "First digit after DE cannot be 0."
            : "Check digit mismatch: expected " + expected + ", got " + actual + ".")
    };
  }

  var LEITWEG_REGION_HINTS = {
    "991": "Bund (Federal Authority)",
    "992": "Länder & Kommunen (OZG Central)",
    "993": "Länder / Test & Special Authorities",
    "01": "Schleswig-Holstein",
    "02": "Hamburg",
    "03": "Niedersachsen",
    "04": "Bremen",
    "05": "Nordrhein-Westfalen",
    "06": "Hessen",
    "07": "Rheinland-Pfalz",
    "08": "Baden-Württemberg",
    "09": "Bayern",
    "10": "Saarland",
    "11": "Berlin",
    "12": "Brandenburg",
    "13": "Mecklenburg-Vorpommern",
    "14": "Sachsen",
    "15": "Sachsen-Anhalt",
    "16": "Thüringen"
  };

  function validateLeitwegId(raw) {
    var normalized = String(raw || "").trim();
    if (!normalized) {
      return {
        valid: false,
        normalized: "",
        formatOk: false,
        checkDigitOk: false,
        coarseId: "",
        fineId: "",
        actualCheckDigits: "",
        expectedCheckDigits: "",
        regionHint: "",
        reasonCode: "EMPTY",
        detail: "Leitweg-ID is empty."
      };
    }

    var match = /^([0-9]{2,12})(?:-([A-Za-z0-9]{1,30}))?-([0-9]{2})$/.exec(normalized);
    if (!match) {
      return {
        valid: false,
        normalized: normalized,
        formatOk: false,
        checkDigitOk: false,
        coarseId: "",
        fineId: "",
        actualCheckDigits: "",
        expectedCheckDigits: "",
        regionHint: "",
        reasonCode: "FORMAT_INVALID",
        detail: "Expected KoSIT format <Coarse 2-12 digits>[-<Fine 1-30 alnum>]-<2 check digits>."
      };
    }

    var coarseId = match[1];
    var fineId = match[2] || "";
    var actualCheck = match[3];
    var mappedBase = mapAlnumToDigits(coarseId + fineId);
    if (mappedBase === null) {
      return {
        valid: false,
        normalized: normalized,
        formatOk: false,
        checkDigitOk: false,
        coarseId: coarseId,
        fineId: fineId,
        actualCheckDigits: actualCheck,
        expectedCheckDigits: "",
        regionHint: "",
        reasonCode: "CHAR_INVALID",
        detail: "Invalid character in Leitweg-ID."
      };
    }

    var remBase = mod97NumericString(mappedBase + "00");
    var expectedNum = 98 - remBase;
    var expectedCheck = (expectedNum < 10 ? "0" : "") + String(expectedNum);
    var fullRem = mod97NumericString(mappedBase + actualCheck);
    var checkOk = fullRem === 1 && actualCheck === expectedCheck;

    var prefix3 = coarseId.slice(0, 3);
    var prefix2 = coarseId.slice(0, 2);
    var regionHint = LEITWEG_REGION_HINTS[prefix3] || LEITWEG_REGION_HINTS[prefix2] || "German Public Authority";

    return {
      valid: checkOk,
      normalized: normalized,
      formatOk: true,
      checkDigitOk: checkOk,
      coarseId: coarseId,
      fineId: fineId,
      actualCheckDigits: actualCheck,
      expectedCheckDigits: expectedCheck,
      regionHint: regionHint,
      reasonCode: checkOk ? "OK" : "CHECK_DIGIT_MISMATCH",
      detail: checkOk
        ? "Valid KoSIT Leitweg-ID (" + regionHint + "; ISO 7064 Mod 97-10 check digits " + expectedCheck + " verified)."
        : "Check digits mismatch: expected " + expectedCheck + ", got " + actualCheck + " (Mod 97 remainder=" + fullRem + ")."
    };
  }

  function validateGermanSteuerId(raw) {
    var normalized = String(raw || "").replace(/[\s/-]+/g, "");
    if (!/^[0-9]{11}$/.test(normalized) || normalized.charAt(0) === "0") {
      return {
        valid: false,
        normalized: normalized,
        reasonCode: "FORMAT_INVALID",
        detail: "Steuer-IdNr (IdNr) must be 11 digits and cannot start with 0."
      };
    }
    var counts = {};
    for (var i = 0; i < 10; i++) {
      var ch = normalized.charAt(i);
      counts[ch] = (counts[ch] || 0) + 1;
    }
    var multiCount = 0;
    var multiVal = 0;
    for (var k in counts) {
      if (Object.prototype.hasOwnProperty.call(counts, k) && counts[k] > 1) {
        multiCount += 1;
        multiVal = counts[k];
      }
    }
    if (multiCount !== 1 || (multiVal !== 2 && multiVal !== 3)) {
      return {
        valid: false,
        normalized: normalized,
        reasonCode: "DIGIT_DISTRIBUTION_INVALID",
        detail: "First 10 digits of Steuer-IdNr must contain exactly one digit repeated 2 or 3 times."
      };
    }
    var product = 10;
    for (var j = 0; j < 10; j++) {
      var d = parseInt(normalized.charAt(j), 10);
      var sum = (d + product) % 10;
      if (sum === 0) { sum = 10; }
      product = (2 * sum) % 11;
    }
    var expected = (11 - product) % 10;
    var actual = parseInt(normalized.charAt(10), 10);
    var ok = expected === actual;
    return {
      valid: ok,
      normalized: normalized,
      expectedCheckDigit: expected,
      actualCheckDigit: actual,
      reasonCode: ok ? "OK" : "CHECK_DIGIT_MISMATCH",
      detail: ok
        ? "Valid German 11-digit Steuer-IdNr (check digit " + expected + " verified)."
        : "Steuer-IdNr check digit mismatch: expected " + expected + ", got " + actual + "."
    };
  }

  function validateGermanIban(raw) {
    var normalized = String(raw || "").replace(/\s+/g, "").toUpperCase();
    if (!/^DE[0-9]{20}$/.test(normalized)) {
      return {
        valid: false,
        normalized: normalized,
        bankCode: "",
        accountNumber: "",
        reasonCode: "FORMAT_INVALID",
        detail: "German IBAN must be DE followed by 20 digits (22 characters total)."
      };
    }
    var rearranged = normalized.slice(4) + "1314" + normalized.slice(2, 4);
    var rem = mod97NumericString(rearranged);
    var ok = rem === 1;
    var expectedNum = 98 - mod97NumericString(normalized.slice(4) + "131400");
    var expectedCheck = (expectedNum < 10 ? "0" : "") + String(expectedNum);
    return {
      valid: ok,
      normalized: normalized,
      bankCode: normalized.slice(4, 12),
      accountNumber: normalized.slice(12, 22),
      expectedCheckDigits: expectedCheck,
      actualCheckDigits: normalized.slice(2, 4),
      reasonCode: ok ? "OK" : "CHECK_DIGIT_MISMATCH",
      detail: ok
        ? "Valid DE IBAN (BLZ " + normalized.slice(4, 12) + ", Mod 97 check " + expectedCheck + " verified)."
        : "IBAN Mod 97 failed: expected check digits " + expectedCheck + ", got " + normalized.slice(2, 4) + "."
    };
  }

  function normalizeHalfWidthAscii(text) {
    return String(text || "").replace(/[\uFF01-\uFF5E]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0);
    });
  }

  function computeJapanCheckDigit(base12Digits) {
    if (!/^[0-9]{12}$/.test(base12Digits)) {
      return null;
    }
    var sum = 0;
    for (var idxFromRight = 1; idxFromRight <= 12; idxFromRight++) {
      var d = parseInt(base12Digits.charAt(12 - idxFromRight), 10);
      var weight = idxFromRight % 2 === 1 ? 1 : 2;
      sum += d * weight;
    }
    return {
      weightedSum: sum,
      mod9: sum % 9,
      checkDigit: 9 - (sum % 9)
    };
  }

  function validateJapanTNumber(raw) {
    var normalized = normalizeHalfWidthAscii(raw).replace(/[\s-]+/g, "").toUpperCase();
    if (!normalized) {
      return {
        valid: false,
        normalized: "",
        formatOk: false,
        checkDigitOk: false,
        actualCheckDigit: null,
        expectedCheckDigit: null,
        base12: "",
        weightedSum: 0,
        reasonCode: "EMPTY",
        detail: "Japan T-Number is empty."
      };
    }
    if (!/^T[0-9]{13}$/.test(normalized)) {
      return {
        valid: false,
        normalized: normalized,
        formatOk: false,
        checkDigitOk: false,
        actualCheckDigit: null,
        expectedCheckDigit: null,
        base12: "",
        weightedSum: 0,
        reasonCode: "FORMAT_INVALID",
        detail: "Japan Qualified Invoice registration number must be 'T' followed by 13 digits."
      };
    }

    var actualCheck = parseInt(normalized.charAt(1), 10);
    var base12 = normalized.slice(2);
    var calc = computeJapanCheckDigit(base12);
    var checkOk = actualCheck >= 1 && actualCheck <= 9 && calc !== null && actualCheck === calc.checkDigit;

    return {
      valid: checkOk,
      normalized: normalized,
      formatOk: true,
      checkDigitOk: checkOk,
      actualCheckDigit: actualCheck,
      expectedCheckDigit: calc ? calc.checkDigit : null,
      base12: base12,
      weightedSum: calc ? calc.weightedSum : 0,
      mod9: calc ? calc.mod9 : 0,
      reasonCode: checkOk ? "OK" : "CHECK_DIGIT_MISMATCH",
      detail: checkOk
        ? "Valid Japan NTA T-Number (" + normalized + "; weighted sum=" + calc.weightedSum + ", check digit 9 - (" + calc.weightedSum + " mod 9) = " + calc.checkDigit + ")."
        : "NTA check digit mismatch: expected " + calc.checkDigit + " (from 9 - (" + calc.weightedSum + " mod 9)), got " + actualCheck + "."
    };
  }

  function applyRounding(value, mode) {
    if (mode === "ceil") { return Math.ceil(value - 1e-9); }
    if (mode === "round") { return Math.round(value + 1e-9); }
    return Math.floor(value + 1e-9);
  }

  function auditJapanQualifiedInvoice(input) {
    var payload = input || {};
    var checks = [];
    var tResult = validateJapanTNumber(payload.tNumber || "");
    var taxMode = payload.taxMode === "included" ? "included" : "excluded";
    var roundingMode = payload.roundingMode === "round" || payload.roundingMode === "ceil" ? payload.roundingMode : "floor";
    var isSimplified = Boolean(payload.isSimplifiedInvoice);
    var items = Array.isArray(payload.items) ? payload.items : [];

    checks.push({
      id: "JP-INV-01",
      rule: "Issuer T-Number (T + 13 digits & NTA check digit)",
      status: tResult.valid ? "PASS" : "FAIL",
      detail: tResult.detail
    });

    var hasIssuer = Boolean(String(payload.issuerName || "").trim());
    var hasRecipient = Boolean(String(payload.recipientName || "").trim());
    var hasDate = /^\d{4}-\d{2}-\d{2}$/.test(String(payload.issueDate || "").trim());

    checks.push({
      id: "JP-INV-02",
      rule: "Issuer Name, Transaction Date & Recipient",
      status: hasIssuer && hasDate && (isSimplified || hasRecipient) ? "PASS" : "FAIL",
      detail: "Issuer=" + (hasIssuer ? "OK" : "MISSING") +
        ", IssueDate=" + (hasDate ? payload.issueDate : "INVALID/MISSING") +
        ", Recipient=" + (isSimplified ? "EXEMPT (Simplified Invoice)" : (hasRecipient ? "OK" : "MISSING"))
    });

    var subtotal10 = 0;
    var subtotal8 = 0;
    var subtotal0 = 0;
    var lineMathIssues = [];
    var unmarkedReduced = [];
    var perLineTax10Sum = 0;
    var perLineTax8Sum = 0;
    var hasExplicitLineTax = false;
    var explicitLineTax10 = 0;
    var explicitLineTax8 = 0;

    for (var i = 0; i < items.length; i++) {
      var item = items[i] || {};
      var qty = Number(item.qty || 0);
      var unitPrice = Number(item.unitPrice || 0);
      var lineAmount = item.lineAmount !== undefined && item.lineAmount !== null ? Number(item.lineAmount) : Math.round(qty * unitPrice);
      var rate = Number(item.taxRate);
      if (Math.abs(qty * unitPrice - lineAmount) > 1) {
        lineMathIssues.push("Line " + (i + 1) + " (" + (item.name || "Item") + "): qty*unitPrice=" + (qty * unitPrice) + " != lineAmount=" + lineAmount);
      }
      if (rate === 8) {
        subtotal8 += lineAmount;
        if (!item.reducedRateMarked) {
          unmarkedReduced.push("Line " + (i + 1) + " (" + (item.name || "Item") + ")");
        }
        var lt8 = taxMode === "included" ? applyRounding(lineAmount * 8 / 108, roundingMode) : applyRounding(lineAmount * 0.08, roundingMode);
        perLineTax8Sum += lt8;
        if (item.lineTaxOverride !== undefined && item.lineTaxOverride !== null && item.lineTaxOverride !== "") {
          hasExplicitLineTax = true;
          explicitLineTax8 += Number(item.lineTaxOverride);
        }
      } else if (rate === 10) {
        subtotal10 += lineAmount;
        var lt10 = taxMode === "included" ? applyRounding(lineAmount * 10 / 110, roundingMode) : applyRounding(lineAmount * 0.10, roundingMode);
        perLineTax10Sum += lt10;
        if (item.lineTaxOverride !== undefined && item.lineTaxOverride !== null && item.lineTaxOverride !== "") {
          hasExplicitLineTax = true;
          explicitLineTax10 += Number(item.lineTaxOverride);
        }
      } else {
        subtotal0 += lineAmount;
      }
    }

    checks.push({
      id: "JP-INV-03",
      rule: "Line Arithmetic & Item Presence",
      status: items.length > 0 && lineMathIssues.length === 0 ? "PASS" : "FAIL",
      detail: items.length === 0
        ? "No invoice line items supplied."
        : (lineMathIssues.length === 0 ? items.length + " line items verified cleanly." : lineMathIssues.join("; "))
    });

    checks.push({
      id: "JP-INV-04",
      rule: "8% Reduced Tax Rate Marker (※ 軽減税率対象)",
      status: subtotal8 === 0 || unmarkedReduced.length === 0 ? "PASS" : "FAIL",
      detail: subtotal8 === 0
        ? "No 8% reduced-rate lines present."
        : (unmarkedReduced.length === 0 ? "All 8% reduced-rate items carry the ※ reduced-rate indicator." : "Missing ※ indicator on 8% items: " + unmarkedReduced.join(", "))
    });

    var expectedTax10 = taxMode === "included"
      ? applyRounding(subtotal10 * 10 / 110, roundingMode)
      : applyRounding(subtotal10 * 0.10, roundingMode);
    var expectedTax8 = taxMode === "included"
      ? applyRounding(subtotal8 * 8 / 108, roundingMode)
      : applyRounding(subtotal8 * 0.08, roundingMode);

    var expectedTotal10 = taxMode === "included" ? subtotal10 : subtotal10 + expectedTax10;
    var expectedTotal8 = taxMode === "included" ? subtotal8 : subtotal8 + expectedTax8;
    var expectedGrandTotal = expectedTotal10 + expectedTotal8 + subtotal0;

    var declaredSub10 = parseAmount(payload.declaredSubtotal10);
    var declaredTax10 = parseAmount(payload.declaredTax10);
    var declaredSub8 = parseAmount(payload.declaredSubtotal8);
    var declaredTax8 = parseAmount(payload.declaredTax8);
    var declaredGrand = parseAmount(payload.declaredGrandTotal);

    var subMismatch = [];
    if (declaredSub10 !== null && Math.round(declaredSub10) !== Math.round(subtotal10)) {
      subMismatch.push("10% base declared=" + declaredSub10 + " vs computed=" + subtotal10);
    }
    if (declaredSub8 !== null && Math.round(declaredSub8) !== Math.round(subtotal8)) {
      subMismatch.push("8% base declared=" + declaredSub8 + " vs computed=" + subtotal8);
    }
    checks.push({
      id: "JP-INV-05",
      rule: "10% / 8% Tax-Rate Separated Subtotals",
      status: subMismatch.length === 0 ? "PASS" : "FAIL",
      detail: subMismatch.length === 0
        ? "10% base=" + formatMoney(subtotal10, "JPY") + ", 8% base=" + formatMoney(subtotal8, "JPY") + ", 0%/Exempt=" + formatMoney(subtotal0, "JPY")
        : subMismatch.join("; ")
    });

    var taxMismatch = [];
    if (declaredTax10 !== null && Math.round(declaredTax10) !== expectedTax10) {
      taxMismatch.push("10% tax declared=" + declaredTax10 + " vs NTA single-rounding=" + expectedTax10);
    }
    if (declaredTax8 !== null && Math.round(declaredTax8) !== expectedTax8) {
      taxMismatch.push("8% tax declared=" + declaredTax8 + " vs NTA single-rounding=" + expectedTax8);
    }
    var perLineDriftDetected =
      (declaredTax10 !== null && Math.round(declaredTax10) !== expectedTax10 && Math.round(declaredTax10) === perLineTax10Sum) ||
      (declaredTax8 !== null && Math.round(declaredTax8) !== expectedTax8 && Math.round(declaredTax8) === perLineTax8Sum) ||
      (hasExplicitLineTax && (explicitLineTax10 !== expectedTax10 || explicitLineTax8 !== expectedTax8));

    checks.push({
      id: "JP-INV-06",
      rule: "NTA Single-Rounding-Per-Tax-Rate Rule (税率ごとの1回端数処理)",
      status: taxMismatch.length === 0 && !perLineDriftDetected ? "PASS" : "FAIL",
      detail: taxMismatch.length === 0 && !perLineDriftDetected
        ? "10% tax=" + formatMoney(expectedTax10, "JPY") + ", 8% tax=" + formatMoney(expectedTax8, "JPY") + " (rounding=" + roundingMode + ", 1x per rate)."
        : (perLineDriftDetected
            ? "Per-line tax rounding violation detected! NTA requires rounding once per tax rate (10%=" + expectedTax10 + " vs per-line sum=" + perLineTax10Sum + "; 8%=" + expectedTax8 + " vs per-line sum=" + perLineTax8Sum + ")."
            : taxMismatch.join("; "))
    });

    var grandOk = declaredGrand === null || Math.round(declaredGrand) === Math.round(expectedGrandTotal);
    checks.push({
      id: "JP-INV-07",
      rule: "Grand Total Reconciliation",
      status: grandOk ? "PASS" : "FAIL",
      detail: grandOk
        ? "Grand Total=" + formatMoney(expectedGrandTotal, "JPY")
        : "Declared grand total=" + declaredGrand + " vs computed=" + expectedGrandTotal
    });

    var passCount = 0;
    var failCount = 0;
    for (var c = 0; c < checks.length; c++) {
      if (checks[c].status === "PASS") { passCount += 1; } else { failCount += 1; }
    }
    var score = Math.round((passCount / checks.length) * 100);
    return {
      standard: "JP Qualified Invoice System (インボイス制度)",
      status: failCount === 0 ? "PASS" : "FAIL",
      score: score,
      tNumberResult: tResult,
      taxMode: taxMode,
      roundingMode: roundingMode,
      computed: {
        subtotal10: subtotal10,
        tax10: expectedTax10,
        subtotal8: subtotal8,
        tax8: expectedTax8,
        subtotal0: subtotal0,
        grandTotal: expectedGrandTotal,
        perLineTax10Sum: perLineTax10Sum,
        perLineTax8Sum: perLineTax8Sum
      },
      checks: checks
    };
  }

  function extractUblModel(root) {
    var rootType = root.localName; // Invoice or CreditNote
    var isCreditNote = rootType === "CreditNote";
    var lineTag = isCreditNote ? "CreditNoteLine" : "InvoiceLine";
    var qtyTag = isCreditNote ? "CreditedQuantity" : "InvoicedQuantity";

    var profileId = pathText(root, ["ProfileID"]);
    var customizationId = pathText(root, ["CustomizationID"]);
    var invoiceId = pathText(root, ["ID"]);
    var issueDate = pathText(root, ["IssueDate"]);
    var dueDate = pathText(root, ["DueDate"]);
    var typeCode = pathText(root, [isCreditNote ? "CreditNoteTypeCode" : "InvoiceTypeCode"]);
    var currency = pathText(root, ["DocumentCurrencyCode"]);
    var buyerRef = pathText(root, ["BuyerReference"]);

    var sellerParty = findPath(root, ["AccountingSupplierParty", "Party"]);
    var sellerName = pathText(sellerParty, ["PartyLegalEntity", "RegistrationName"]) ||
      pathText(sellerParty, ["PartyName", "Name"]);
    var sellerCountry = pathText(sellerParty, ["PostalAddress", "Country", "IdentificationCode"]);
    var sellerEndpointNode = findChild(sellerParty, "EndpointID");
    var sellerEndpoint = sellerEndpointNode ? sellerEndpointNode.text : "";
    var sellerEndpointScheme = sellerEndpointNode && sellerEndpointNode.attrs ? (sellerEndpointNode.attrs.schemeID || "") : "";

    var sellerTaxIds = findChildren(sellerParty, "PartyTaxScheme");
    var sellerVatId = "";
    var sellerTaxNumber = "";
    for (var st = 0; st < sellerTaxIds.length; st++) {
      var schemeId = pathText(sellerTaxIds[st], ["TaxScheme", "ID"]);
      var compId = pathText(sellerTaxIds[st], ["CompanyID"]);
      if (schemeId === "VAT" && !sellerVatId) {
        sellerVatId = compId;
      } else if (compId) {
        sellerTaxNumber = compId;
      }
    }

    var buyerParty = findPath(root, ["AccountingCustomerParty", "Party"]);
    var buyerName = pathText(buyerParty, ["PartyLegalEntity", "RegistrationName"]) ||
      pathText(buyerParty, ["PartyName", "Name"]);
    var buyerCountry = pathText(buyerParty, ["PostalAddress", "Country", "IdentificationCode"]);
    var buyerEndpointNode = findChild(buyerParty, "EndpointID");
    var buyerEndpoint = buyerEndpointNode ? buyerEndpointNode.text : "";
    var buyerTaxIds = findChildren(buyerParty, "PartyTaxScheme");
    var buyerVatId = "";
    for (var bt = 0; bt < buyerTaxIds.length; bt++) {
      if (pathText(buyerTaxIds[bt], ["TaxScheme", "ID"]) === "VAT") {
        buyerVatId = pathText(buyerTaxIds[bt], ["CompanyID"]);
      }
    }

    var lines = [];
    var lineNodes = findChildren(root, lineTag);
    for (var i = 0; i < lineNodes.length; i++) {
      var ln = lineNodes[i];
      var qtyNode = findChild(ln, qtyTag);
      var qty = parseAmount(qtyNode ? qtyNode.text : "");
      var unitCode = qtyNode && qtyNode.attrs ? (qtyNode.attrs.unitCode || "") : "";
      var lineNet = parseAmount(pathText(ln, ["LineExtensionAmount"]));
      var priceAmount = parseAmount(pathText(ln, ["Price", "PriceAmount"]));
      var baseQty = parseAmount(pathText(ln, ["Price", "BaseQuantity"]));
      if (baseQty === null || baseQty === 0) { baseQty = 1; }
      var lineAllowance = 0;
      var lineCharge = 0;
      var acNodes = findChildren(ln, "AllowanceCharge");
      for (var ac = 0; ac < acNodes.length; ac++) {
        var ind = pathText(acNodes[ac], ["ChargeIndicator"]).toLowerCase() === "true";
        var amt = parseAmount(pathText(acNodes[ac], ["Amount"])) || 0;
        if (ind) { lineCharge += amt; } else { lineAllowance += amt; }
      }
      var vatCat = pathText(ln, ["Item", "ClassifiedTaxCategory", "ID"]);
      var vatRate = parseAmount(pathText(ln, ["Item", "ClassifiedTaxCategory", "Percent"]));
      lines.push({
        id: pathText(ln, ["ID"]) || String(i + 1),
        name: pathText(ln, ["Item", "Name"]),
        qty: qty,
        unitCode: unitCode,
        priceAmount: priceAmount,
        baseQty: baseQty,
        lineAllowance: lineAllowance,
        lineCharge: lineCharge,
        lineExtensionAmount: lineNet,
        vatCategory: vatCat,
        vatRate: vatRate
      });
    }

    var docAllowance = 0;
    var docCharge = 0;
    var docAcNodes = findChildren(root, "AllowanceCharge");
    for (var da = 0; da < docAcNodes.length; da++) {
      var dInd = pathText(docAcNodes[da], ["ChargeIndicator"]).toLowerCase() === "true";
      var dAmt = parseAmount(pathText(docAcNodes[da], ["Amount"])) || 0;
      if (dInd) { docCharge += dAmt; } else { docAllowance += dAmt; }
    }

    var taxTotalNode = findChild(root, "TaxTotal");
    var docTaxAmount = parseAmount(pathText(taxTotalNode, ["TaxAmount"]));
    var taxSubtotals = [];
    var subNodes = findChildren(taxTotalNode, "TaxSubtotal");
    for (var ts = 0; ts < subNodes.length; ts++) {
      taxSubtotals.push({
        taxableAmount: parseAmount(pathText(subNodes[ts], ["TaxableAmount"])),
        taxAmount: parseAmount(pathText(subNodes[ts], ["TaxAmount"])),
        category: pathText(subNodes[ts], ["TaxCategory", "ID"]),
        percent: parseAmount(pathText(subNodes[ts], ["TaxCategory", "Percent"]))
      });
    }

    var lmt = findChild(root, "LegalMonetaryTotal");
    return {
      syntax: "UBL 2.1 " + rootType,
      profileId: profileId,
      customizationId: customizationId,
      invoiceId: invoiceId,
      issueDate: issueDate,
      dueDate: dueDate,
      typeCode: typeCode,
      currency: currency,
      buyerReference: buyerRef,
      seller: {
        name: sellerName,
        country: sellerCountry,
        vatId: sellerVatId,
        taxNumber: sellerTaxNumber,
        endpointId: sellerEndpoint,
        endpointScheme: sellerEndpointScheme
      },
      buyer: {
        name: buyerName,
        country: buyerCountry,
        vatId: buyerVatId,
        endpointId: buyerEndpoint
      },
      lines: lines,
      docAllowanceSum: docAllowance,
      docChargeSum: docCharge,
      taxTotalAmount: docTaxAmount,
      taxSubtotals: taxSubtotals,
      monetaryTotals: {
        lineExtensionAmount: parseAmount(pathText(lmt, ["LineExtensionAmount"])),
        allowanceTotalAmount: parseAmount(pathText(lmt, ["AllowanceTotalAmount"])) || 0,
        chargeTotalAmount: parseAmount(pathText(lmt, ["ChargeTotalAmount"])) || 0,
        taxExclusiveAmount: parseAmount(pathText(lmt, ["TaxExclusiveAmount"])),
        taxInclusiveAmount: parseAmount(pathText(lmt, ["TaxInclusiveAmount"])),
        prepaidAmount: parseAmount(pathText(lmt, ["PrepaidAmount"])) || 0,
        payableRoundingAmount: parseAmount(pathText(lmt, ["PayableRoundingAmount"])) || 0,
        payableAmount: parseAmount(pathText(lmt, ["PayableAmount"]))
      }
    };
  }

  function extractCiiModel(root) {
    var ctx = findChild(root, "ExchangedDocumentContext");
    var header = findChild(root, "ExchangedDocument");
    var tx = findChild(root, "SupplyChainTradeTransaction");
    var agreement = findChild(tx, "ApplicableHeaderTradeAgreement");
    var settlement = findChild(tx, "ApplicableHeaderTradeSettlement");

    var sellerNode = findChild(agreement, "SellerTradeParty");
    var buyerNode = findChild(agreement, "BuyerTradeParty");
    var sellerTaxRegs = findChildren(sellerNode, "SpecifiedTaxRegistration");
    var sellerVatId = "";
    var sellerTaxNumber = "";
    for (var i = 0; i < sellerTaxRegs.length; i++) {
      var idNode = findChild(sellerTaxRegs[i], "ID");
      var sch = idNode && idNode.attrs ? (idNode.attrs.schemeID || "") : "";
      if (sch === "VA" && !sellerVatId) {
        sellerVatId = idNode.text;
      } else if (idNode && idNode.text) {
        sellerTaxNumber = idNode.text;
      }
    }

    var issueStr = pathText(header, ["IssueDateTime", "DateTimeString"]);
    if (/^\d{8}$/.test(issueStr)) {
      issueStr = issueStr.slice(0, 4) + "-" + issueStr.slice(4, 6) + "-" + issueStr.slice(6, 8);
    }

    var lines = [];
    var lineItems = findChildren(tx, "IncludedSupplyChainTradeLineItem");
    for (var li = 0; li < lineItems.length; li++) {
      var item = lineItems[li];
      var lineDoc = findChild(item, "AssociatedDocumentLineDocument");
      var prod = findChild(item, "SpecifiedTradeProduct");
      var lineAgr = findChild(item, "SpecifiedLineTradeAgreement");
      var lineDel = findChild(item, "SpecifiedLineTradeDelivery");
      var lineSet = findChild(item, "SpecifiedLineTradeSettlement");
      var qtyNode = findChild(lineDel, "BilledQuantity");
      lines.push({
        id: pathText(lineDoc, ["LineID"]) || String(li + 1),
        name: pathText(prod, ["Name"]),
        qty: parseAmount(qtyNode ? qtyNode.text : ""),
        unitCode: qtyNode && qtyNode.attrs ? (qtyNode.attrs.unitCode || "") : "",
        priceAmount: parseAmount(pathText(lineAgr, ["NetPriceProductTradePrice", "ChargeAmount"])),
        baseQty: parseAmount(pathText(lineAgr, ["NetPriceProductTradePrice", "BasisQuantity"])) || 1,
        lineAllowance: 0,
        lineCharge: 0,
        lineExtensionAmount: parseAmount(pathText(lineSet, ["SpecifiedTradeSettlementLineMonetarySummation", "LineTotalAmount"])),
        vatCategory: pathText(lineSet, ["ApplicableTradeTax", "CategoryCode"]),
        vatRate: parseAmount(pathText(lineSet, ["ApplicableTradeTax", "RateApplicablePercent"]))
      });
    }

    var taxSubtotals = [];
    var tradeTaxes = findChildren(settlement, "ApplicableTradeTax");
    for (var tt = 0; tt < tradeTaxes.length; tt++) {
      taxSubtotals.push({
        taxableAmount: parseAmount(pathText(tradeTaxes[tt], ["BasisAmount"])),
        taxAmount: parseAmount(pathText(tradeTaxes[tt], ["CalculatedAmount"])),
        category: pathText(tradeTaxes[tt], ["CategoryCode"]),
        percent: parseAmount(pathText(tradeTaxes[tt], ["RateApplicablePercent"]))
      });
    }

    var sumNode = findChild(settlement, "SpecifiedTradeSettlementHeaderMonetarySummation");
    return {
      syntax: "UN/CEFACT CII (D16B)",
      profileId: pathText(ctx, ["BusinessProcessSpecifiedDocumentContextParameter", "ID"]),
      customizationId: pathText(ctx, ["GuidelineSpecifiedDocumentContextParameter", "ID"]),
      invoiceId: pathText(header, ["ID"]),
      issueDate: issueStr,
      dueDate: "",
      typeCode: pathText(header, ["TypeCode"]),
      currency: pathText(settlement, ["InvoiceCurrencyCode"]),
      buyerReference: pathText(agreement, ["BuyerReference"]),
      seller: {
        name: pathText(sellerNode, ["Name"]),
        country: pathText(sellerNode, ["PostalTradeAddress", "CountryID"]),
        vatId: sellerVatId,
        taxNumber: sellerTaxNumber,
        endpointId: pathText(sellerNode, ["URIUniversalCommunication", "URIID"]),
        endpointScheme: ""
      },
      buyer: {
        name: pathText(buyerNode, ["Name"]),
        country: pathText(buyerNode, ["PostalTradeAddress", "CountryID"]),
        vatId: pathText(buyerNode, ["SpecifiedTaxRegistration", "ID"]),
        endpointId: pathText(buyerNode, ["URIUniversalCommunication", "URIID"])
      },
      lines: lines,
      docAllowanceSum: 0,
      docChargeSum: 0,
      taxTotalAmount: parseAmount(pathText(sumNode, ["TaxTotalAmount"])),
      taxSubtotals: taxSubtotals,
      monetaryTotals: {
        lineExtensionAmount: parseAmount(pathText(sumNode, ["LineTotalAmount"])),
        allowanceTotalAmount: parseAmount(pathText(sumNode, ["AllowanceTotalAmount"])) || 0,
        chargeTotalAmount: parseAmount(pathText(sumNode, ["ChargeTotalAmount"])) || 0,
        taxExclusiveAmount: parseAmount(pathText(sumNode, ["TaxBasisTotalAmount"])),
        taxInclusiveAmount: parseAmount(pathText(sumNode, ["GrandTotalAmount"])),
        prepaidAmount: parseAmount(pathText(sumNode, ["TotalPrepaidAmount"])) || 0,
        payableRoundingAmount: parseAmount(pathText(sumNode, ["RoundingAmount"])) || 0,
        payableAmount: parseAmount(pathText(sumNode, ["DuePayableAmount"]))
      }
    };
  }

  function auditEinvoiceDocument(rawInput, options) {
    var opts = options || {};
    var text = String(rawInput || "").trim();
    if (!text) {
      return {
        ok: false,
        status: "FAIL",
        score: 0,
        syntax: "UNKNOWN",
        profileDetected: "None",
        error: "Input document is empty.",
        checks: [],
        model: null
      };
    }

    var model = null;
    if (text.charAt(0) === "{") {
      try {
        var parsedJson = JSON.parse(text);
        model = {
          syntax: parsedJson.syntax || "EN 16931 JSON",
          profileId: parsedJson.profileId || "",
          customizationId: parsedJson.customizationId || "",
          invoiceId: parsedJson.invoiceId || "",
          issueDate: parsedJson.issueDate || "",
          dueDate: parsedJson.dueDate || "",
          typeCode: String(parsedJson.typeCode || ""),
          currency: parsedJson.currency || "",
          buyerReference: parsedJson.buyerReference || "",
          seller: parsedJson.seller || {},
          buyer: parsedJson.buyer || {},
          lines: Array.isArray(parsedJson.lines) ? parsedJson.lines : [],
          docAllowanceSum: 0,
          docChargeSum: 0,
          taxTotalAmount: parseAmount(parsedJson.taxTotalAmount),
          taxSubtotals: Array.isArray(parsedJson.taxSubtotals) ? parsedJson.taxSubtotals : [],
          monetaryTotals: parsedJson.monetaryTotals || {}
        };
      } catch (e) {
        return {
          ok: false,
          status: "FAIL",
          score: 0,
          syntax: "JSON",
          profileDetected: "Malformed JSON",
          error: "JSON syntax error: " + e.message,
          checks: [{ id: "SYNTAX-01", rule: "Well-formed XML/JSON", status: "FAIL", detail: e.message }],
          model: null
        };
      }
    } else {
      var xmlParsed = parseXmlDocument(text);
      if (!xmlParsed.ok) {
        return {
          ok: false,
          status: "FAIL",
          score: 0,
          syntax: "XML",
          profileDetected: "Malformed XML",
          error: xmlParsed.error,
          checks: [{ id: "SYNTAX-01", rule: "Well-formed XML/JSON", status: "FAIL", detail: xmlParsed.error }],
          model: null
        };
      }
      var root = xmlParsed.root;
      if (root.localName === "Invoice" || root.localName === "CreditNote") {
        model = extractUblModel(root);
      } else if (root.localName === "CrossIndustryInvoice") {
        model = extractCiiModel(root);
      } else {
        return {
          ok: false,
          status: "FAIL",
          score: 0,
          syntax: "XML (" + root.localName + ")",
          profileDetected: "Unsupported Root",
          error: "Unsupported XML root <" + root.localName + ">. Expected UBL Invoice/CreditNote or CII CrossIndustryInvoice.",
          checks: [{ id: "SYNTAX-02", rule: "Supported E-Invoice Root", status: "FAIL", detail: "Found <" + root.localName + ">" }],
          model: null
        };
      }
    }

    var cust = String(model.customizationId || "");
    var isXRechnung = /xrechnung/i.test(cust) || opts.strictXRechnung === true;
    var isPeppol = /peppol/i.test(cust);
    var profileDetected = isXRechnung
      ? "XRechnung (EN 16931 DE)"
      : (isPeppol ? "Peppol BIS Billing 3.0" : (cust ? "EN 16931 / Custom" : "Unspecified EN 16931"));

    var checks = [];
    checks.push({
      id: "SYNTAX-01",
      rule: "Well-formed XML/JSON & Root Schema",
      status: "PASS",
      detail: "Parsed " + model.syntax + " cleanly with " + model.lines.length + " line item(s)."
    });

    // BT-24 Specification identifier
    var hasEn16931 = cust.indexOf("urn:cen.eu:en16931:2017") !== -1;
    checks.push({
      id: "BR-01",
      rule: "BT-24 Specification / CustomizationID",
      status: cust ? (hasEn16931 ? "PASS" : "WARN") : "FAIL",
      detail: cust || "Missing BT-24 CustomizationID."
    });

    // Core metadata BT-1, BT-2, BT-3, BT-5
    var validDate = /^\d{4}-\d{2}-\d{2}$/.test(String(model.issueDate || ""));
    var validCurr = /^[A-Z]{3}$/.test(String(model.currency || ""));
    var validType = /^(380|381|384|389|326|751)$/.test(String(model.typeCode || ""));
    checks.push({
      id: "BR-02",
      rule: "BT-1 Invoice ID, BT-2 IssueDate, BT-3 TypeCode & BT-5 Currency",
      status: model.invoiceId && validDate && validCurr && validType ? "PASS" : "FAIL",
      detail: "ID=" + (model.invoiceId || "MISSING") +
        ", IssueDate=" + (validDate ? model.issueDate : "INVALID(" + (model.issueDate || "") + ")") +
        ", TypeCode=" + (validType ? model.typeCode : "INVALID(" + (model.typeCode || "") + ")") +
        ", Currency=" + (validCurr ? model.currency : "INVALID")
    });

    // BT-10 BuyerReference / Leitweg-ID
    var buyerRef = String(model.buyerReference || "").trim();
    var looksLikeLeitweg = /^[0-9]{2,12}(?:-[A-Za-z0-9]{1,30})?-[0-9]{2}$/.test(buyerRef);
    var leitwegRes = looksLikeLeitweg ? validateLeitwegId(buyerRef) : null;
    var br10Status = "PASS";
    var br10Detail = buyerRef;
    if (!buyerRef) {
      br10Status = isXRechnung ? "FAIL" : "WARN";
      br10Detail = "Missing BT-10 BuyerReference (mandatory in XRechnung).";
    } else if (looksLikeLeitweg) {
      br10Status = leitwegRes.valid ? "PASS" : "FAIL";
      br10Detail = leitwegRes.detail;
    } else {
      br10Status = "PASS";
      br10Detail = "BuyerReference='" + buyerRef + "' present (non-Leitweg PO/reference string).";
    }
    checks.push({
      id: "BR-DE-15",
      rule: "BT-10 BuyerReference / German Leitweg-ID",
      status: br10Status,
      detail: br10Detail
    });

    // Seller BG-4 & German USt-IdNr
    var s = model.seller || {};
    var sellerVat = String(s.vatId || "").trim().toUpperCase();
    var sellerUstCheck = sellerVat.indexOf("DE") === 0 ? validateGermanUstId(sellerVat) : null;
    var sellerOk = Boolean(s.name && s.country && (sellerVat || s.taxNumber));
    if (sellerUstCheck && !sellerUstCheck.valid) { sellerOk = false; }
    checks.push({
      id: "BG-04",
      rule: "Seller BG-4 Identity & Tax ID (BT-31 USt-IdNr / BT-32)",
      status: sellerOk ? "PASS" : "FAIL",
      detail: "Seller=" + (s.name || "MISSING") +
        ", Country=" + (s.country || "MISSING") +
        ", Tax=" + (sellerUstCheck ? sellerUstCheck.detail : (sellerVat || s.taxNumber || "MISSING BT-31/BT-32")) +
        (s.endpointId ? ", Endpoint=" + s.endpointId : " (WARN: Missing BT-34 EndpointID)")
    });

    // Buyer BG-7
    var b = model.buyer || {};
    var buyerVat = String(b.vatId || "").trim().toUpperCase();
    var buyerUstCheck = buyerVat.indexOf("DE") === 0 ? validateGermanUstId(buyerVat) : null;
    var buyerOk = Boolean(b.name && b.country) && (!buyerUstCheck || buyerUstCheck.valid);
    checks.push({
      id: "BG-07",
      rule: "Buyer BG-7 Identity & Endpoint (BT-44/49/55)",
      status: buyerOk ? "PASS" : "FAIL",
      detail: "Buyer=" + (b.name || "MISSING") +
        ", Country=" + (b.country || "MISSING") +
        (buyerUstCheck ? ", VAT=" + buyerUstCheck.detail : (buyerVat ? ", VAT=" + buyerVat : "")) +
        (b.endpointId ? ", Endpoint=" + b.endpointId : "")
    });

    // Lines BG-25 & Line Math
    var lineSum = 0;
    var lineFailures = [];
    var categorySums = {};
    for (var idx = 0; idx < model.lines.length; idx++) {
      var ln = model.lines[idx];
      var lNet = parseAmount(ln.lineExtensionAmount);
      var lQty = parseAmount(ln.qty);
      var lPrice = parseAmount(ln.priceAmount);
      var lBase = parseAmount(ln.baseQty) || 1;
      if (lNet === null || lQty === null || lPrice === null) {
        lineFailures.push("Line " + ln.id + ": missing numeric quantity, price, or LineExtensionAmount.");
      } else {
        var expectedLineNet = roundCents((lQty * (lPrice / lBase)) - (ln.lineAllowance || 0) + (ln.lineCharge || 0));
        if (Math.abs(expectedLineNet - lNet) > 0.02) {
          lineFailures.push("Line " + ln.id + " (" + (ln.name || "") + "): expected net " + expectedLineNet.toFixed(2) + " != declared " + lNet.toFixed(2));
        }
        lineSum += lNet;
      }
      var catKey = (ln.vatCategory || "?") + ":" + (ln.vatRate !== null && ln.vatRate !== undefined ? Number(ln.vatRate).toFixed(2) : "?");
      categorySums[catKey] = roundCents((categorySums[catKey] || 0) + (lNet || 0));
    }
    lineSum = roundCents(lineSum);

    checks.push({
      id: "BG-25",
      rule: "Line Items Math & VAT Categories (" + model.lines.length + " lines)",
      status: model.lines.length > 0 && lineFailures.length === 0 ? "PASS" : "FAIL",
      detail: model.lines.length === 0
        ? "At least 1 invoice line is required (BR-16)."
        : (lineFailures.length === 0 ? "All " + model.lines.length + " line calculations match sum " + formatMoney(lineSum, model.currency) + "." : lineFailures.join(" | "))
    });

    // Monetary Totals BR-CO-10/13/14/15/16
    var m = model.monetaryTotals || {};
    var lmtLineExt = parseAmount(m.lineExtensionAmount);
    var lmtAllow = parseAmount(m.allowanceTotalAmount) || 0;
    var lmtCharge = parseAmount(m.chargeTotalAmount) || 0;
    var lmtTaxExcl = parseAmount(m.taxExclusiveAmount);
    var lmtTaxIncl = parseAmount(m.taxInclusiveAmount);
    var lmtPrepaid = parseAmount(m.prepaidAmount) || 0;
    var lmtRounding = parseAmount(m.payableRoundingAmount) || 0;
    var lmtPayable = parseAmount(m.payableAmount);
    var docTax = parseAmount(model.taxTotalAmount);

    var br10Ok = lmtLineExt !== null && Math.abs(lineSum - lmtLineExt) <= 0.02;
    checks.push({
      id: "BR-CO-10",
      rule: "Sum of Line Nets = LegalMonetaryTotal.LineExtensionAmount",
      status: br10Ok ? "PASS" : "FAIL",
      detail: "Computed lines sum=" + roundCents(lineSum).toFixed(2) + ", declared BT-106=" + (lmtLineExt !== null ? lmtLineExt.toFixed(2) : "MISSING")
    });

    var expectedTaxExcl = lmtLineExt !== null ? roundCents(lmtLineExt - lmtAllow + lmtCharge) : null;
    var br13Ok = expectedTaxExcl !== null && lmtTaxExcl !== null && Math.abs(expectedTaxExcl - lmtTaxExcl) <= 0.02;
    checks.push({
      id: "BR-CO-13",
      rule: "TaxExclusiveAmount = LineExtension - Allowances + Charges",
      status: br13Ok ? "PASS" : "FAIL",
      detail: "Expected BT-109=" + (expectedTaxExcl !== null ? expectedTaxExcl.toFixed(2) : "N/A") + ", declared=" + (lmtTaxExcl !== null ? lmtTaxExcl.toFixed(2) : "MISSING")
    });

    var subTaxSum = 0;
    var subErrors = [];
    for (var sIdx = 0; sIdx < model.taxSubtotals.length; sIdx++) {
      var sub = model.taxSubtotals[sIdx];
      var subBase = parseAmount(sub.taxableAmount);
      var subTax = parseAmount(sub.taxAmount);
      var subPct = parseAmount(sub.percent);
      if (subBase === null || subTax === null) {
        subErrors.push("TaxSubtotal #" + (sIdx + 1) + " missing TaxableAmount or TaxAmount.");
      } else {
        subTaxSum += subTax;
        if (subPct !== null) {
          var calcTax = roundCents(subBase * (subPct / 100));
          if (Math.abs(calcTax - subTax) > 0.02) {
            subErrors.push("Category " + (sub.category || "?") + " (" + subPct + "%): " + subBase.toFixed(2) + " * " + subPct + "% = " + calcTax.toFixed(2) + " != declared " + subTax.toFixed(2));
          }
        }
      }
    }
    subTaxSum = roundCents(subTaxSum);
    var br14Ok = model.taxSubtotals.length > 0 && docTax !== null && Math.abs(subTaxSum - docTax) <= 0.02 && subErrors.length === 0;
    checks.push({
      id: "BR-CO-14",
      rule: "BG-23 TaxSubtotals Math & Sum = TaxTotal.TaxAmount",
      status: br14Ok ? "PASS" : "FAIL",
      detail: subErrors.length > 0
        ? subErrors.join(" | ")
        : "TaxSubtotals sum=" + subTaxSum.toFixed(2) + ", declared BT-110=" + (docTax !== null ? docTax.toFixed(2) : "MISSING")
    });

    var expectedTaxIncl = (lmtTaxExcl !== null && docTax !== null) ? roundCents(lmtTaxExcl + docTax) : null;
    var br15Ok = expectedTaxIncl !== null && lmtTaxIncl !== null && Math.abs(expectedTaxIncl - lmtTaxIncl) <= 0.02;
    checks.push({
      id: "BR-CO-15",
      rule: "TaxInclusiveAmount = TaxExclusiveAmount + TaxAmount",
      status: br15Ok ? "PASS" : "FAIL",
      detail: "Expected BT-112=" + (expectedTaxIncl !== null ? expectedTaxIncl.toFixed(2) : "N/A") + ", declared=" + (lmtTaxIncl !== null ? lmtTaxIncl.toFixed(2) : "MISSING")
    });

    var expectedPayable = lmtTaxIncl !== null ? roundCents(lmtTaxIncl - lmtPrepaid + lmtRounding) : null;
    var br16Ok = expectedPayable !== null && lmtPayable !== null && Math.abs(expectedPayable - lmtPayable) <= 0.02;
    checks.push({
      id: "BR-CO-16",
      rule: "PayableAmount = TaxInclusive - Prepaid + Rounding",
      status: br16Ok ? "PASS" : "FAIL",
      detail: "Expected BT-115=" + (expectedPayable !== null ? expectedPayable.toFixed(2) : "N/A") + ", declared=" + (lmtPayable !== null ? lmtPayable.toFixed(2) : "MISSING")
    });

    var passed = 0;
    var failed = 0;
    var warned = 0;
    for (var ck = 0; ck < checks.length; ck++) {
      if (checks[ck].status === "PASS") { passed += 1; }
      else if (checks[ck].status === "WARN") { warned += 1; }
      else { failed += 1; }
    }
    var score = Math.round(((passed + warned * 0.5) / checks.length) * 100);
    return {
      ok: failed === 0,
      status: failed === 0 ? (warned > 0 ? "WARN" : "PASS") : "FAIL",
      score: score,
      syntax: model.syntax,
      profileDetected: profileDetected,
      counts: { total: checks.length, pass: passed, warn: warned, fail: failed },
      computedLineSum: lineSum,
      checks: checks,
      model: model
    };
  }

  function buildAuditMarkdownReport(reportData) {
    var lines = [];
    lines.push("# DevPulse E-Invoice Compliance Audit Report");
    lines.push("");
    lines.push("- **Standard / Profile:** " + (reportData.profileDetected || reportData.standard || "Compliance Audit"));
    if (reportData.syntax) {
      lines.push("- **Syntax:** " + reportData.syntax);
    }
    lines.push("- **Overall Status:** `" + reportData.status + "` (" + reportData.score + "/100)");
    if (reportData.model) {
      var m = reportData.model;
      lines.push("- **Invoice ID (BT-1):** `" + (m.invoiceId || "N/A") + "` | **Issue Date (BT-2):** `" + (m.issueDate || "N/A") + "` | **Currency:** `" + (m.currency || "N/A") + "`");
      lines.push("- **BuyerReference / Leitweg-ID (BT-10):** `" + (m.buyerReference || "N/A") + "`");
      lines.push("- **Seller (BG-4):** " + (m.seller ? m.seller.name : "N/A") + " (`" + (m.seller && (m.seller.vatId || m.seller.taxNumber) ? (m.seller.vatId || m.seller.taxNumber) : "N/A") + "`)");
      if (m.monetaryTotals) {
        lines.push("- **Totals:** Net `" + (m.monetaryTotals.taxExclusiveAmount !== null ? m.monetaryTotals.taxExclusiveAmount : "N/A") + "` | Tax `" + (m.taxTotalAmount !== null ? m.taxTotalAmount : "N/A") + "` | Payable `" + (m.monetaryTotals.payableAmount !== null ? m.monetaryTotals.payableAmount : "N/A") + "`");
      }
    } else if (reportData.computed) {
      var c = reportData.computed;
      lines.push("- **T-Number:** `" + (reportData.tNumberResult ? reportData.tNumberResult.normalized : "N/A") + "`");
      lines.push("- **10% Base / Tax:** ¥" + c.subtotal10 + " / ¥" + c.tax10 + " | **8% Reduced Base / Tax:** ¥" + c.subtotal8 + " / ¥" + c.tax8 + " | **Grand Total:** ¥" + c.grandTotal);
    }
    lines.push("");
    lines.push("## Rule-by-Rule Verification");
    lines.push("");
    lines.push("| Rule ID | Check | Status | Details |");
    lines.push("| --- | --- | --- | --- |");
    var checks = reportData.checks || [];
    for (var i = 0; i < checks.length; i++) {
      var ck = checks[i];
      lines.push("| `" + ck.id + "` | " + ck.rule + " | **" + ck.status + "** | " + String(ck.detail || "").replace(/\|/g, "/") + " |");
    }
    lines.push("");
    lines.push("---");
    lines.push("*Generated 100% locally in browser memory by DevPulse EU/DE & JP E-Invoice Compliance Studio (`connect-src 'none'`).*");
    return lines.join("\n");
  }

  function getSamplePresets() {
    var xrechnungValidXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"',
      '             xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"',
      '             xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">',
      '  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>',
      '  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>',
      '  <cbc:ID>XR-2026-00418</cbc:ID>',
      '  <cbc:IssueDate>2026-12-10</cbc:IssueDate>',
      '  <cbc:DueDate>2027-01-09</cbc:DueDate>',
      '  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>',
      '  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>',
      '  <cbc:BuyerReference>04011000-1234512345-06</cbc:BuyerReference>',
      '  <cac:AccountingSupplierParty>',
      '    <cac:Party>',
      '      <cbc:EndpointID schemeID="EM">billing@nordwind-cloud.example</cbc:EndpointID>',
      '      <cac:PartyName><cbc:Name>Nordwind Cloud Engineering GmbH</cbc:Name></cac:PartyName>',
      '      <cac:PostalAddress>',
      '        <cbc:StreetName>Musterstrasse 42</cbc:StreetName>',
      '        <cbc:CityName>Hamburg</cbc:CityName>',
      '        <cbc:PostalZone>20095</cbc:PostalZone>',
      '        <cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country>',
      '      </cac:PostalAddress>',
      '      <cac:PartyTaxScheme>',
      '        <cbc:CompanyID>DE298451230</cbc:CompanyID>',
      '        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>',
      '      </cac:PartyTaxScheme>',
      '      <cac:PartyLegalEntity><cbc:RegistrationName>Nordwind Cloud Engineering GmbH</cbc:RegistrationName></cac:PartyLegalEntity>',
      '    </cac:Party>',
      '  </cac:AccountingSupplierParty>',
      '  <cac:AccountingCustomerParty>',
      '    <cac:Party>',
      '      <cbc:EndpointID schemeID="0204">04011000-1234512345-06</cbc:EndpointID>',
      '      <cac:PartyName><cbc:Name>Freie Hansestadt Beschaffungsamt</cbc:Name></cac:PartyName>',
      '      <cac:PostalAddress>',
      '        <cbc:CityName>Bremen</cbc:CityName>',
      '        <cbc:PostalZone>28195</cbc:PostalZone>',
      '        <cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country>',
      '      </cac:PostalAddress>',
      '      <cac:PartyTaxScheme>',
      '        <cbc:CompanyID>DE314159262</cbc:CompanyID>',
      '        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>',
      '      </cac:PartyTaxScheme>',
      '      <cac:PartyLegalEntity><cbc:RegistrationName>Freie Hansestadt Beschaffungsamt</cbc:RegistrationName></cac:PartyLegalEntity>',
      '    </cac:Party>',
      '  </cac:AccountingCustomerParty>',
      '  <cac:TaxTotal>',
      '    <cbc:TaxAmount currencyID="EUR">242.50</cbc:TaxAmount>',
      '    <cac:TaxSubtotal>',
      '      <cbc:TaxableAmount currencyID="EUR">1200.00</cbc:TaxableAmount>',
      '      <cbc:TaxAmount currencyID="EUR">228.00</cbc:TaxAmount>',
      '      <cac:TaxCategory>',
      '        <cbc:ID>S</cbc:ID>',
      '        <cbc:Percent>19</cbc:Percent>',
      '        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>',
      '      </cac:TaxCategory>',
      '    </cac:TaxSubtotal>',
      '    <cac:TaxSubtotal>',
      '      <cbc:TaxableAmount currencyID="EUR">207.14</cbc:TaxableAmount>',
      '      <cbc:TaxAmount currencyID="EUR">14.50</cbc:TaxAmount>',
      '      <cac:TaxCategory>',
      '        <cbc:ID>S</cbc:ID>',
      '        <cbc:Percent>7</cbc:Percent>',
      '        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>',
      '      </cac:TaxCategory>',
      '    </cac:TaxSubtotal>',
      '  </cac:TaxTotal>',
      '  <cac:LegalMonetaryTotal>',
      '    <cbc:LineExtensionAmount currencyID="EUR">1407.14</cbc:LineExtensionAmount>',
      '    <cbc:TaxExclusiveAmount currencyID="EUR">1407.14</cbc:TaxExclusiveAmount>',
      '    <cbc:TaxInclusiveAmount currencyID="EUR">1649.64</cbc:TaxInclusiveAmount>',
      '    <cbc:PayableAmount currencyID="EUR">1649.64</cbc:PayableAmount>',
      '  </cac:LegalMonetaryTotal>',
      '  <cac:InvoiceLine>',
      '    <cbc:ID>1</cbc:ID>',
      '    <cbc:InvoicedQuantity unitCode="HUR">12</cbc:InvoicedQuantity>',
      '    <cbc:LineExtensionAmount currencyID="EUR">1200.00</cbc:LineExtensionAmount>',
      '    <cac:Item>',
      '      <cbc:Name>B2B API Compliance Audit Consulting</cbc:Name>',
      '      <cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory>',
      '    </cac:Item>',
      '    <cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount><cbc:BaseQuantity unitCode="HUR">1</cbc:BaseQuantity></cac:Price>',
      '  </cac:InvoiceLine>',
      '  <cac:InvoiceLine>',
      '    <cbc:ID>2</cbc:ID>',
      '    <cbc:InvoicedQuantity unitCode="C62">1</cbc:InvoicedQuantity>',
      '    <cbc:LineExtensionAmount currencyID="EUR">207.14</cbc:LineExtensionAmount>',
      '    <cac:Item>',
      '      <cbc:Name>EN 16931 Technical Reference Handbook (7% Print)</cbc:Name>',
      '      <cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>7</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory>',
      '    </cac:Item>',
      '    <cac:Price><cbc:PriceAmount currencyID="EUR">207.14</cbc:PriceAmount><cbc:BaseQuantity unitCode="C62">1</cbc:BaseQuantity></cac:Price>',
      '  </cac:InvoiceLine>',
      '</ubl:Invoice>'
    ].join("\n");

    var peppolValidXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"',
      '         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"',
      '         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">',
      '  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>',
      '  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>',
      '  <cbc:ID>PEP-2026-8812</cbc:ID>',
      '  <cbc:IssueDate>2026-12-10</cbc:IssueDate>',
      '  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>',
      '  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>',
      '  <cbc:BuyerReference>PO-2026-DE-994</cbc:BuyerReference>',
      '  <cac:AccountingSupplierParty><cac:Party>',
      '    <cbc:EndpointID schemeID="9930">DE298451230</cbc:EndpointID>',
      '    <cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress>',
      '    <cac:PartyTaxScheme><cbc:CompanyID>DE298451230</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>',
      '    <cac:PartyLegalEntity><cbc:RegistrationName>RheinTech SaaS GmbH</cbc:RegistrationName></cac:PartyLegalEntity>',
      '  </cac:Party></cac:AccountingSupplierParty>',
      '  <cac:AccountingCustomerParty><cac:Party>',
      '    <cbc:EndpointID schemeID="0088">4012345000016</cbc:EndpointID>',
      '    <cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress>',
      '    <cac:PartyTaxScheme><cbc:CompanyID>DE314159262</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>',
      '    <cac:PartyLegalEntity><cbc:RegistrationName>Alpenwerk AG</cbc:RegistrationName></cac:PartyLegalEntity>',
      '  </cac:Party></cac:AccountingCustomerParty>',
      '  <cac:TaxTotal>',
      '    <cbc:TaxAmount currencyID="EUR">475.00</cbc:TaxAmount>',
      '    <cac:TaxSubtotal>',
      '      <cbc:TaxableAmount currencyID="EUR">2500.00</cbc:TaxableAmount>',
      '      <cbc:TaxAmount currencyID="EUR">475.00</cbc:TaxAmount>',
      '      <cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory>',
      '    </cac:TaxSubtotal>',
      '  </cac:TaxTotal>',
      '  <cac:LegalMonetaryTotal>',
      '    <cbc:LineExtensionAmount currencyID="EUR">2500.00</cbc:LineExtensionAmount>',
      '    <cbc:TaxExclusiveAmount currencyID="EUR">2500.00</cbc:TaxExclusiveAmount>',
      '    <cbc:TaxInclusiveAmount currencyID="EUR">2975.00</cbc:TaxInclusiveAmount>',
      '    <cbc:PayableAmount currencyID="EUR">2975.00</cbc:PayableAmount>',
      '  </cac:LegalMonetaryTotal>',
      '  <cac:InvoiceLine>',
      '    <cbc:ID>1</cbc:ID>',
      '    <cbc:InvoicedQuantity unitCode="MON">1</cbc:InvoicedQuantity>',
      '    <cbc:LineExtensionAmount currencyID="EUR">2500.00</cbc:LineExtensionAmount>',
      '    <cac:Item><cbc:Name>Enterprise ERP E-Invoice Gateway (Annual)</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item>',
      '    <cac:Price><cbc:PriceAmount currencyID="EUR">2500.00</cbc:PriceAmount></cac:Price>',
      '  </cac:InvoiceLine>',
      '</Invoice>'
    ].join("\n");

    var brokenXrechnungXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"',
      '             xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"',
      '             xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">',
      '  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>',
      '  <cbc:ID>ERR-2026-99</cbc:ID>',
      '  <cbc:IssueDate>2026-12-10</cbc:IssueDate>',
      '  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>',
      '  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>',
      '  <cbc:BuyerReference>991-00000-19</cbc:BuyerReference>',
      '  <cac:AccountingSupplierParty><cac:Party>',
      '    <cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress>',
      '    <cac:PartyTaxScheme><cbc:CompanyID>DE111111118</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>',
      '    <cac:PartyLegalEntity><cbc:RegistrationName>Broken Demo GmbH</cbc:RegistrationName></cac:PartyLegalEntity>',
      '  </cac:Party></cac:AccountingSupplierParty>',
      '  <cac:AccountingCustomerParty><cac:Party>',
      '    <cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress>',
      '    <cac:PartyLegalEntity><cbc:RegistrationName>Sample Buyer AG</cbc:RegistrationName></cac:PartyLegalEntity>',
      '  </cac:Party></cac:AccountingCustomerParty>',
      '  <cac:TaxTotal>',
      '    <cbc:TaxAmount currencyID="EUR">95.00</cbc:TaxAmount>',
      '    <cac:TaxSubtotal>',
      '      <cbc:TaxableAmount currencyID="EUR">500.00</cbc:TaxableAmount>',
      '      <cbc:TaxAmount currencyID="EUR">90.00</cbc:TaxAmount>',
      '      <cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory>',
      '    </cac:TaxSubtotal>',
      '  </cac:TaxTotal>',
      '  <cac:LegalMonetaryTotal>',
      '    <cbc:LineExtensionAmount currencyID="EUR">500.00</cbc:LineExtensionAmount>',
      '    <cbc:TaxExclusiveAmount currencyID="EUR">500.00</cbc:TaxExclusiveAmount>',
      '    <cbc:TaxInclusiveAmount currencyID="EUR">595.00</cbc:TaxInclusiveAmount>',
      '    <cbc:PayableAmount currencyID="EUR">600.00</cbc:PayableAmount>',
      '  </cac:LegalMonetaryTotal>',
      '  <cac:InvoiceLine>',
      '    <cbc:ID>1</cbc:ID>',
      '    <cbc:InvoicedQuantity unitCode="HUR">5</cbc:InvoicedQuantity>',
      '    <cbc:LineExtensionAmount currencyID="EUR">500.00</cbc:LineExtensionAmount>',
      '    <cac:Item><cbc:Name>Advisory Hours</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item>',
      '    <cac:Price><cbc:PriceAmount currencyID="EUR">90.00</cbc:PriceAmount></cac:Price>',
      '  </cac:InvoiceLine>',
      '</ubl:Invoice>'
    ].join("\n");

    var ciiValidXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"',
      '                          xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"',
      '                          xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">',
      '  <rsm:ExchangedDocumentContext>',
      '    <ram:GuidelineSpecifiedDocumentContextParameter>',
      '      <ram:ID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</ram:ID>',
      '    </ram:GuidelineSpecifiedDocumentContextParameter>',
      '  </rsm:ExchangedDocumentContext>',
      '  <rsm:ExchangedDocument>',
      '    <ram:ID>CII-2026-019</ram:ID>',
      '    <ram:TypeCode>380</ram:TypeCode>',
      '    <ram:IssueDateTime><udt:DateTimeString format="102">20261210</udt:DateTimeString></ram:IssueDateTime>',
      '  </rsm:ExchangedDocument>',
      '  <rsm:SupplyChainTradeTransaction>',
      '    <ram:IncludedSupplyChainTradeLineItem>',
      '      <ram:AssociatedDocumentLineDocument><ram:LineID>1</ram:LineID></ram:AssociatedDocumentLineDocument>',
      '      <ram:SpecifiedTradeProduct><ram:Name>ZUGFeRD/CII Connector License</ram:Name></ram:SpecifiedTradeProduct>',
      '      <ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>800.00</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement>',
      '      <ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="C62">1</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>',
      '      <ram:SpecifiedLineTradeSettlement>',
      '        <ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>S</ram:CategoryCode><ram:RateApplicablePercent>19</ram:RateApplicablePercent></ram:ApplicableTradeTax>',
      '        <ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>800.00</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation>',
      '      </ram:SpecifiedLineTradeSettlement>',
      '    </ram:IncludedSupplyChainTradeLineItem>',
      '    <ram:ApplicableHeaderTradeAgreement>',
      '      <ram:BuyerReference>991-33001-88</ram:BuyerReference>',
      '      <ram:SellerTradeParty>',
      '        <ram:Name>Elbe Software GmbH</ram:Name>',
      '        <ram:PostalTradeAddress><ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress>',
      '        <ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">DE298451230</ram:ID></ram:SpecifiedTaxRegistration>',
      '      </ram:SellerTradeParty>',
      '      <ram:BuyerTradeParty>',
      '        <ram:Name>Bundesstelle E-Rechnung</ram:Name>',
      '        <ram:PostalTradeAddress><ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress>',
      '      </ram:BuyerTradeParty>',
      '    </ram:ApplicableHeaderTradeAgreement>',
      '    <ram:ApplicableHeaderTradeSettlement>',
      '      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>',
      '      <ram:ApplicableTradeTax><ram:CalculatedAmount>152.00</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode><ram:BasisAmount>800.00</ram:BasisAmount><ram:CategoryCode>S</ram:CategoryCode><ram:RateApplicablePercent>19</ram:RateApplicablePercent></ram:ApplicableTradeTax>',
      '      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>',
      '        <ram:LineTotalAmount>800.00</ram:LineTotalAmount>',
      '        <ram:TaxBasisTotalAmount>800.00</ram:TaxBasisTotalAmount>',
      '        <ram:TaxTotalAmount currencyID="EUR">152.00</ram:TaxTotalAmount>',
      '        <ram:GrandTotalAmount>952.00</ram:GrandTotalAmount>',
      '        <ram:DuePayableAmount>952.00</ram:DuePayableAmount>',
      '      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>',
      '    </ram:ApplicableHeaderTradeSettlement>',
      '  </rsm:SupplyChainTradeTransaction>',
      '</rsm:CrossIndustryInvoice>'
    ].join("\n");

    var jpValidPreset = {
      invoiceNumber: "JP-INV-2026-0301",
      issueDate: "2026-12-10",
      issuerName: "Tokyo Cloud Solutions KK",
      tNumber: "T3100001234567",
      recipientName: "Kansai Manufacturing Co., Ltd.",
      isSimplifiedInvoice: false,
      taxMode: "excluded",
      roundingMode: "floor",
      declaredSubtotal10: 10380,
      declaredTax10: 1038,
      declaredSubtotal8: 2140,
      declaredTax8: 171,
      declaredGrandTotal: 13729,
      items: [
        { name: "SaaS Monthly Plan (10%)", qty: 1, unitPrice: 10005, lineAmount: 10005, taxRate: 10, reducedRateMarked: false },
        { name: "Cloud Backup Add-on (10%)", qty: 1, unitPrice: 375, lineAmount: 375, taxRate: 10, reducedRateMarked: false },
        { name: "Office Bottled Water ※ (8% Reduced)", qty: 2, unitPrice: 535, lineAmount: 1070, taxRate: 8, reducedRateMarked: true },
        { name: "Pantry Green Tea Pack ※ (8% Reduced)", qty: 1, unitPrice: 1070, lineAmount: 1070, taxRate: 8, reducedRateMarked: true }
      ]
    };

    var jpBrokenPreset = {
      invoiceNumber: "JP-INV-ERR-09",
      issueDate: "2026-12-10",
      issuerName: "Demo Vendor KK",
      tNumber: "T9100001234567",
      recipientName: "Client Corp",
      isSimplifiedInvoice: false,
      taxMode: "excluded",
      roundingMode: "floor",
      declaredSubtotal10: 710,
      declaredTax10: 70,
      declaredSubtotal8: 2140,
      declaredTax8: 170,
      declaredGrandTotal: 3090,
      items: [
        { name: "Service A (10%)", qty: 1, unitPrice: 355, lineAmount: 355, taxRate: 10, reducedRateMarked: false },
        { name: "Service B (10%)", qty: 1, unitPrice: 355, lineAmount: 355, taxRate: 10, reducedRateMarked: false },
        { name: "Reduced-Rate Tea A (Missing mark)", qty: 1, unitPrice: 1070, lineAmount: 1070, taxRate: 8, reducedRateMarked: false },
        { name: "Reduced-Rate Tea B (Missing mark)", qty: 1, unitPrice: 1070, lineAmount: 1070, taxRate: 8, reducedRateMarked: false }
      ]
    };

    return {
      xrechnungValidXml: xrechnungValidXml,
      peppolValidXml: peppolValidXml,
      brokenXrechnungXml: brokenXrechnungXml,
      ciiValidXml: ciiValidXml,
      jpValidPreset: jpValidPreset,
      jpBrokenPreset: jpBrokenPreset
    };
  }

  var api = {
    parseXmlDocument: parseXmlDocument,
    validateGermanUstId: validateGermanUstId,
    validateLeitwegId: validateLeitwegId,
    validateGermanSteuerId: validateGermanSteuerId,
    validateGermanIban: validateGermanIban,
    computeJapanCheckDigit: computeJapanCheckDigit,
    validateJapanTNumber: validateJapanTNumber,
    auditJapanQualifiedInvoice: auditJapanQualifiedInvoice,
    auditEinvoiceDocument: auditEinvoiceDocument,
    buildAuditMarkdownReport: buildAuditMarkdownReport,
    getSamplePresets: getSamplePresets
  };

  root.EuDeJpEinvoiceEngine = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
