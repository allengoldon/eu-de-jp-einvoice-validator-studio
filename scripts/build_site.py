#!/usr/bin/env python3
"""Zero-dependency static site generator for DevPulse EU/DE & JP E-Invoice Compliance Studio."""

from __future__ import annotations

import hashlib
import html
import json
import os
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[1]

SYNC_ROOT_FILES = (
    ".nojekyll",
    "index.html",
    "404.html",
    "sitemap.xml",
    "robots.txt",
    "llms.txt",
    "_headers",
    "manifest.webmanifest",
    "build-manifest.json",
)
SYNC_ROOT_DIRS = (
    "assets",
    "de",
    "ja",
    "tools",
    "privacy",
    "about",
    "contact",
)


def rel_prefix(depth: int) -> str:
    return "./" if depth == 0 else "../" * depth


def rel_target(from_parts: list[str], to_parts: list[str]) -> str:
    from_dir = "/".join(from_parts) if from_parts else "."
    to_dir = "/".join(to_parts) if to_parts else "."
    rel = os.path.relpath(to_dir, from_dir)
    if rel == ".":
        return "./"
    return rel.rstrip("/") + "/"


def canonical_for(base_url: str, parts: list[str]) -> str:
    clean = base_url.rstrip("/")
    if not parts:
        return f"{clean}/"
    return f"{clean}/{'/'.join(parts)}/"


def write_text(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def render_workbench_html(default_tab: str = "xrechnung") -> str:
    return f"""  <section id="einvoiceWorkbench" class="card" data-default-tab="{html.escape(default_tab)}" aria-label="Interactive EN/DE/JA XRechnung, EN 16931, German Tax ID and Japan Qualified Invoice Studio">
    <div class="mode-tabs" role="tablist" aria-label="E-Invoice Compliance Modules">
      <button id="modeTabXrechnung" class="btn active" type="button">1. XRechnung / EN 16931 XML &amp; JSON</button>
      <button id="modeTabDeIds" class="btn" type="button">2. DE Leitweg-ID &amp; USt-IdNr (DE+9)</button>
      <button id="modeTabJpInvoice" class="btn" type="button">3. JP T-Number &amp; 10%/8% Auditor</button>
    </div>

    <!-- Panel 1: XRechnung / Peppol BIS 3.0 / EN 16931 XML & JSON -->
    <div id="panelXrechnung">
      <div class="toolbar-row">
        <div class="btn-group" role="group" aria-label="XRechnung Sample Presets">
          <span class="muted-small">Presets:</span>
          <button id="xrPresetValidBtn" class="btn btn-sm" type="button">Valid XRechnung 3.0 (UBL)</button>
          <button id="xrPresetPeppolBtn" class="btn btn-sm" type="button">Valid Peppol BIS 3.0</button>
          <button id="xrPresetCiiBtn" class="btn btn-sm" type="button">Valid ZUGFeRD / CII</button>
          <button id="xrPresetBrokenBtn" class="btn btn-sm" type="button">Broken XRechnung (Errors)</button>
        </div>
        <div class="btn-group">
          <label class="btn btn-sm" for="xrFileInput">Load Local XML/JSON</label>
          <input id="xrFileInput" class="hidden" type="file" accept=".xml,.json,text/xml,application/json">
          <button id="xrRunBtn" class="btn btn-primary btn-sm" type="button">Run Compliance Audit</button>
        </div>
      </div>

      <div class="check-row">
        <label><input id="xrStrictToggle" type="checkbox" checked> Strict XRechnung DE Mode (require BT-10 BuyerReference &amp; German USt-IdNr / Leitweg-ID checks)</label>
      </div>

      <div class="kpi-grid">
        <div class="kpi-box">
          <div id="xrStatusLabel" class="kpi-label">Compliance Status</div>
          <div id="xrStatusValue" class="kpi-value kpi-success">PASS</div>
          <div id="xrStatusSub" class="kpi-sub">XRechnung 3.0</div>
        </div>
        <div class="kpi-box">
          <div id="xrScoreLabel" class="kpi-label">EN 16931 Score</div>
          <div id="xrScoreValue" class="kpi-value kpi-accent">100 / 100</div>
          <div id="xrScoreSub" class="kpi-sub">BR-CO math verified</div>
        </div>
        <div class="kpi-box">
          <div id="xrLineSumLabel" class="kpi-label">Line Items Net Sum</div>
          <div id="xrLineSumValue" class="kpi-value kpi-info">0.00 EUR</div>
          <div id="xrLineSumSub" class="kpi-sub">BG-25 lines</div>
        </div>
        <div class="kpi-box">
          <div id="xrPayableLabel" class="kpi-label">Payable Amount</div>
          <div id="xrPayableValue" class="kpi-value kpi-accent">0.00 EUR</div>
          <div id="xrPayableSub" class="kpi-sub">BT-115 total</div>
        </div>
      </div>

      <div class="workbench-grid mt-sm">
        <div class="editor-pane">
          <div class="editor-header">
            <label class="editor-label" for="xrXmlInput">UBL 2.1 XML / UN/CEFACT CII XML / EN 16931 JSON (Zero-Upload)</label>
          </div>
          <textarea id="xrXmlInput" class="code-textarea" spellcheck="false" placeholder="Paste XRechnung UBL XML, CII XML, or EN 16931 JSON here..."></textarea>
        </div>
        <div class="editor-pane">
          <div class="editor-header">
            <span class="editor-label">Audit Report Export</span>
            <div class="btn-group">
              <button id="xrModeMdBtn" class="btn btn-sm active" type="button">Markdown Brief</button>
              <button id="xrModeJsonBtn" class="btn btn-sm" type="button">JSON Audit</button>
              <button id="xrCopyBtn" class="btn btn-sm" type="button">Copy</button>
              <button id="xrDownloadBtn" class="btn btn-primary btn-sm" type="button">Download</button>
            </div>
          </div>
          <textarea id="xrReportArea" class="code-textarea output-area" readonly spellcheck="false" aria-label="XRechnung Audit Report Output"></textarea>
        </div>
      </div>

      <div class="table-wrap mt-md">
        <table class="data-table">
          <thead>
            <tr>
              <th>Rule ID</th>
              <th>EN 16931 / DE Rule</th>
              <th>Status</th>
              <th>Diagnostic Detail</th>
            </tr>
          </thead>
          <tbody id="xrChecksBody"></tbody>
        </table>
      </div>
    </div>

    <!-- Panel 2: DE Leitweg-ID & USt-IdNr Check-Digit Validator -->
    <div id="panelDeIds" class="hidden">
      <div class="toolbar-row">
        <div class="btn-group">
          <button id="dePresetValidBtn" class="btn btn-sm" type="button">Load Valid DE Sample</button>
          <button id="dePresetInvalidBtn" class="btn btn-sm" type="button">Load Invalid Check-Digits</button>
        </div>
        <button id="deRunBtn" class="btn btn-primary btn-sm" type="button">Verify German Identifiers</button>
      </div>

      <div class="directive-grid">
        <div class="field-group">
          <label for="deLeitwegInput">Leitweg-ID (KoSIT Mod 97-10)</label>
          <input id="deLeitwegInput" class="text-input mono" type="text" value="04011000-1234512345-06">
        </div>
        <div class="field-group">
          <label for="deUstInput">USt-IdNr (DE + 9 Digits · Mod 11,10)</label>
          <input id="deUstInput" class="text-input mono" type="text" value="DE298451230">
        </div>
        <div class="field-group">
          <label for="deSteuerInput">Steuer-IdNr (11 Digits · §139b AO)</label>
          <input id="deSteuerInput" class="text-input mono" type="text" value="86095742719">
        </div>
        <div class="field-group">
          <label for="deIbanInput">German IBAN (22 Chars · Mod 97)</label>
          <input id="deIbanInput" class="text-input mono" type="text" value="DE89370400440532013000">
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-box">
          <div id="deLeitwegLabel" class="kpi-label">Leitweg-ID (Mod 97-10)</div>
          <div id="deLeitwegValue" class="kpi-value kpi-success">VALID</div>
          <div id="deLeitwegSub" class="kpi-sub">Bremen</div>
        </div>
        <div class="kpi-box">
          <div id="deUstLabel" class="kpi-label">USt-IdNr (DE + 9)</div>
          <div id="deUstValue" class="kpi-value kpi-success">VALID</div>
          <div id="deUstSub" class="kpi-sub">Mod 11,10</div>
        </div>
        <div class="kpi-box">
          <div id="deSteuerLabel" class="kpi-label">Steuer-IdNr (11 Digits)</div>
          <div id="deSteuerValue" class="kpi-value kpi-success">VALID</div>
          <div id="deSteuerSub" class="kpi-sub">§139b AO</div>
        </div>
        <div class="kpi-box">
          <div id="deIbanLabel" class="kpi-label">DE IBAN (Mod 97)</div>
          <div id="deIbanValue" class="kpi-value kpi-success">VALID</div>
          <div id="deIbanSub" class="kpi-sub">BLZ verified</div>
        </div>
      </div>

      <div class="table-wrap mt-sm">
        <table class="data-table">
          <thead>
            <tr>
              <th>Check ID</th>
              <th>Identifier Standard</th>
              <th>Status</th>
              <th>Check-Digit Math Diagnostic</th>
            </tr>
          </thead>
          <tbody id="deChecksBody"></tbody>
        </table>
      </div>

      <div class="editor-pane mt-md">
        <div class="editor-header">
          <span class="editor-label">German Tax &amp; Routing Dossier Export</span>
          <div class="btn-group">
            <button id="deModeMdBtn" class="btn btn-sm active" type="button">Markdown Brief</button>
            <button id="deModeJsonBtn" class="btn btn-sm" type="button">JSON Report</button>
            <button id="deCopyBtn" class="btn btn-sm" type="button">Copy</button>
            <button id="deDownloadBtn" class="btn btn-primary btn-sm" type="button">Download</button>
          </div>
        </div>
        <textarea id="deReportArea" class="code-textarea compact output-area" readonly spellcheck="false" aria-label="German Tax ID Verification Output"></textarea>
      </div>
    </div>

    <!-- Panel 3: Japan Qualified Invoice System (インボイス制度) -->
    <div id="panelJpInvoice" class="hidden">
      <div class="toolbar-row">
        <div class="btn-group">
          <span class="muted-small">JP Presets:</span>
          <button id="jpPresetValidBtn" class="btn btn-sm" type="button">Valid B2B (10% + 8% ※)</button>
          <button id="jpPresetRetailBtn" class="btn btn-sm" type="button">Tax-Included Simplified (適格簡易)</button>
          <button id="jpPresetBrokenBtn" class="btn btn-sm" type="button">Non-Compliant (Per-Line Drift)</button>
        </div>
        <button id="jpRunBtn" class="btn btn-primary btn-sm" type="button">Audit JP Qualified Invoice</button>
      </div>

      <div id="jpErrorAlert" class="error-alert hidden" role="alert"></div>

      <div class="directive-grid">
        <div class="field-group">
          <label for="jpTnumInput">Registration T-Number (T + 13 Digits)</label>
          <input id="jpTnumInput" class="text-input mono" type="text" value="T3100001234567">
        </div>
        <div class="field-group">
          <label for="jpIssuerInput">Issuer Name (発行事業者名)</label>
          <input id="jpIssuerInput" class="text-input" type="text" value="Tokyo Cloud Solutions KK">
        </div>
        <div class="field-group">
          <label for="jpRecipientInput">Recipient Name (交付先事業者名)</label>
          <input id="jpRecipientInput" class="text-input" type="text" value="Kansai Manufacturing Co., Ltd.">
        </div>
        <div class="field-group">
          <label for="jpDateInput">Transaction Date (取引年月日)</label>
          <input id="jpDateInput" class="text-input mono" type="text" value="2026-12-10">
        </div>
        <div class="field-group">
          <label for="jpTaxModeSelect">Tax Calculation Mode</label>
          <select id="jpTaxModeSelect" class="select-input">
            <option value="excluded" selected>Tax-Excluded (税抜単価 · ×10% / ×8%)</option>
            <option value="included">Tax-Included (税込単価 · ×10/110 / ×8/108)</option>
          </select>
        </div>
        <div class="field-group">
          <label for="jpRoundingSelect">NTA Rounding Method (1x per rate)</label>
          <select id="jpRoundingSelect" class="select-input">
            <option value="floor" selected>Floor (切捨て)</option>
            <option value="round">Half-Up (四捨五入)</option>
            <option value="ceil">Ceiling (切上げ)</option>
          </select>
        </div>
        <div class="field-group">
          <label for="jpSub10Input">Declared 10% Base (JPY)</label>
          <input id="jpSub10Input" class="text-input mono" type="number">
        </div>
        <div class="field-group">
          <label for="jpTax10Input">Declared 10% Tax (JPY)</label>
          <input id="jpTax10Input" class="text-input mono" type="number">
        </div>
        <div class="field-group">
          <label for="jpSub8Input">Declared 8% Reduced Base (JPY)</label>
          <input id="jpSub8Input" class="text-input mono" type="number">
        </div>
        <div class="field-group">
          <label for="jpTax8Input">Declared 8% Tax (JPY)</label>
          <input id="jpTax8Input" class="text-input mono" type="number">
        </div>
        <div class="field-group">
          <label for="jpGrandInput">Declared Grand Total (JPY)</label>
          <input id="jpGrandInput" class="text-input mono" type="number">
        </div>
      </div>

      <div class="check-row">
        <label><input id="jpSimplifiedToggle" type="checkbox"> Simplified Qualified Invoice (適格簡易請求書 · Retail/Restaurant recipient exempt)</label>
      </div>

      <div class="kpi-grid">
        <div class="kpi-box">
          <div id="jpStatusLabel" class="kpi-label">JP Invoice Status</div>
          <div id="jpStatusValue" class="kpi-value kpi-success">PASS</div>
          <div id="jpStatusSub" class="kpi-sub">Grand Total</div>
        </div>
        <div class="kpi-box">
          <div id="jpTnumLabel" class="kpi-label">T-Number (T + 13)</div>
          <div id="jpTnumValue" class="kpi-value kpi-success">VALID</div>
          <div id="jpTnumSub" class="kpi-sub">NTA check digit</div>
        </div>
        <div class="kpi-box">
          <div id="jpTax10Label" class="kpi-label">10% Tax (1x Rounding)</div>
          <div id="jpTax10Value" class="kpi-value kpi-info">¥0</div>
          <div id="jpTax10Sub" class="kpi-sub">Base ¥0</div>
        </div>
        <div class="kpi-box">
          <div id="jpTax8Label" class="kpi-label">8% Reduced Tax (1x)</div>
          <div id="jpTax8Value" class="kpi-value kpi-accent">¥0</div>
          <div id="jpTax8Sub" class="kpi-sub">Base ¥0</div>
        </div>
      </div>

      <div class="workbench-grid mt-sm">
        <div class="editor-pane">
          <div class="editor-header">
            <label class="editor-label" for="jpItemsInput">Line Items JSON (10% Standard &amp; 8% Reduced ※)</label>
          </div>
          <textarea id="jpItemsInput" class="code-textarea compact" spellcheck="false"></textarea>
        </div>
        <div class="editor-pane">
          <div class="editor-header">
            <span class="editor-label">Japan Invoice Audit Report</span>
            <div class="btn-group">
              <button id="jpModeMdBtn" class="btn btn-sm active" type="button">Markdown Brief</button>
              <button id="jpModeJsonBtn" class="btn btn-sm" type="button">JSON Audit</button>
              <button id="jpCopyBtn" class="btn btn-sm" type="button">Copy</button>
              <button id="jpDownloadBtn" class="btn btn-primary btn-sm" type="button">Download</button>
            </div>
          </div>
          <textarea id="jpReportArea" class="code-textarea compact output-area" readonly spellcheck="false" aria-label="Japan Qualified Invoice Audit Report"></textarea>
        </div>
      </div>

      <div class="table-wrap mt-md">
        <table class="data-table">
          <thead>
            <tr>
              <th>Rule ID</th>
              <th>NTA インボイス制度 Requirement</th>
              <th>Status</th>
              <th>Verification Detail</th>
            </tr>
          </thead>
          <tbody id="jpChecksBody"></tbody>
        </table>
      </div>
    </div>
  </section>"""


def render_ctas_section(featured_products: list[dict[str, Any]]) -> str:
    cards: list[str] = []
    for item in featured_products:
        secondary = ""
        if item.get("secondary_url"):
            secondary = f' <a class="btn btn-sm" href="{html.escape(item["secondary_url"])}" target="_blank" rel="noopener noreferrer">{html.escape(item.get("secondary_label", "Learn More"))}</a>'
        cards.append(
            f"""      <article class="card cta-card">
        <div>
          <span class="badge badge-accent">{html.escape(item['badge'])}</span>
          <h3 class="mt-xs">{html.escape(item['title'])}</h3>
          <p class="mt-xs">{html.escape(item['description'])}</p>
        </div>
        <div class="btn-group">
          <a class="btn btn-primary btn-sm" href="{html.escape(item['url'])}" target="_blank" rel="{html.escape(item.get('rel', 'noopener noreferrer'))}">{html.escape(item['cta_label'])}</a>{secondary}
        </div>
      </article>"""
        )
    return (
        '  <section aria-label="Invoice Auditing, Tax Companions and KYB Tooling">\n'
        '    <h2 class="section-heading">Scale Your EU/DE &amp; Japan Invoice Compliance Stack</h2>\n'
        '    <div class="grid-3">\n'
        + "\n".join(cards)
        + "\n    </div>\n  </section>"
    )


def render_compliance_reference_section() -> str:
    return """  <section class="card" aria-label="2025-2026 Germany E-Rechnung & Japan Invoice Reference">
    <h2 class="pane-title">Germany 2025–2026 E-Rechnung &amp; Japan Qualified Invoice System Reference</h2>
    <div class="table-wrap mt-sm">
      <table class="data-table">
        <thead>
          <tr>
            <th>Jurisdiction / Standard</th>
            <th>Mandatory Rule / Formula</th>
            <th>What This Studio Verifies Locally</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Germany B2B E-Rechnung (2025–2026)</strong></td>
            <td>EN 16931 / XRechnung 3.0 UBL &amp; CII / Peppol BIS 3.0</td>
            <td>Validates <code>BT-1/2/3/5/10/24/31</code>, <code>BR-CO-10/13/14/15/16</code> totals, and VAT category subtotals with zero file uploads.</td>
          </tr>
          <tr>
            <td><strong>KoSIT Leitweg-ID &amp; BZSt USt-IdNr</strong></td>
            <td>ISO/IEC 7064 Mod 97-10 &amp; Mod 11, 10</td>
            <td>Verifies B2G/B2B Leitweg-ID check digits, Bundesland prefix, <code>DE</code> + 9-digit USt-IdNr, 11-digit Steuer-IdNr, and 22-char DE IBAN.</td>
          </tr>
          <tr>
            <td><strong>Japan インボイス制度 (NTA)</strong></td>
            <td><code>T</code> + 13 digits (<code>9 - (∑ Pₙ·Qₙ mod 9)</code>) &amp; 1x per-rate rounding</td>
            <td>Verifies NTA check digit, 10% standard vs 8% reduced (<code>※</code>) separation, and catches illegal per-line tax rounding drift.</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>"""


def render_sister_sites_section(sister_sites: list[dict[str, str]]) -> str:
    cards: list[str] = []
    for s in sister_sites:
        cards.append(
            f"""      <article class="card cta-card">
        <div>
          <h3>{html.escape(s['name'])}</h3>
          <p class="mt-xs">{html.escape(s['summary'])}</p>
        </div>
        <a class="btn btn-sm" href="{html.escape(s['url'])}" target="_blank" rel="noopener noreferrer">Open Free Suite →</a>
      </article>"""
        )
    return (
        '  <section aria-label="DevPulse Zero-Upload Web Suites">\n'
        '    <h2 class="section-heading">Sister Zero-Upload Tax, Landed Cost &amp; Developer Suites</h2>\n'
        '    <div class="grid-3">\n'
        + "\n".join(cards)
        + "\n    </div>\n  </section>"
    )


def render_shell(
    *,
    cfg: dict[str, Any],
    current_parts: list[str],
    lang: str,
    body_attr: str,
    title: str,
    description: str,
    canonical_url: str,
    json_ld_blocks: list[dict[str, Any]],
    body_html: str,
    hreflang_links: list[tuple[str, str]] | None = None,
) -> str:
    site = cfg["site"]
    depth = len(current_parts)
    root_rel = rel_prefix(depth)

    home_href = rel_target(current_parts, [])
    de_href = rel_target(current_parts, ["de"])
    ja_href = rel_target(current_parts, ["ja"])
    xr_href = rel_target(current_parts, ["tools", "xrechnung-en16931-validator"])
    deids_href = rel_target(current_parts, ["tools", "de-leitweg-ustid-validator"])
    jp_href = rel_target(current_parts, ["tools", "jp-qualified-invoice-auditor"])
    about_href = rel_target(current_parts, ["about"])
    privacy_href = rel_target(current_parts, ["privacy"])
    contact_href = rel_target(current_parts, ["contact"])

    def active_cls(target: list[str]) -> str:
        return ' class="active"' if current_parts == target else ""

    ld_tags = "\n".join(
        f'  <script type="application/ld+json">{json.dumps(block, ensure_ascii=False)}</script>'
        for block in json_ld_blocks
    )
    alt_tags = ""
    if hreflang_links:
        alt_tags = "\n" + "\n".join(
            f'  <link rel="alternate" hreflang="{html.escape(hl)}" href="{html.escape(hu)}">'
            for hl, hu in hreflang_links
        )

    return f"""<!DOCTYPE html>
<html lang="{html.escape(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="{html.escape(site['csp'])}">
  <title>{html.escape(title)}</title>
  <meta name="description" content="{html.escape(description)}">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="{html.escape(canonical_url)}">{alt_tags}
  <link rel="icon" type="image/svg+xml" href="{root_rel}assets/icon.svg">
  <link rel="manifest" href="{root_rel}manifest.webmanifest">
  <link rel="stylesheet" href="{root_rel}assets/styles.css">
{ld_tags}
</head>
<body data-tool-page="{html.escape(body_attr)}">
  <header class="topbar">
    <div class="container topbar-inner">
      <a href="{html.escape(home_href)}" class="brand">
        <img src="{root_rel}assets/icon.svg" alt="DevPulse EU/DE and JP E-Invoice Compliance Studio icon">
        <span>{html.escape(site['short_name'])}</span>
        <span class="brand-badge">connect-src 'none'</span>
      </a>
      <nav class="nav-links" aria-label="Primary Navigation">
        <a href="{html.escape(home_href)}"{active_cls([])}>EN</a>
        <a href="{html.escape(de_href)}"{active_cls(["de"])}>DE</a>
        <a href="{html.escape(ja_href)}"{active_cls(["ja"])}>JA</a>
        <a href="{html.escape(xr_href)}"{active_cls(["tools", "xrechnung-en16931-validator"])}>XRechnung</a>
        <a href="{html.escape(deids_href)}"{active_cls(["tools", "de-leitweg-ustid-validator"])}>Leitweg &amp; USt-IdNr</a>
        <a href="{html.escape(jp_href)}"{active_cls(["tools", "jp-qualified-invoice-auditor"])}>JP T-Number</a>
        <a href="{html.escape(about_href)}"{active_cls(["about"])}>About</a>
        <a href="{html.escape(privacy_href)}"{active_cls(["privacy"])}>Privacy</a>
        <a href="{html.escape(contact_href)}"{active_cls(["contact"])}>Contact</a>
        <div class="lang-switcher" role="group" aria-label="UI Language Switcher">
          <button id="langBtnEn" class="lang-btn active" type="button">EN</button>
          <button id="langBtnDe" class="lang-btn" type="button">DE</button>
          <button id="langBtnJa" class="lang-btn" type="button">日本語</button>
        </div>
        <button id="themeToggleBtn" class="btn btn-sm" type="button">Dark Theme</button>
      </nav>
    </div>
  </header>

  <main class="container">
{body_html}
    <section class="dp-wl-banner" aria-label="White-Label Deliverable Preview and Upgrade">
      <span class="dp-wl-kicker">Live Printable Compliance Ledger</span>
      <h2 class="dp-wl-title">Batch-Audit XRechnung EN 16931 &amp; Japan Qualified Invoices Offline</h2>
      <p class="dp-wl-desc">Open a real sanitized white-label HTML/PDF batch e-invoice compliance audit report (UBL/CII XML, Leitweg-ID, USt-IdNr, Japan T+13), or install our offline Chrome invoice auditor.</p>
      <div class="dp-wl-actions">
        <a class="dp-wl-btn dp-wl-btn-primary" href="https://allengoldon.github.io/previews/eu-xrechnung-jp-einvoice-audit.html" target="_blank" rel="noopener noreferrer">Preview Live E-Invoice Audit Ledger</a>
        <a class="dp-wl-btn" href="https://havsoul.gumroad.com/l/eu-xrechnung-japan-einvoice-compliance-pack" target="_blank" rel="noopener noreferrer">EU XRechnung &amp; JP E-Invoice Kit ($39 / $79)</a>
        <a class="dp-wl-btn" href="https://allengoldon.github.io/guides/de-xrechnung-en16931-offline-validator.html" target="_blank" rel="noopener noreferrer">DE: XRechnung EN 16931 Handbuch</a>
        <a class="dp-wl-btn" href="https://allengoldon.github.io/guides/ja-invoice-t-number-offline-audit.html" target="_blank" rel="noopener noreferrer">JA: インボイス T番号＆CSV 監査ガイド</a>
        <a class="dp-wl-btn" href="https://allengoldon.github.io/guides/germany-xrechnung-en16931-japan-qualified-invoice-guide.html" target="_blank" rel="noopener noreferrer">EN Playbook</a>
        <a class="dp-wl-btn" href="https://allengoldon.github.io/demos/local-csv-invoice-auditor-sandbox.html" target="_blank" rel="noopener noreferrer">Try Live CSV Invoice Sandbox</a>
        <a class="dp-wl-btn" href="https://chromewebstore.google.com/detail/oihceabclgljfcekfmjddbachfbaefff" target="_blank" rel="noopener noreferrer">Free Chrome CSV &amp; Invoice Auditor</a>
        <a class="dp-wl-btn" href="https://havsoul.gumroad.com/l/devpulse-all-access-bundle" target="_blank" rel="noopener noreferrer">All-Access Bundle ($99 / $149)</a>
      </div>
    </section>
  </main>

  <footer class="footer">
    <div class="container footer-inner">
      <span>Built by <strong>{html.escape(site['author'])}</strong> · Strict CSP <code>default-src 'none'; connect-src 'none'</code> · Zero uploads, zero tracking.</span>
      <div class="btn-group">
        <a href="{html.escape(privacy_href)}">Zero-Upload Privacy</a>
        <a href="https://allengoldon.github.io/jp-de-freelance-tools/" target="_blank" rel="noopener noreferrer">JP &amp; DE Tax Tools</a>
        <a href="https://apify.com/devpulse_labs/ofac-sanctions-kyb-radar-mcp" target="_blank" rel="noopener noreferrer">OFAC KYB Radar MCP</a>
        <a href="https://havsoul.gumroad.com/l/local-csv-invoice-auditor-pro" target="_blank" rel="sponsored noopener noreferrer">Invoice Auditor Pro ($29/$79)</a>
        <a href="https://havsoul.gumroad.com/l/devpulse-all-access-bundle" target="_blank" rel="sponsored noopener noreferrer">All-Access ($99/$149)</a>
      </div>
    </div>
  </footer>

  <div id="toastMsg" class="toast hidden" role="status" aria-live="polite"></div>
  <script src="{root_rel}assets/einvoice-engine.js" defer></script>
  <script src="{root_rel}assets/app.js" defer></script>
</body>
</html>
"""


def build_home_body(cfg: dict[str, Any], locale: str = "en") -> str:
    if locale == "de":
        hero = """  <section class="hero">
    <h1>EU/DE E-Rechnung &amp; Japan T-Nummer Compliance Studio — XRechnung 3.0, EN 16931, Leitweg-ID &amp; USt-IdNr</h1>
    <p>Prüfen Sie deutsche B2B-E-Rechnungen (2025–2026 E-Rechnungspflicht: XRechnung 3.0, Peppol BIS 3.0, UBL 2.1, ZUGFeRD/CII, EN 16931 BR-CO-Summen), Leitweg-ID (Mod 97-10), USt-IdNr (DE + 9 Ziffern) sowie japanische qualifizierte Rechnungen (T+13 &amp; 10%/8% Rundung) zu 100 % lokal im Browser.</p>
    <div class="privacy-banner">
      <span><strong>Zero-Upload-Garantie:</strong> Strikte CSP <code>default-src 'none'; connect-src 'none'</code>. Keine XML-Rechnungsdaten oder Steuernummern verlassen Ihr Gerät.</span>
      <div class="btn-group">
        <a class="btn btn-sm" href="https://allengoldon.github.io/guides/de-xrechnung-en16931-offline-validator.html" target="_blank" rel="noopener noreferrer">DE XRechnung-Handbuch →</a>
        <a class="btn btn-sm" href="https://allengoldon.github.io/jp-de-freelance-tools/de/" target="_blank" rel="noopener noreferrer">DE §19 UStG / MwSt Rechner →</a>
        <a class="btn btn-sm" href="https://havsoul.gumroad.com/l/local-csv-invoice-auditor-pro" target="_blank" rel="sponsored noopener noreferrer">CSV Invoice Auditor Pro ($29/$79) →</a>
        <a class="btn btn-primary btn-sm" href="https://havsoul.gumroad.com/l/devpulse-all-access-bundle" target="_blank" rel="sponsored noopener noreferrer">All-Access Bundle ($99/$149) →</a>
      </div>
    </div>
  </section>"""
    elif locale == "ja":
        hero = """  <section class="hero">
    <h1>日本インボイス制度（T番号・10%/8%端数監査）＆ 欧州ドイツ E-Invoice (XRechnung / EN 16931) 検証スタジオ</h1>
    <p>日本の適格請求書（T＋13桁 法人番号チェックデジット検証、10%標準税率・8%軽減税率※の区分、税率ごとの1回端数処理ルール）と、ドイツ2025–2026年B2B電子請求書義務化（XRechnung 3.0 / Peppol BIS 3.0 UBL XML / CII / Leitweg-ID / USt-IdNr DE+9桁）を完全ブラウザ完結で監査します。</p>
    <div class="privacy-banner">
      <span><strong>完全ゼロアップロード保証：</strong> 厳格なCSP <code>default-src 'none'; connect-src 'none'</code> により請求書XML・JSON・登録番号は外部サーバーへ一切送信されません。</span>
      <div class="btn-group">
        <a class="btn btn-sm" href="https://allengoldon.github.io/guides/ja-invoice-t-number-offline-audit.html" target="_blank" rel="noopener noreferrer">JA インボイス技術ガイド →</a>
        <a class="btn btn-sm" href="https://allengoldon.github.io/jp-de-freelance-tools/ja/" target="_blank" rel="noopener noreferrer">日本フリーランス税金ツール →</a>
        <a class="btn btn-sm" href="https://havsoul.gumroad.com/l/local-csv-invoice-auditor-pro" target="_blank" rel="sponsored noopener noreferrer">CSV Invoice Auditor Pro ($29/$79) →</a>
        <a class="btn btn-primary btn-sm" href="https://havsoul.gumroad.com/l/devpulse-all-access-bundle" target="_blank" rel="sponsored noopener noreferrer">All-Access Bundle ($99/$149) →</a>
      </div>
    </div>
  </section>"""
    else:
        hero = """  <section class="hero">
    <h1>EU/DE &amp; Japan E-Invoice Compliance Studio — XRechnung 3.0, EN 16931, Leitweg-ID &amp; T-Number Validator</h1>
    <p>Validate Germany 2025–2026 mandatory B2B E-Rechnung files (XRechnung 3.0, Peppol BIS 3.0 UBL XML, UN/CEFACT CII XML &amp; EN 16931 JSON arithmetic rules), German Leitweg-ID &amp; USt-IdNr (DE+9 digits), and Japan Qualified Invoice System (インボイス制度 T+13 check-digit &amp; 10%/8% single-rounding-per-rate) — 100% locally in browser memory.</p>
    <div class="privacy-banner">
      <span><strong>Zero-Upload Compliance Guarantee:</strong> Enforced by <code>default-src 'none'; connect-src 'none'</code>. Confidential supplier invoices, tax IDs, and XML payloads never leave your browser tab.</span>
      <div class="btn-group">
        <a class="btn btn-sm" href="https://allengoldon.github.io/guides/de-xrechnung-en16931-offline-validator.html" target="_blank" rel="noopener noreferrer">DE Guide →</a>
        <a class="btn btn-sm" href="https://allengoldon.github.io/guides/ja-invoice-t-number-offline-audit.html" target="_blank" rel="noopener noreferrer">JA ガイド →</a>
        <a class="btn btn-sm" href="https://havsoul.gumroad.com/l/local-csv-invoice-auditor-pro" target="_blank" rel="sponsored noopener noreferrer">Invoice Auditor Pro ($29/$79) →</a>
        <a class="btn btn-primary btn-sm" href="https://havsoul.gumroad.com/l/devpulse-all-access-bundle" target="_blank" rel="sponsored noopener noreferrer">All-Access Bundle ($99/$149) →</a>
      </div>
    </div>
  </section>"""

    return "\n".join(
        [
            hero,
            render_workbench_html("jpinvoice" if locale == "ja" else "xrechnung"),
            render_ctas_section(cfg["featured_products"]),
            render_compliance_reference_section(),
            render_sister_sites_section(cfg["sister_sites"]),
        ]
    )


def build_tool_page_body(cfg: dict[str, Any], tool: dict[str, Any]) -> str:
    return "\n".join(
        [
            f"""  <section class="hero">
    <h1>{html.escape(tool['h1'])}</h1>
    <p>{html.escape(tool['intro'])}</p>
  </section>""",
            render_workbench_html(tool["default_tab"]),
            render_ctas_section(cfg["featured_products"]),
            render_compliance_reference_section(),
        ]
    )


def build_info_pages(cfg: dict[str, Any]) -> dict[str, dict[str, str]]:
    site = cfg["site"]
    return {
        "about": {
            "title": f"About — {site['name']}",
            "description": "Architecture of DevPulse EU/DE & JP E-Invoice Compliance Studio: XRechnung 3.0 & Peppol BIS 3.0 EN 16931 XML parser, German Leitweg-ID/USt-IdNr check digits, and Japan T-number 10%/8% auditor.",
            "body": "\n".join(
                [
                    """  <section class="hero">
    <h1>About DevPulse EU/DE &amp; JP E-Invoice Compliance Studio</h1>
    <p>Built by DevPulse Labs for finance teams, cross-border SaaS operators, ERP integrators, and freelancers navigating Germany's 2025–2026 mandatory B2B E-Rechnung rollout and Japan's Qualified Invoice System (インボイス制度).</p>
  </section>
  <section class="grid-3">
    <article class="card">
      <h2 class="pane-title">1. Pure-JS EN 16931 XML &amp; JSON Auditor</h2>
      <p class="muted-small">Parses UBL 2.1 (XRechnung 3.0 / Peppol BIS 3.0), UN/CEFACT CII (ZUGFeRD), and EN 16931 JSON strictly in browser memory, verifying BR-CO-10/13/14/15/16 math and VAT category subtotals.</p>
    </article>
    <article class="card">
      <h2 class="pane-title">2. German &amp; Japanese Tax Check Digits</h2>
      <p class="muted-small">Implements ISO/IEC 7064 Mod 97-10 (Leitweg-ID &amp; DE IBAN), ISO 7064 Mod 11,10 (USt-IdNr DE+9 &amp; Steuer-IdNr), and Japan NTA <code>9 - (∑ Pₙ·Qₙ mod 9)</code> T-number verification.</p>
    </article>
    <article class="card">
      <h2 class="pane-title">3. Bulk CSV, KYB &amp; Tax Companions</h2>
      <p class="muted-small">Pair this validator with <a href="https://havsoul.gumroad.com/l/local-csv-invoice-auditor-pro" target="_blank" rel="sponsored noopener noreferrer">Local CSV &amp; Invoice Auditor Pro ($29/$79)</a>, <a href="https://allengoldon.github.io/jp-de-freelance-tools/" target="_blank" rel="noopener noreferrer">JP &amp; DE Freelance Tax Tools</a>, <a href="https://apify.com/devpulse_labs/ofac-sanctions-kyb-radar-mcp" target="_blank" rel="noopener noreferrer">OFAC Sanctions KYB Radar MCP</a>, and <a href="https://havsoul.gumroad.com/l/devpulse-all-access-bundle" target="_blank" rel="sponsored noopener noreferrer">All-Access Bundle ($99/$149)</a>.</p>
    </article>
  </section>""",
                    render_ctas_section(cfg["featured_products"]),
                ]
            ),
        },
        "privacy": {
            "title": f"Zero-Upload Privacy Policy — {site['name']}",
            "description": "Strict zero-upload, zero-telemetry privacy guarantee enforced by CSP default-src 'none' and connect-src 'none' on DevPulse EU/DE & JP E-Invoice Compliance Studio.",
            "body": """  <section class="hero">
    <h1>Zero-Upload Privacy Policy</h1>
    <p>All XML invoices, USt-IdNr, Leitweg-IDs, Japan T-numbers, and downloadable Markdown/JSON audit dossiers stay 100% inside your browser tab.</p>
  </section>
  <section class="card">
    <h2 class="pane-title">Technical Guarantees</h2>
    <ul>
      <li><strong>Strict Content Security Policy:</strong> <code>default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; manifest-src 'self'; connect-src 'none'; base-uri 'self'; form-action 'self'</code>.</li>
      <li><strong>Zero Outbound Network Calls:</strong> Zero <code>fetch()</code>, <code>XMLHttpRequest</code>, <code>navigator.sendBeacon()</code>, or WebSocket calls exist anywhere in the codebase.</li>
      <li><strong>Zero Unsafe DOM Injection:</strong> Built exclusively with <code>document.createElement</code> and <code>textContent</code> bindings with zero <code>innerHTML</code> or <code>eval()</code>.</li>
      <li><strong>Theme-Only Storage:</strong> Only your Light/Dark theme preference is stored in <code>localStorage</code>; invoice contents are never saved or transmitted.</li>
      <li><strong>Auditable Open Source:</strong> Inspect every line on <a href="https://github.com/allengoldon/eu-de-jp-einvoice-validator-studio" target="_blank" rel="noopener noreferrer">GitHub</a>.</li>
    </ul>
  </section>""",
        },
        "contact": {
            "title": f"Contact, Invoice Pro & KYB Ecosystem — {site['name']}",
            "description": "Connect with DevPulse Labs for EU/DE XRechnung & Japan T-Number compliance tooling, Local CSV & Invoice Auditor Pro ($29/$79), OFAC Sanctions KYB Radar MCP, and All-Access Bundle ($99/$149).",
            "body": "\n".join(
                [
                    """  <section class="hero">
    <h1>Contact, Bulk Invoice Tools &amp; KYB Compliance</h1>
    <p>Extend browser-based single-invoice validation with bulk CSV side-panel auditing, freelance tax calculators, and automated counterparty KYB screening.</p>
  </section>
  <section class="card">
    <h2 class="pane-title">Direct Links &amp; Companion Products</h2>
    <ul>
      <li><strong>GitHub Source &amp; Issues:</strong> <a href="https://github.com/allengoldon/eu-de-jp-einvoice-validator-studio/issues" target="_blank" rel="noopener noreferrer">allengoldon/eu-de-jp-einvoice-validator-studio Issues</a></li>
      <li><strong>Local CSV &amp; Invoice Instant Auditor Pro ($29/$79):</strong> <a href="https://havsoul.gumroad.com/l/local-csv-invoice-auditor-pro" target="_blank" rel="sponsored noopener noreferrer">havsoul.gumroad.com/l/local-csv-invoice-auditor-pro</a></li>
      <li><strong>JP &amp; DE Freelance Tax &amp; Invoice Tools (Free):</strong> <a href="https://allengoldon.github.io/jp-de-freelance-tools/" target="_blank" rel="noopener noreferrer">allengoldon.github.io/jp-de-freelance-tools/</a></li>
      <li><strong>OFAC Sanctions &amp; Trade KYB Radar MCP (Apify):</strong> <a href="https://apify.com/devpulse_labs/ofac-sanctions-kyb-radar-mcp" target="_blank" rel="noopener noreferrer">apify.com/devpulse_labs/ofac-sanctions-kyb-radar-mcp</a></li>
      <li><strong>DevPulse All-Access B2B &amp; MCP Bundle ($99/$149):</strong> <a href="https://havsoul.gumroad.com/l/devpulse-all-access-bundle" target="_blank" rel="sponsored noopener noreferrer">havsoul.gumroad.com/l/devpulse-all-access-bundle</a></li>
    </ul>
  </section>""",
                    render_ctas_section(cfg["featured_products"]),
                ]
            ),
        },
    }


def build_site(project_root: Path = PROJECT_ROOT) -> dict[str, Any]:
    cfg = json.loads((project_root / "config" / "site_config.json").read_text(encoding="utf-8"))
    site = cfg["site"]
    base_url = site["base_url"].rstrip("/")

    dist = project_root / "dist"
    if dist.exists():
        shutil.rmtree(dist)
    dist.mkdir(parents=True, exist_ok=True)

    (dist / "assets").mkdir(parents=True, exist_ok=True)
    write_text(dist / ".nojekyll", "")
    shutil.copy2(project_root / "src" / "css" / "styles.css", dist / "assets" / "styles.css")
    shutil.copy2(project_root / "src" / "js" / "einvoice-engine.js", dist / "assets" / "einvoice-engine.js")
    shutil.copy2(project_root / "src" / "js" / "app.js", dist / "assets" / "app.js")
    shutil.copy2(project_root / "src" / "assets" / "icon.svg", dist / "assets" / "icon.svg")

    headers_txt = (
        "/*\n"
        f"  Content-Security-Policy: {site['csp']}\n"
        "  X-Content-Type-Options: nosniff\n"
        "  X-Frame-Options: DENY\n"
        "  Referrer-Policy: no-referrer\n"
        "  Permissions-Policy: camera=(), microphone=(), geolocation=()\n"
        "*/\n"
    )
    write_text(dist / "_headers", headers_txt)

    manifest_obj = {
        "name": site["name"],
        "short_name": site["short_name"],
        "description": site["tagline"],
        "start_url": "./",
        "display": "standalone",
        "background_color": "#f8fafc",
        "theme_color": "#0f766e",
        "icons": [
            {
                "src": "assets/icon.svg",
                "sizes": "any",
                "type": "image/svg+xml",
                "purpose": "any",
            }
        ],
    }
    write_text(dist / "manifest.webmanifest", json.dumps(manifest_obj, indent=2) + "\n")

    sitemap_urls: list[str] = []
    home_canonical = canonical_for(base_url, [])
    de_canonical = canonical_for(base_url, ["de"])
    ja_canonical = canonical_for(base_url, ["ja"])
    hreflangs = [
        ("en", home_canonical),
        ("de", de_canonical),
        ("ja", ja_canonical),
        ("x-default", home_canonical),
    ]

    localized_homes = [
        ([], "en", f"{site['name']} — XRechnung, EN 16931 & Japan T-Number", site["tagline"], home_canonical),
        (
            ["de"],
            "de",
            "E-Rechnung & XRechnung 3.0 Prüfer (EN 16931, Leitweg-ID, USt-IdNr) + Japan T-Nummer",
            "Kostenloser Zero-Upload E-Rechnungsprüfer für Deutschland 2025-2026 (XRechnung 3.0, Peppol BIS 3.0, EN 16931, Leitweg-ID Mod 97-10, USt-IdNr DE+9) & Japan Invoicing.",
            de_canonical,
        ),
        (
            ["ja"],
            "ja",
            "適格請求書(インボイス制度) T番号・10%/8%監査 ＆ ドイツ XRechnung / EN 16931 検証ツール",
            "完全ブラウザ完結(connect-src 'none')：日本インボイス制度 T+13桁チェックデジット・10%/8%税率区分・税率毎1回端数処理監査とドイツ2025-2026 E-Rechnung XRechnung検証。",
            ja_canonical,
        ),
    ]

    for parts, lang, ptitle, pdesc, canon in localized_homes:
        home_ld = [
            {
                "@context": "https://schema.org",
                "@type": "WebApplication",
                "name": ptitle,
                "url": canon,
                "inLanguage": ["en", "de", "ja"],
                "applicationCategory": "FinanceApplication",
                "operatingSystem": "Any",
                "description": pdesc,
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
                "publisher": {"@type": "Organization", "name": site["author"]},
            }
        ]
        out_path = (dist / "index.html") if not parts else (dist / "/".join(parts) / "index.html")
        write_text(
            out_path,
            render_shell(
                cfg=cfg,
                current_parts=parts,
                lang=lang,
                body_attr=f"home-{lang}",
                title=ptitle,
                description=pdesc,
                canonical_url=canon,
                json_ld_blocks=home_ld,
                body_html=build_home_body(cfg, lang),
                hreflang_links=hreflangs,
            ),
        )
        sitemap_urls.append(canon)

    for tool in cfg["tools"]:
        parts = ["tools", tool["slug"]]
        canon = canonical_for(base_url, parts)
        tool_ld = [
            {
                "@context": "https://schema.org",
                "@type": "SoftwareApplication",
                "name": tool["seo_title"],
                "url": canon,
                "inLanguage": ["en", "de", "ja"],
                "applicationCategory": "FinanceApplication",
                "operatingSystem": "Any",
                "description": tool["description"],
                "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
            }
        ]
        write_text(
            dist / "tools" / tool["slug"] / "index.html",
            render_shell(
                cfg=cfg,
                current_parts=parts,
                lang="en",
                body_attr=tool["tab_id"],
                title=f"{tool['seo_title']} — {site['short_name']}",
                description=tool["description"],
                canonical_url=canon,
                json_ld_blocks=tool_ld,
                body_html=build_tool_page_body(cfg, tool),
            ),
        )
        sitemap_urls.append(canon)

    info_pages = build_info_pages(cfg)
    for slug, pdata in info_pages.items():
        parts = [slug]
        canon = canonical_for(base_url, parts)
        info_ld = [
            {
                "@context": "https://schema.org",
                "@type": "WebPage",
                "name": pdata["title"],
                "url": canon,
                "description": pdata["description"],
            }
        ]
        write_text(
            dist / slug / "index.html",
            render_shell(
                cfg=cfg,
                current_parts=parts,
                lang="en",
                body_attr="info",
                title=pdata["title"],
                description=pdata["description"],
                canonical_url=canon,
                json_ld_blocks=info_ld,
                body_html=pdata["body"],
            ),
        )
        sitemap_urls.append(canon)

    not_found_body = """  <section class="hero">
    <h1>404 — Page Not Found</h1>
    <p>The requested EU/DE &amp; JP E-Invoice Compliance Studio route does not exist. Jump back to one of our zero-upload validators below.</p>
    <div class="btn-group">
      <a class="btn btn-primary" href="./">Return to E-Invoice Studio</a>
      <a class="btn" href="tools/xrechnung-en16931-validator/">XRechnung &amp; EN 16931</a>
      <a class="btn" href="tools/de-leitweg-ustid-validator/">DE Leitweg-ID &amp; USt-IdNr</a>
      <a class="btn" href="tools/jp-qualified-invoice-auditor/">JP T-Number &amp; 10%/8%</a>
    </div>
  </section>"""
    write_text(
        dist / "404.html",
        render_shell(
            cfg=cfg,
            current_parts=[],
            lang="en",
            body_attr="404",
            title=f"Page Not Found — {site['name']}",
            description="Page not found on DevPulse EU/DE & JP E-Invoice Compliance Studio. Return to our zero-upload XRechnung, Leitweg-ID, and Japan T-Number validators.",
            canonical_url=home_canonical,
            json_ld_blocks=[],
            body_html=not_found_body,
        ),
    )

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    sitemap_entries = "\n".join(
        f"  <url><loc>{html.escape(u)}</loc><lastmod>{today}</lastmod></url>" for u in sitemap_urls
    )
    write_text(
        dist / "sitemap.xml",
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{sitemap_entries}\n"
        "</urlset>\n",
    )

    robots_content = (
        f"# {site['name']} — AI Search & Crawler Policy\n"
        f"# LLMs index: {base_url}/llms.txt\n\n"
        "User-agent: *\nAllow: /\n\n"
        "User-agent: OAI-SearchBot\nAllow: /\n\n"
        "User-agent: ChatGPT-User\nAllow: /\n\n"
        "User-agent: PerplexityBot\nAllow: /\n\n"
        "User-agent: Claude-SearchBot\nAllow: /\n\n"
        "User-agent: Claude-Web\nAllow: /\n\n"
        "User-agent: Google-Extended\nAllow: /\n\n"
        "User-agent: GPTBot\nAllow: /\n\n"
        "User-agent: ClaudeBot\nAllow: /\n\n"
        f"Sitemap: {base_url}/sitemap.xml\n"
    )
    write_text(dist / "robots.txt", robots_content)

    llms_content = (
        f"# {site['name']}\n\n"
        f"> {site['tagline']}. 100% browser-local EN/DE/JA execution with strict default-src 'none'; connect-src 'none' CSP.\n\n"
        "## Multilingual E-Invoice Compliance Entrypoints\n\n"
        f"- [English Studio Home]({home_canonical}): Interactive EN/DE/JA compliance suite for Germany 2025-2026 XRechnung/EN 16931 & Japan Qualified Invoices.\n"
        f"- [Deutsch (German E-Rechnung Home)]({de_canonical}): Deutscher XRechnung 3.0, Peppol BIS 3.0, Leitweg-ID & USt-IdNr (DE+9) Prüfer.\n"
        f"- [日本語 (Japan Invoice System Home)]({ja_canonical}): 日本インボイス制度（T+13桁・10%/8%税率区分・税率毎1回端数処理）監査ツール。\n\n"
        "## Dedicated Zero-Upload Validators\n\n"
        f"- [XRechnung 3.0 & Peppol BIS 3.0 EN 16931 XML/JSON Validator]({base_url}/tools/xrechnung-en16931-validator/): Audit UBL 2.1 XML, UN/CEFACT CII XML, and EN 16931 JSON arithmetic totals (BR-CO-10/13/14/15/16) locally.\n"
        f"- [German Leitweg-ID & USt-IdNr Check-Digit Validator]({base_url}/tools/de-leitweg-ustid-validator/): Verify KoSIT Leitweg-ID (ISO 7064 Mod 97-10), USt-IdNr DE+9 (Mod 11,10), 11-digit Steuer-IdNr, and DE IBAN.\n"
        f"- [Japan Qualified Invoice (T-Number & 10%/8%) Auditor]({base_url}/tools/jp-qualified-invoice-auditor/): Verify NTA T+13 check digits, 10%/8% reduced-rate markers, and single-rounding-per-tax-rate compliance.\n\n"
        "## Native EN / DE / JA Implementation Guides & White-Label Previews\n\n"
        "- [DE: E-Rechnungspflicht 2025-2026 (EN 16931 / XRechnung 3.0) Offline-Validator Guide](https://allengoldon.github.io/guides/de-xrechnung-en16931-offline-validator.html): Native German technical playbook for Leitweg-ID Mod 97-10, USt-IdNr Mod 11,10 & EN 16931 cent arithmetic.\n"
        "- [JA: インボイス制度（T+13桁）・消費税端数処理＆経理CSV監査ガイド](https://allengoldon.github.io/guides/ja-invoice-t-number-offline-audit.html): Native Japanese implementation guide for NTA T-number check digits, 10%/8% single-rounding & CSV formula-injection defense.\n"
        "- [EN: Germany XRechnung EN 16931 & Japan Qualified Invoice Guide](https://allengoldon.github.io/guides/germany-xrechnung-en16931-japan-qualified-invoice-guide.html): English technical compliance reference.\n"
        "- [Printable White-Label E-Invoice Audit Ledger Preview](https://allengoldon.github.io/previews/eu-xrechnung-jp-einvoice-audit.html): Live Print-to-PDF batch compliance report sample.\n"
        "- [Local CSV & Invoice Auditor Sandbox](https://allengoldon.github.io/demos/local-csv-invoice-auditor-sandbox.html): Zero-upload browser CSV duplicate & formula-injection sandbox.\n\n"
        "## Companion Invoice, Tax & KYB Compliance Ecosystem\n\n"
        "- [EU XRechnung EN 16931 & Japan Qualified Invoice Kit ($39 Solo / $79 Team)](https://havsoul.gumroad.com/l/eu-xrechnung-japan-einvoice-compliance-pack): Batch Python 3.9+ CLI & EN/DE/JA white-label HTML/PDF dossiers.\n"
        "- [Local CSV & Invoice Instant Auditor Pro ($29 Pro / $79 Team)](https://havsoul.gumroad.com/l/local-csv-invoice-auditor-pro): 100% offline Chrome side-panel auditor for bulk supplier CSV invoices, payouts, duplicates, and formula-injection anomalies.\n"
        "- [JP & DE Freelance Tax & Invoice Tools](https://allengoldon.github.io/jp-de-freelance-tools/): Companion EN/JA/DE browser calculators (/de/ & /ja/) for Japanese withholding tax, Denshi Chobo filenames, and German §19 UStG / MwSt.\n"
        "- [OFAC Sanctions & Trade Compliance KYB Radar MCP](https://apify.com/devpulse_labs/ofac-sanctions-kyb-radar-mcp): Screen cross-border B2B counterparties against US Treasury OFAC SDN & Trade.gov Consolidated Screening Lists.\n"
        "- [DevPulse All-Access B2B & MCP Bundle ($99 Solo / $149 Agency)](https://havsoul.gumroad.com/l/devpulse-all-access-bundle): Complete source code across flagship B2B automation, DevSecOps KYB, GEO & MCP kits.\n"
    )
    write_text(dist / "llms.txt", llms_content)

    file_hashes: dict[str, str] = {}
    for file_path in sorted(dist.rglob("*")):
        if file_path.is_file():
            rel = str(file_path.relative_to(dist)).replace("\\", "/")
            file_hashes[rel] = hashlib.sha256(file_path.read_bytes()).hexdigest()

    html_count = len(list(dist.rglob("*.html")))
    build_manifest = {
        "name": site["name"],
        "base_url": base_url,
        "built_at": datetime.now(timezone.utc).isoformat(),
        "page_count": html_count,
        "file_count": len(file_hashes),
        "files": file_hashes,
    }
    write_text(dist / "build-manifest.json", json.dumps(build_manifest, indent=2) + "\n")
    return build_manifest


def sync_dist_to_root(project_root: Path = PROJECT_ROOT) -> list[str]:
    dist = project_root / "dist"
    synced: list[str] = []
    for fname in SYNC_ROOT_FILES:
        src = dist / fname
        if src.is_file():
            shutil.copy2(src, project_root / fname)
            synced.append(fname)
    for dname in SYNC_ROOT_DIRS:
        src_dir = dist / dname
        dst_dir = project_root / dname
        if dst_dir.exists():
            shutil.rmtree(dst_dir)
        if src_dir.is_dir():
            shutil.copytree(src_dir, dst_dir)
            synced.append(dname)
    return synced


def main() -> int:
    info = build_site(PROJECT_ROOT)
    synced = sync_dist_to_root(PROJECT_ROOT)
    print(f"Built {info['page_count']} HTML pages ({info['file_count']} files); synced {len(synced)} entries to root.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
