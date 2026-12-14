/**
 * The tips dataset.
 *
 * Every tip carries a reason (why), concrete actions (how), and — where it
 * matters — what breaks if you skip it (risk). Advice is aimed at one reader:
 * a 30-year-old salaried employee in a private Indian company who has a monthly
 * salary credit and no professional investing infrastructure.
 *
 * Nothing here is investment advice. The tax items cite the primary source in
 * `SOURCES`; everything else is practice, not law.
 */

export type TipCategory =
  | 'foundation'
  | 'buying'
  | 'custody'
  | 'tax'
  | 'risk'
  | 'behaviour'
  | 'scams'
  | 'advanced';

export type TipPriority = 'must' | 'strong' | 'worthwhile';
export type TipEffort = 'low' | 'medium' | 'high';

export interface Tip {
  readonly id: string;
  readonly category: TipCategory;
  readonly title: string;
  readonly priority: TipPriority;
  readonly effort: TipEffort;
  readonly why: string;
  readonly how: readonly string[];
  readonly risk?: string;
  readonly sourceId?: string;
}

export interface Source {
  readonly id: string;
  readonly label: string;
  readonly publisher: string;
  readonly url: string;
  readonly kind: 'primary' | 'secondary';
  /** 'content' sources back a written claim; 'dataset' is the price feed. */
  readonly scope: 'content' | 'dataset';
}

export const SOURCES: readonly Source[] = [
  {
    id: 'itd-vda',
    label: 'Taxation of Virtual Digital Asset (VDA)',
    publisher: 'Income Tax Department, Government of India',
    url: 'https://wmstatic-prd.incometaxindia.gov.in/web/guest/w/taxation-of-virtual-digital-asset-vda-',
    kind: 'primary',
    scope: 'content',
  },
  {
    id: 'itd-schedule-vda',
    label: 'Schedule VDA — Virtual Digital Asset (ITR reporting)',
    publisher: 'Income Tax Department, Government of India',
    url: 'https://wmstatic-prd.incometaxindia.gov.in/web/guest/w/schedule_vda',
    kind: 'primary',
    scope: 'content',
  },
  {
    id: 'itd-tax-rates',
    label: 'Tax rates and surcharge for individuals',
    publisher: 'Income Tax Department, Government of India',
    url: 'https://wm.incometaxindia.gov.in/w/tax-rates%E2%80%8B',
    kind: 'primary',
    scope: 'content',
  },
  {
    id: 'it-act-2025-vda',
    label: 'Income-tax Act, 2025: VDA provisions and renumbered sections',
    publisher: 'Mint (Livemint)',
    url: 'https://www.livemint.com/money/personal-finance/income-tax-act-2025-what-crypto-investors-should-know-about-vda-provisions-tds-and-itr-filing-rules-11790360376855.html',
    kind: 'secondary',
    scope: 'content',
  },
  {
    id: 'budget-2026-vda',
    label: 'Budget 2026 kept crypto taxation unchanged',
    publisher: 'The Economic Times',
    url: 'https://economictimes.indiatimes.com/markets/cryptocurrency/crypto-news/budget-2026-crypto-taxation-unchanged-industry-disappointed-over-missed-reforms/printarticle/127837247.cms',
    kind: 'secondary',
    scope: 'content',
  },
  {
    id: 'equity-cg-rates',
    label: 'Capital gains rates for listed equity, FY 2026-27',
    publisher: 'NISM (National Institute of Securities Markets)',
    url: 'https://www.nism.ac.in/how-capital-gains-tax-works-in-india-a-2026-27-investors-guide/',
    kind: 'secondary',
    scope: 'content',
  },
  {
    id: 'market-data',
    label: 'Daily closing prices used in every chart on this site',
    publisher: 'Yahoo Finance chart API (BTC-INR, ^NSEI, GOLDBEES.NS)',
    url: 'https://query1.finance.yahoo.com/v8/finance/chart/BTC-INR?range=10y&interval=1d',
    kind: 'primary',
    scope: 'dataset',
  },
];

export const CATEGORY_LABELS: Readonly<Record<TipCategory, string>> = {
  foundation: 'Foundations',
  buying: 'Buying cleanly in India',
  custody: 'Custody and security',
  tax: 'Tax and compliance',
  risk: 'Position sizing and risk',
  behaviour: 'Behaviour',
  scams: 'Fraud avoidance',
  advanced: 'Going deeper',
};

export const CATEGORY_BLURBS: Readonly<Record<TipCategory, string>> = {
  foundation: 'The decisions that make everything after them survivable.',
  buying: 'How to buy in rupees without freezing your bank account or overpaying.',
  custody: 'Where the coins actually live, and how not to lose them.',
  tax: 'The rules that apply to a resident Indian individual, and the paperwork they imply.',
  risk: 'Sizing the position so a bad year is an inconvenience, not a catastrophe.',
  behaviour: 'The habits that separate people who accumulate from people who churn.',
  scams: 'The specific frauds that target exactly this audience.',
  advanced: 'Optional depth, once the basics are boring.',
};

export const TIPS: readonly Tip[] = [
  // ------------------------------------------------------------- foundation
  {
    id: 'written-allocation',
    category: 'foundation',
    title: 'Write down your maximum allocation before you buy anything',
    priority: 'must',
    effort: 'low',
    why: 'The most common way retail investors lose money is not a bad asset — it is buying more after a rally and then meeting a drawdown with an oversized position. A number decided in advance, while calm, is the only reliable defence.',
    how: [
      'Choose a percentage of your net worth, commonly cited as 1-5% for a first-time investor.',
      'Write it in a note you keep: "Bitcoin will never exceed X% of my net worth."',
      'Add the review trigger: rebalance only when the sleeve drifts more than a few percentage points.',
    ],
    risk: 'Without a written limit, a 2021-style run turns a 3% sleeve into a 30% position, and the subsequent 70% drawdown becomes a life event instead of a line on a chart.',
  },
  {
    id: 'money-you-can-lose',
    category: 'foundation',
    title: 'Only use money whose complete loss would not change your life',
    priority: 'must',
    effort: 'low',
    why: 'Bitcoin has fallen more than 80% from a high and stayed down for over a year. The only way to hold through that is to not need the money.',
    how: [
      'Exclude rent, EMIs, school fees, medical money and your emergency fund.',
      'Ask: "If this went to zero tomorrow, would I change any decision in my life?" If yes, the amount is too large.',
    ],
    risk: 'Money you might need in 1-2 years is the money that gets sold at the worst possible moment.',
  },
  {
    id: 'emergency-fund-first',
    category: 'foundation',
    title: 'Build six months of expenses in cash before the first purchase',
    priority: 'must',
    effort: 'medium',
    why: 'An emergency fund is what stops a job loss or a hospital bill from forcing you to sell an investment at a loss.',
    how: [
      'Target six months of unavoidable monthly expenses in a liquid fund or sweep-in FD.',
      'Do not count credit limits or the Bitcoin balance towards it.',
    ],
    risk: 'Investing ahead of your emergency fund converts a bad month into a forced sale.',
  },
  {
    id: 'no-borrowed-money',
    category: 'foundation',
    title: 'Never buy with borrowed money, a credit card, or an EMI',
    priority: 'must',
    effort: 'low',
    why: 'Leverage converts volatility into a deadline. A 60% drawdown is survivable when it is your own money on your own timeline; it is terminal when a lender sets the timeline.',
    how: [
      'No personal loans, no credit-card rotation, no "buy now pay later".',
      'If you are tempted because you expect a rise, that is the signal to buy less, not to borrow.',
    ],
    risk: 'Leveraged crypto positions are the single most reliable way in this asset class to lose more than you invested.',
  },
  {
    id: 'not-legal-tender',
    category: 'foundation',
    title: 'Treat Bitcoin as a high-risk asset, not as money you can spend',
    priority: 'must',
    effort: 'low',
    why: 'Crypto is not legal tender in India. You cannot settle a debt in it, there is no deposit insurance, and no regulator will compensate you for a loss or a hack.',
    how: [
      'Hold it as an investment with a long horizon, not as a payments balance.',
      'Do not accept it as salary or as payment for goods without understanding the tax and legal position.',
    ],
    risk: 'Expecting consumer-protection remedies that do not exist in this asset class.',
  },
  {
    id: 'own-name-only',
    category: 'foundation',
    title: 'Use your own bank account, PAN and KYC — never a relative\'s',
    priority: 'must',
    effort: 'low',
    why: 'Exchange accounts must match the bank account and PAN. Mismatches are the most common trigger for frozen accounts and tax notices, and they are impossible to unwind after the fact.',
    how: [
      'One person, one name, across bank, exchange, PAN and wallet records.',
      'Never let a friend buy on your behalf, and never buy on behalf of someone else.',
    ],
    risk: 'Frozen accounts, blocked withdrawals, and an explanation you cannot give to a bank or an assessing officer.',
  },
  {
    id: 'records-from-day-one',
    category: 'foundation',
    title: 'Keep a cost-basis record from the very first purchase',
    priority: 'must',
    effort: 'low',
    why: 'Schedule VDA requires transaction-level disclosure: date of acquisition, date of transfer, cost of acquisition and consideration. Reconstructing five years of trades at filing time is miserable and error-prone.',
    how: [
      'Keep a spreadsheet with: date, amount in INR, BTC quantity, price, exchange, fees.',
      'Store the exchange trade statements as PDFs in the same folder.',
      'Record every withdrawal to your own wallet, with the address and transaction ID.',
    ],
    risk: 'Without records you cannot prove your cost of acquisition, which is the only deduction the law allows you.',
  },

  // ----------------------------------------------------------------- buying
  {
    id: 'registered-exchange',
    category: 'buying',
    title: 'Use only an exchange registered with FIU-IND',
    priority: 'must',
    effort: 'low',
    why: 'FIU-IND registration means the platform reports to Indian authorities. That is not a safety guarantee, but it is the difference between a traceable counterparty and an offshore unknown.',
    how: [
      'Check the exchange appears as a reporting entity with FIU-IND before depositing.',
      'Prefer platforms that issue Form 16E for TDS and a clean annual statement.',
      'Keep the KYC documents in the same folder as your trade records.',
    ],
    risk: 'Unregistered platforms leave you with no Indian recourse, no TDS certificate, and often no way to withdraw to a bank.',
  },
  {
    id: 'app-2fa',
    category: 'buying',
    title: 'Enable authenticator-app 2FA immediately, and never SMS 2FA',
    priority: 'must',
    effort: 'low',
    why: 'SMS codes are defeated by SIM-swap fraud, which is a live problem in India. An authenticator app or hardware key is not.',
    how: [
      'Turn on TOTP 2FA (Google Authenticator, Authy, or a hardware key) before the first deposit.',
      'Save the 2FA backup codes offline.',
      'Use a unique, long password from a password manager — never reused from another site.',
    ],
    risk: 'SIM-swap account takeovers end with your balance gone and the exchange treating it as authorised activity.',
  },
  {
    id: 'withdraw-to-self-custody',
    category: 'buying',
    title: 'Move Bitcoin to a wallet you control once you cross ₹25,000-50,000',
    priority: 'strong',
    effort: 'medium',
    why: 'An exchange balance is a claim on a company. Company failure, a hack, a freeze or a withdrawal halt all become your problem at once.',
    how: [
      'Set a threshold and follow it: above the threshold, withdraw monthly.',
      'Batch withdrawals so network fees stay a small share of the amount.',
    ],
    risk: 'Exchange insolvency is not covered by any insurance in India. Your balance is an unsecured claim.',
  },
  {
    id: 'bitcoin-network-only',
    category: 'buying',
    title: 'Withdraw on the Bitcoin network — not BEP20 or another chain',
    priority: 'must',
    effort: 'low',
    why: 'Wrapped or bridged versions are not bitcoin. They are IOUs issued on another chain, with extra counterparty risk and often no path back.',
    how: [
      'Choose "Bitcoin (BTC)" and the native network when withdrawing.',
      'If the fee looks suspiciously low, you are almost certainly on the wrong network.',
    ],
    risk: 'Sending to the wrong chain can permanently lose the funds, and a wrapped token is not eligible for the same self-custody guarantees.',
  },
  {
    id: 'test-transaction',
    category: 'buying',
    title: 'Send a small test amount first, every time you use a new address',
    priority: 'must',
    effort: 'low',
    why: 'Bitcoin transfers are irreversible. A five-minute test is the cheapest insurance in this entire list.',
    how: [
      'Send a small amount to the new address and confirm it arrives.',
      'Only then send the rest.',
      'For a new wallet, confirm the seed phrase restores the same address before funding it.',
    ],
    risk: 'A single mistyped or wrong-network transfer is unrecoverable by anyone, including the exchange.',
  },
  {
    id: 'verify-address',
    category: 'buying',
    title: 'Copy-paste addresses, then verify the first and last six characters',
    priority: 'must',
    effort: 'low',
    why: 'Malware and clipboard hijackers replace copied addresses with their own. The only defence is checking the string you actually pasted.',
    how: [
      'Never type an address by hand.',
      'After pasting, compare the first and last six characters against the source.',
      'Prefer QR codes or address-book whitelisting for repeat withdrawals.',
    ],
    risk: 'Clipboard malware silently redirects a withdrawal and the funds are gone with no recourse.',
  },
  {
    id: 'prefer-inr-rails',
    category: 'buying',
    title: 'Prefer UPI and bank transfer over P2P',
    priority: 'strong',
    effort: 'low',
    why: 'P2P counterparties can be mules for tainted money. When a fraud complaint is traced to the payment, the receiving account is frozen — including yours, even if you did nothing wrong.',
    how: [
      'Use the exchange\'s own INR deposit rails where available.',
      'If you must use P2P, trade only with long-history verified users, ensure the payer name matches, and keep every receipt.',
    ],
    risk: 'Bank accounts frozen for months during a police investigation you are not part of.',
  },
  {
    id: 'total-cost',
    category: 'buying',
    title: 'Compare the all-in cost, not the advertised fee',
    priority: 'worthwhile',
    effort: 'low',
    why: 'The real cost of a round trip is the spread plus the trading fee plus the withdrawal fee plus 1% TDS on the way out. On small amounts, these add up to a meaningful drag.',
    how: [
      'Compute the cost of buying ₹10,000 and selling it at the same price on two platforms.',
      'Include the network fee you will pay to withdraw.',
    ],
    risk: 'A 1.5% spread plus 1% TDS means a trade needs roughly a 2.5% move just to break even.',
  },
  {
    id: 'sip-not-feeling',
    category: 'buying',
    title: 'Buy a fixed amount on a fixed date, not when you feel confident',
    priority: 'strong',
    effort: 'low',
    why: 'Scheduled buying removes the two decisions people get wrong: buying more at the top and stopping at the bottom. Bear markets are when a fixed contribution buys the most.',
    how: [
      'Set a monthly amount you can sustain through a bad year and automate it.',
      'Do not increase it after a rally, and do not pause it during a crash.',
    ],
    risk: 'Stopping contributions during a drawdown is the single most damaging habit in systematic investing.',
  },

  // ---------------------------------------------------------------- custody
  {
    id: 'not-your-keys',
    category: 'custody',
    title: 'Understand "not your keys, not your coins" before you hold real money',
    priority: 'must',
    effort: 'low',
    why: 'A wallet does not store coins. It stores the private key that authorises moving them. Whoever holds the key controls the balance, and there is no password reset.',
    how: [
      'Learn the difference between a public address (safe to share) and a seed phrase (never to be shared).',
      'Read one guide end-to-end before your first self-custody withdrawal.',
    ],
    risk: 'Losing the seed phrase means the coins are gone permanently, with no recovery process anywhere in the world.',
  },
  {
    id: 'hardware-wallet',
    category: 'custody',
    title: 'Buy a hardware wallet once the balance justifies it',
    priority: 'strong',
    effort: 'medium',
    why: 'A hardware wallet keeps the private key offline, so malware on your computer cannot exfiltrate it. It is the standard answer above roughly ₹2 lakh.',
    how: [
      'Buy directly from the manufacturer, never from a marketplace reseller.',
      'Generate the seed on the device itself; never accept a pre-filled seed card.',
      'Verify the device packaging and firmware before use.',
    ],
    risk: 'A tampered or pre-seeded device gives you a wallet someone else already controls.',
  },
  {
    id: 'seed-offline',
    category: 'custody',
    title: 'Write the seed phrase offline, in two locations, and never digitise it',
    priority: 'must',
    effort: 'medium',
    why: 'Every digital copy is a copy that can be stolen, synced to a cloud backup, or captured by malware. Paper or stamped steel stored in two separate physical places survives fire, theft and hard-drive failure.',
    how: [
      'Write it by hand, verify it twice, and store the two copies in different buildings.',
      'Consider a metal backup if the amount is large.',
      'Never photograph it, never type it into a website, never email it to yourself.',
    ],
    risk: 'A cloud-synced photo of your seed phrase is a theft waiting for the right malware.',
  },
  {
    id: 'test-restore',
    category: 'custody',
    title: 'Test a restore before you need it',
    priority: 'strong',
    effort: 'medium',
    why: 'An untested backup is a hope, not a backup. The only way to know your seed phrase is correct is to wipe a device and restore from it.',
    how: [
      'On a spare device or after moving funds to a temporary wallet, restore from the written seed.',
      'Confirm the restored wallet shows the same receiving addresses.',
    ],
    risk: 'Discovering a transcription error at the moment you actually need to recover.',
  },
  {
    id: 'no-seed-sharing',
    category: 'custody',
    title: 'Treat any request for your seed phrase as theft, without exception',
    priority: 'must',
    effort: 'low',
    why: 'No exchange, wallet vendor, support agent, government body or giveaway will ever need your seed phrase. The request itself is the fraud.',
    how: [
      'Refuse, and stop the conversation.',
      'Never enter a seed phrase into any website, even one that looks like your wallet vendor.',
    ],
    risk: 'Seed phrase disclosure is total, instant and irreversible loss.',
  },
  {
    id: 'separate-hot-cold',
    category: 'custody',
    title: 'Keep a small hot wallet for convenience and cold storage for savings',
    priority: 'worthwhile',
    effort: 'medium',
    why: 'Using a hardware wallet for every small transaction is friction that pushes people back to keeping everything on an exchange. Separating spending money from savings money solves both problems.',
    how: [
      'Keep only what you would spend or move in the next month in a phone wallet.',
      'Move the rest to the hardware wallet on a schedule.',
    ],
  },
  {
    id: 'inheritance',
    category: 'custody',
    title: 'Make sure someone can recover the coins if you cannot',
    priority: 'strong',
    effort: 'high',
    why: 'Unrecoverable bitcoin is lost bitcoin. A seed phrase only one person knows is a single point of failure with no legal remedy.',
    how: [
      'Write instructions that name the wallet software and where the seed copies are, without revealing the seed itself.',
      'Consider a multisig or a sealed-letter arrangement with a trusted person.',
      'Review the plan when your circumstances change.',
    ],
    risk: 'A family that cannot find the keys has inherited nothing.',
  },

  // -------------------------------------------------------------------- tax
  {
    id: 'tax-30-flat',
    category: 'tax',
    title: 'Assume 30% flat tax on every gain, with almost no deductions',
    priority: 'must',
    effort: 'low',
    why: 'Income from the transfer of a VDA is taxed at a flat 30% regardless of your slab. Only the cost of acquisition is deductible — not brokerage, not exchange fees, not gas fees, not interest.',
    how: [
      'Model every sale at 30% plus 4% cess, so about 31.2% for most salaried investors.',
      'Add surcharge if your total income exceeds ₹50 lakh.',
      'Do not plan around deductions that do not exist.',
    ],
    sourceId: 'itd-vda',
  },
  {
    id: 'tax-no-loss-setoff',
    category: 'tax',
    title: 'Plan around the fact that VDA losses can never be set off',
    priority: 'must',
    effort: 'medium',
    why: 'A VDA loss cannot be set off against other income, against other VDA gains, or carried forward. You pay tax on every winning realisation while losing realisations give you nothing.',
    how: [
      'Prefer fewer, larger realisations over frequent trading.',
      'Never assume a losing trade will offset a winning one.',
      'Report loss rows as nil in Schedule VDA — the schedule is how the department matches exchange data.',
    ],
    risk: 'Churning a position in a choppy market can leave you with tax due on months that gained while the losing months are simply wasted.',
    sourceId: 'itd-schedule-vda',
  },
  {
    id: 'tax-tds-on-value',
    category: 'tax',
    title: 'Remember TDS is 1% of the sale value, not of the profit',
    priority: 'must',
    effort: 'low',
    why: 'Tax is deducted at source on the consideration, so a thin gain can be almost entirely consumed by TDS at the moment of sale. It is credited against your final liability, but the cash leaves your account immediately.',
    how: [
      'Expect no TDS only below ₹50,000 of annual consideration as an individual without business income (₹10,000 for other payers).',
      'Reconcile TDS with Form 26AS and the Annual Information Statement before filing.',
      'Claim the credit in the return — if your final liability is lower, it comes back as a refund.',
    ],
    risk: 'Unclaimed TDS credit is money left with the department.',
    sourceId: 'itd-vda',
  },
  {
    id: 'tax-crypto-to-crypto',
    category: 'tax',
    title: 'Treat a crypto-to-crypto swap as a taxable sale',
    priority: 'strong',
    effort: 'low',
    why: 'Trading bitcoin for another token is a transfer of a VDA. It triggers the 30% computation on any gain, even though no rupees reached your bank.',
    how: [
      'Record the INR value of both legs at the time of the swap.',
      'Do not assume "I did not withdraw, so there is nothing to report".',
    ],
    sourceId: 'itd-vda',
  },
  {
    id: 'tax-schedule-vda',
    category: 'tax',
    title: 'Report every transfer in Schedule VDA of ITR-2 (or ITR-3)',
    priority: 'must',
    effort: 'medium',
    why: 'VDA income is disclosed in Schedule VDA with transaction-level detail: acquisition date, transfer date, cost of acquisition and consideration. Schedule VDA is not available in ITR-1 or ITR-4, so crypto takes most salaried filers to ITR-2.',
    how: [
      'File ITR-2 if you treat it as capital gains; ITR-3 if you run it as a business.',
      'Enter each transfer separately — a net figure is not accepted.',
      'Keep INR-denominated records for every transfer.',
    ],
    sourceId: 'itd-schedule-vda',
  },
  {
    id: 'tax-advance-tax',
    category: 'tax',
    title: 'Pay advance tax on realised gains to avoid interest',
    priority: 'strong',
    effort: 'medium',
    why: 'A large gain realised in June creates a tax liability due in the same financial year. Leaving it all to filing time attracts interest under sections 234B and 234C.',
    how: [
      'Estimate the tax on realised gains each quarter and pay advance tax.',
      'Recompute after any large sale.',
    ],
    sourceId: 'itd-tax-rates',
  },
  {
    id: 'tax-offshore-fa',
    category: 'tax',
    title: 'Disclose holdings on offshore exchanges as foreign assets',
    priority: 'strong',
    effort: 'medium',
    why: 'Crypto held on a foreign exchange or in an overseas wallet may be a foreign asset requiring disclosure in Schedule FA, independently of Schedule VDA. Non-disclosure carries penalties under the Black Money Act.',
    how: [
      'If you use an offshore platform, tell your chartered accountant explicitly.',
      'Keep the account statements for the period the account was held, not just when you traded.',
    ],
    sourceId: 'itd-schedule-vda',
  },
  {
    id: 'tax-deferral',
    category: 'tax',
    title: 'Use deferral deliberately: unrealised gains are not taxed',
    priority: 'worthwhile',
    effort: 'low',
    why: 'The tax is triggered by transfer. Holding is not a taxable event, so a long-term holder pays once at the end instead of repeatedly along the way — and gets the full benefit of netting within that single realisation.',
    how: [
      'Decide the holding horizon and stick to it.',
      'Do not sell to "lock in" a gain you do not need.',
    ],
    sourceId: 'itd-vda',
  },
  {
    id: 'tax-gifts',
    category: 'tax',
    title: 'Understand how gifted crypto is taxed',
    priority: 'worthwhile',
    effort: 'low',
    why: 'A gift of a VDA is taxed in the recipient\'s hands as income from other sources at slab rates when total gifts from non-relatives exceed ₹50,000 in a year. Gifts from specified relatives, and on marriage, are exempt.',
    how: [
      'Keep the gift deed and the value on the date of transfer.',
      'When the recipient later sells, the 30% rules apply to that transfer.',
    ],
    sourceId: 'itd-vda',
  },

  // ------------------------------------------------------------------- risk
  {
    id: 'size-for-drawdown',
    category: 'risk',
    title: 'Size the position so an 80% drawdown does not change your plans',
    priority: 'must',
    effort: 'low',
    why: 'An 81% decline is not a hypothetical in this asset: it happened from December 2017 to December 2018. Sizing for the drawdown you can actually see in the data is the whole exercise.',
    how: [
      'Compute what your sleeve would be worth after an 80% fall, and check that you would still sleep.',
      'Reduce the percentage until the answer is yes.',
    ],
    risk: 'The investors who sold at the bottom were not wrong about bitcoin; they were oversize for their own tolerance.',
  },
  {
    id: 'expect-volatility',
    category: 'risk',
    title: 'Expect the volatility, do not be surprised by it',
    priority: 'strong',
    effort: 'low',
    why: 'Bitcoin\'s annualised volatility has been roughly three to four times that of the Nifty 50. Daily moves of 5-10% are ordinary, not a crisis.',
    how: [
      'Look at the drawdown chart on this site once, properly, before investing.',
      'Decide in advance what you will do during the next 50% fall — the answer should be "keep buying the scheduled amount".',
    ],
  },
  {
    id: 'rebalance-mechanically',
    category: 'risk',
    title: 'Rebalance back to your target percentage after big moves',
    priority: 'strong',
    effort: 'medium',
    why: 'Rebalancing is the only mechanism that mechanically takes profit after a rally and buys after a fall, without needing a forecast. It also keeps the sleeve from quietly becoming the portfolio.',
    how: [
      'Set a band, for example rebalance when the sleeve drifts more than 25% from its target.',
      'Prefer rebalancing by adjusting new contributions before selling, because selling triggers tax.',
    ],
  },
  {
    id: 'no-leverage',
    category: 'risk',
    title: 'No leverage, no futures, no margin, no "3x" tokens',
    priority: 'must',
    effort: 'low',
    why: 'Leverage does not increase your return, it increases your probability of ruin. In an asset that moves 10% in a day, a 3x position is a coin flip on survival.',
    how: [
      'If a platform offers leverage prominently, that is a reason to use a different platform.',
      'Do not touch perpetual futures to "hedge" a spot position you intend to keep.',
    ],
    risk: 'Liquidation converts a temporary drawdown into a permanent loss.',
  },
  {
    id: 'satellite-not-core',
    category: 'risk',
    title: 'Keep Bitcoin a satellite, not the core of your portfolio',
    priority: 'strong',
    effort: 'low',
    why: 'A core of equity index funds does the reliable work. Bitcoin is an asymmetric bet with a real chance of going to zero and no cash flow to value it by.',
    how: [
      'Automate the index SIP first, and treat the Bitcoin contribution as the second transfer.',
      'Do not count Bitcoin in the corpus you are relying on for retirement.',
    ],
  },

  // -------------------------------------------------------------- behaviour
  {
    id: 'check-rarely',
    category: 'behaviour',
    title: 'Check the price rarely — weekly at most',
    priority: 'strong',
    effort: 'low',
    why: 'Frequent price-checking increases the chance you act on noise. The information content of a 3% daily move is approximately zero for someone with a multi-year horizon.',
    how: [
      'Remove price widgets from your phone home screen.',
      'Turn off exchange notifications and price alerts.',
    ],
  },
  {
    id: 'keep-buying-drawdowns',
    category: 'behaviour',
    title: 'Keep buying during drawdowns — that is where the outcome is made',
    priority: 'strong',
    effort: 'low',
    why: 'A fixed monthly contribution buys more units when prices are low. Pausing during a crash is mathematically the same as buying high and skipping the discount.',
    how: [
      'Automate the purchase so the decision is already made.',
      'If you want to do something during a crash, review your written allocation rule instead of the price.',
    ],
  },
  {
    id: 'ignore-predictions',
    category: 'behaviour',
    title: 'Ignore price predictions, including confident ones',
    priority: 'worthwhile',
    effort: 'low',
    why: 'Nobody has a reliable short-term forecast for this asset, and the people publishing them are usually selling something. Forecasts are entertainment, not information.',
    how: [
      'Judge advice by whether it survives the drawdown chart on this site.',
      'Prefer sources that state what they do not know.',
    ],
  },
  {
    id: 'log-decisions',
    category: 'behaviour',
    title: 'Write down why you bought, and revisit it once a year',
    priority: 'worthwhile',
    effort: 'low',
    why: 'A written thesis is the only way to tell the difference between a plan and a mood. It also makes it obvious when your reason has stopped being true.',
    how: [
      'One paragraph: what you expect, over what horizon, and what would change your mind.',
      'Re-read it annually, not during a crash.',
    ],
  },

  // ------------------------------------------------------------------ scams
  {
    id: 'scam-seed',
    category: 'scams',
    title: 'No legitimate person or site ever needs your seed phrase',
    priority: 'must',
    effort: 'low',
    why: 'This is the single highest-value rule on the page. Every seed-phrase request — from "support", from a wallet "validation" page, from a giveaway — is theft.',
    how: [
      'Never type a seed phrase into anything except your own hardware wallet.',
      'Bookmark your exchange and wallet sites; never reach them through a search result or a link in a message.',
    ],
  },
  {
    id: 'scam-recovery',
    category: 'scams',
    title: 'Anyone offering to recover lost crypto is running a second scam',
    priority: 'must',
    effort: 'low',
    why: 'Blockchain transfers are irreversible by design. A "recovery service" cannot reverse them, and its real product is a second payment from you.',
    how: [
      'Do not pay for recovery, investigation, or "unlocking".',
      'Report the original fraud to the cybercrime portal instead.',
    ],
  },
  {
    id: 'scam-groups',
    category: 'scams',
    title: 'Leave WhatsApp and Telegram "VIP trading" groups',
    priority: 'strong',
    effort: 'low',
    why: 'These groups manufacture social proof with fake profit screenshots, then route deposits to a platform they control. Withdrawals stop working exactly when you try to take money out.',
    how: [
      'Treat unsolicited investment group invitations as fraud by default.',
      'Verify any platform independently, never through a link provided by the group.',
    ],
    risk: 'The withdrawal block is the fraud — by then the money is already gone.',
  },
  {
    id: 'scam-fake-apps',
    category: 'scams',
    title: 'Install wallet apps only from the official store listing, and verify the developer',
    priority: 'strong',
    effort: 'low',
    why: 'Fake wallet apps with nearly identical names are a standard attack. Once installed, they capture the seed phrase during "setup".',
    how: [
      'Check the developer name and download count, and cross-check the link on the vendor\'s own site.',
      'Be suspicious of any app that asks for a seed phrase to "import" or "validate".',
    ],
  },
  {
    id: 'scam-job-offers',
    category: 'scams',
    title: 'Beware job offers and task apps that pay in crypto',
    priority: 'strong',
    effort: 'low',
    why: 'A common pattern: small payments build trust, then you are asked to deposit your own money to "unlock" larger tasks. The deposits are the fraud.',
    how: [
      'Never pay to receive work or to release a payout.',
      'Verify the employer independently, not through the app that recruited you.',
    ],
  },

  // --------------------------------------------------------------- advanced
  {
    id: 'verify-on-explorer',
    category: 'advanced',
    title: 'Learn to verify a transaction on a public block explorer',
    priority: 'worthwhile',
    effort: 'medium',
    why: 'A block explorer is the independent record. Being able to check that a transaction is confirmed — and to see what actually moved — removes your dependence on an exchange\'s status page.',
    how: [
      'Paste a transaction ID into a public explorer and read the confirmations, inputs and outputs.',
      'Confirm your own withdrawal arrived on-chain, not just that the exchange said "sent".',
    ],
  },
  {
    id: 'multisig',
    category: 'advanced',
    title: 'Consider multisig if the holding becomes genuinely large',
    priority: 'worthwhile',
    effort: 'high',
    why: 'A single seed phrase is a single point of failure, whether from theft, loss or death. Multisig requires several keys to spend, so no single compromised key is sufficient.',
    how: [
      'Use a well-reviewed multisig setup and store keys in separate locations.',
      'Test the recovery path with small amounts before committing the balance.',
    ],
    risk: 'Multisig done casually is more dangerous than a single hardware wallet. Complexity is its own failure mode.',
  },
  {
    id: 'watch-only',
    category: 'advanced',
    title: 'Use a watch-only wallet to monitor a balance without exposing keys',
    priority: 'worthwhile',
    effort: 'medium',
    why: 'You can check a cold-storage balance from a phone without the keys ever being present on that device. Monitoring and custody should not require the same device.',
    how: [
      'Export the extended public key (xpub) from the hardware wallet.',
      'Import it into a watch-only wallet; verify it derives the same addresses.',
    ],
  },
  {
    id: 'own-node',
    category: 'advanced',
    title: 'Run your own node if verification matters to you',
    priority: 'worthwhile',
    effort: 'high',
    why: 'A node lets you verify the rules and your own balances without trusting anyone\'s server. It is the difference between using bitcoin and taking someone\'s word about bitcoin.',
    how: [
      'Run a full node on spare hardware and connect your wallet to it.',
      'Budget the disk space and the initial sync time before starting.',
    ],
  },
];

export const PRIORITY_LABELS: Readonly<Record<TipPriority, string>> = {
  must: 'Non-negotiable',
  strong: 'Strongly advised',
  worthwhile: 'Worth doing',
};

export function tipsByCategory(category: TipCategory): readonly Tip[] {
  return TIPS.filter((tip) => tip.category === category);
}

export function tipById(id: string): Tip | undefined {
  return TIPS.find((tip) => tip.id === id);
}
