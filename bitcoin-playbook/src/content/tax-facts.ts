/**
 * India VDA tax facts and FAQs, each tied to a source id in `content/tips.ts`.
 *
 * The rate, the TDS base, the loss set-off denial and the Schedule VDA reporting
 * requirement are the load-bearing claims on this site, so they cite the Income
 * Tax Department directly rather than a blog summary.
 */

export interface TaxFact {
  readonly id: string;
  readonly headline: string;
  readonly detail: string;
  readonly sourceId: string;
}

export const TAX_FACTS: readonly TaxFact[] = [
  {
    id: 'rate',
    headline: '30% flat, whatever your slab',
    detail:
      'Income from the transfer of a virtual digital asset is taxed at a flat 30%, plus surcharge where applicable and 4% health and education cess. Your salary slab is irrelevant — a gain of ₹10,000 is taxed at the same rate as a gain of ₹10 crore.',
    sourceId: 'itd-vda',
  },
  {
    id: 'deductions',
    headline: 'Only the cost of acquisition is deductible',
    detail:
      'No brokerage, no exchange fees, no gas fees, no interest on money borrowed to buy. The computation is sale consideration minus cost of acquisition, and that is the whole calculation.',
    sourceId: 'itd-vda',
  },
  {
    id: 'losses',
    headline: 'Losses can never be set off, or carried forward',
    detail:
      'A VDA loss cannot reduce other income, cannot reduce other VDA gains, and cannot be carried to a later year. In Schedule VDA a loss is reported as nil. Practically, this means you pay tax on your winning realisations while your losing ones are wasted.',
    sourceId: 'itd-schedule-vda',
  },
  {
    id: 'tds',
    headline: '1% TDS on the sale value, not the profit',
    detail:
      'TDS applies to the consideration paid for the transfer, once the annual threshold is crossed: ₹50,000 for an individual or HUF with no business income, ₹10,000 for other payers. It is a credit against your final tax and is claimed in your return, but the cash leaves your account when you sell.',
    sourceId: 'itd-vda',
  },
  {
    id: 'reporting',
    headline: 'Schedule VDA, transaction by transaction',
    detail:
      'VDA transfers are disclosed in Schedule VDA with the date of acquisition, date of transfer, cost of acquisition and consideration for each transfer. Schedule VDA is available in ITR-2 and ITR-3, not in ITR-1 or ITR-4, so crypto takes most salaried filers to ITR-2.',
    sourceId: 'itd-schedule-vda',
  },
  {
    id: 'renumbering',
    headline: 'Renumbered from 1 April 2026, unchanged in substance',
    detail:
      'The Income-tax Act, 2025 replaced the 1961 Act. The 30% rate that was section 115BBH now sits in section 194 (Table, Sl. No. 4); the 1% TDS that was section 194S now sits in section 393(1), Table Sl. No. 8(vi). The rate and the thresholds carried over unchanged, and Budget 2026 left them alone.',
    sourceId: 'it-act-2025-vda',
  },
  {
    id: 'equity-contrast',
    headline: 'The contrast with listed equity is stark',
    detail:
      'Long-term gains on listed equity above the annual ₹1.25 lakh exemption are taxed at 12.5%, with an exemption and no cess-loaded 30% floor. A VDA gain gets no exemption, no indexation and no set-off. If you also hold equity, the tax asymmetry is worth planning around.',
    sourceId: 'equity-cg-rates',
  },
  {
    id: 'surcharge',
    headline: 'Surcharge depends on your total income, not the gain',
    detail:
      'VDA income is treated as "any other income" for surcharge, so the 10%/15%/25% bands apply once total income crosses ₹50 lakh (and 37% above ₹5 crore in the old regime; the new regime caps at 25%). A small crypto gain can therefore carry a higher rate simply because of a large salary.',
    sourceId: 'itd-tax-rates',
  },
  {
    id: 'budget-2026',
    headline: 'Budget 2026 left the regime untouched',
    detail:
      'The Finance Act, 2026 kept the 30% rate, the 1% TDS and the loss set-off restriction exactly as they were, and instead added penalties for reporting entities that fail to file crypto transaction statements. If you were waiting for a more favourable rate before complying, that wait has not paid off.',
    sourceId: 'budget-2026-vda',
  },
];

export interface TaxFaq {
  readonly question: string;
  readonly answer: string;
  readonly sourceId?: string;
}

export const TAX_FAQ: readonly TaxFaq[] = [
  {
    question: 'Do I pay tax if I only bought and never sold?',
    answer:
      'No. The tax is triggered by the transfer of the VDA. Holding is not a taxable event, and unrealised gains are not taxed. This is why deferral is valuable under this regime.',
    sourceId: 'itd-vda',
  },
  {
    question: 'I made a loss overall. Do I still have to report?',
    answer:
      'Yes. Every transfer is disclosed in Schedule VDA, with losses shown as nil. The schedule is how the department reconciles exchange data, and not filing leaves you unable to explain transactions it already knows about.',
    sourceId: 'itd-schedule-vda',
  },
  {
    question: 'Will the 1% TDS be refunded?',
    answer:
      'TDS is a credit against your final liability, not a separate tax. If your total liability is lower than the TDS deducted, the excess comes back as a refund when you file. Reconcile the credit against Form 26AS and the Annual Information Statement first.',
    sourceId: 'itd-vda',
  },
  {
    question: 'Which ITR form do I use?',
    answer:
      'ITR-2 if the VDA activity is capital gains, which is the usual position for a salaried investor who buys and holds. ITR-3 if it is a business, for example with books of account and trading infrastructure. Schedule VDA is not available in ITR-1 or ITR-4.',
    sourceId: 'itd-schedule-vda',
  },
  {
    question: 'I keep my coins on a foreign exchange. Anything extra?',
    answer:
      'Possibly. Holdings on an offshore exchange or in an overseas wallet can be foreign assets requiring disclosure in Schedule FA, independently of Schedule VDA, with penalties under the Black Money Act for non-disclosure. Raise it explicitly with your chartered accountant.',
    sourceId: 'itd-schedule-vda',
  },
  {
    question: 'Does the 4% cess apply on top of everything?',
    answer:
      'Yes. Health and education cess is charged at 4% of income tax including surcharge, which is why the commonly quoted effective rate for most salaried investors is 31.2% rather than 30%.',
    sourceId: 'itd-vda',
  },
  {
    question: 'Do I need to pay advance tax on a big gain?',
    answer:
      'A realised gain creates a liability in the same financial year. If it is large, pay advance tax on the quarterly schedule; otherwise interest under sections 234B and 234C can be added on top of the tax itself.',
    sourceId: 'itd-tax-rates',
  },
];

export const TAX_DISCLAIMER =
  'This is an educational summary of the published rules for a resident individual, not tax advice. Rates, thresholds and forms change; confirm your own position with a chartered accountant before filing.';
