# DevPulse EU/DE & JP E-Invoice Compliance Studio

> **100% Client-Side, Zero-Upload EN/DE/JA E-Invoice Compliance Studio**  
> Live GitHub Pages: **https://allengoldon.github.io/eu-de-jp-einvoice-validator-studio/**  
> Enforced by strict CSP: `default-src 'none'; connect-src 'none'` — zero external CDNs, zero analytics, zero `innerHTML`.

## Capabilities

1. **XRechnung 3.0, Peppol BIS 3.0 & EN 16931 XML/JSON Validator (Germany 2025–2026 E-Rechnung)**
   - Zero-dependency pure-JS XML & JSON parser supporting UBL 2.1 (`Invoice` / `CreditNote`), UN/CEFACT CII (`CrossIndustryInvoice` / ZUGFeRD), and EN 16931 JSON.
   - Audits mandatory `BT-1`, `BT-2`, `BT-3`, `BT-5`, `BT-10` (BuyerReference / Leitweg-ID), Seller `BG-4`, Buyer `BG-7`, line-item arithmetic `BG-25`, and `BR-CO-10` / `BR-CO-13` / `BR-CO-14` / `BR-CO-15` / `BR-CO-16` totals.
   - Export downloadable Markdown Compliance Briefs and JSON Audit Reports locally.

2. **German Identifier Check-Digit Validator**
   - **Leitweg-ID:** KoSIT format + ISO/IEC 7064 Mod 97-10 check digits & Bundesland/Bund authority prefix decoding.
   - **USt-IdNr (`DE` + 9 digits):** Official BZSt ISO/IEC 7064 Mod 11, 10 check-digit verification.
   - **Steuer-IdNr (11 digits):** §139b AO digit distribution & Mod 11, 10 check-digit check.
   - **German IBAN (22 chars):** Mod 97 check & Bankleitzahl (BLZ) extraction.

3. **Japan Qualified Invoice System (インボイス制度) Auditor**
   - **T-Number (`T` + 13 digits):** Full-width/half-width normalization + official NTA corporate check-digit verification (`9 - (∑ Pₙ·Qₙ mod 9)`).
   - **10% / 8% Dual-Tax & Rounding Auditor:** Separates 10% standard and 8% reduced (`※`) subtotals, supports tax-excluded (`税抜`) and tax-included (`税込`) modes, and catches illegal per-line rounding drift against the NTA single-rounding-per-tax-rate rule.

## Companion Tools & Ecosystem

- [**Local CSV & Invoice Instant Auditor Pro ($19/$39)**](https://havsoul.gumroad.com/l/local-csv-invoice-auditor-pro)
- [**JP & DE Freelance Tax & Invoice Tools**](https://allengoldon.github.io/jp-de-freelance-tools/)
- [**OFAC Sanctions & Trade KYB Radar MCP (Apify)**](https://apify.com/devpulse_labs/ofac-sanctions-kyb-radar-mcp)
- [**DevPulse All-Access B2B & MCP Bundle ($99/$149)**](https://havsoul.gumroad.com/l/devpulse-all-access-bundle)

## Local Build & Verification

```bash
python3 -B scripts/build_site.py
python3 -B -m unittest discover -s tests -v
```
