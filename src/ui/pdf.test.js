import { describe, it, expect } from 'vitest';
import { jsPDF } from 'jspdf';
import { buildPdf } from './pdf.js';
import { computeScores } from '../engine/scoring.js';

// Record every text and rect call with the page it lands on (mm units).
function recordingDoc() {
  const doc = new jsPDF({ unit: 'mm', format: 'letter', orientation: 'portrait' });
  const calls = [];
  const page = () => doc.internal.getCurrentPageInfo().pageNumber;
  const text = doc.text.bind(doc);
  doc.text = (t, x, y, ...rest) => {
    calls.push({ kind: 'text', page: page(), text: [].concat(t).join(' '), y });
    return text(t, x, y, ...rest);
  };
  const rect = doc.rect.bind(doc);
  doc.rect = (x, y, w, h, ...rest) => {
    calls.push({ kind: 'rect', page: page(), y, h });
    return rect(x, y, w, h, ...rest);
  };
  return { doc, calls };
}

// Walmart; no answers by default (every dimension red, three pages).
function build(answers = {}) {
  const { doc, calls } = recordingDoc();
  buildPdf('Quellwood Provisions', 'walmart', computeScores(answers, 'walmart'), doc);
  return { doc, calls };
}

describe('scorecard PDF', () => {
  it('draws one final footer per page and no "of ?" placeholder', () => {
    const { doc, calls } = build();
    const pages = doc.internal.getNumberOfPages();
    const footers = calls.filter(c => c.kind === 'text' && /^Page \d+ of /.test(c.text));
    expect(footers.map(f => f.text)).toEqual(
      Array.from({ length: pages }, (_, i) => `Page ${i + 1} of ${pages}`),
    );
    expect(calls.some(c => c.kind === 'text' && c.text.includes('of ?'))).toBe(false);
  });

  it('puts the Next Steps heading clear of the card above it', () => {
    // All-ready Walmart: Next Steps follows the last card on page 2.
    const allReady = {
      pd_gtin_valid: 'yes', pd_hierarchy: 'yes', pd_item360: 'yes',
      syn_gdsn_active: 'yes', syn_coverage: 'yes',
      edi_asn_capable: 'yes', edi_asn_timing: 'yes', edi_fsma204: 'yes', edi_label_compliant: 'yes',
      ff_otif_rate: 'yes',
      fin_cost_modeled: 'yes', fin_cash_runway: 'yes',
      prod_capacity_confirmed: 'yes', prod_lead_time: 'yes',
      comp_fsma_pcqi: 'yes', comp_allergens: 'yes',
      team_owner: 'yes', team_chargeback_process: 'yes',
    };
    const { calls } = build(allReady);
    const idx = calls.findIndex(c => c.kind === 'text' && c.text === 'Next Steps');
    expect(idx).toBeGreaterThan(-1);
    const heading = calls[idx];
    const cardBottoms = calls
      .slice(0, idx)
      .filter(c => c.kind === 'rect' && c.page === heading.page)
      .map(c => c.y + c.h);
    expect(cardBottoms.length).toBeGreaterThan(0);
    // 13 pt serif: cap height is about 3.2 mm above the baseline.
    const headingTop = heading.y - 13 * 0.3528 * 0.7;
    for (const bottom of cardBottoms) expect(headingTop).toBeGreaterThan(bottom);
  });
});
