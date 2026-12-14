/* Bitcoin Playbook — client-side enhancement.
 *
 * Everything here is progressive: with JavaScript disabled the pages are fully
 * readable and the server-rendered figures are still correct. The script only
 * (a) refreshes the live price, (b) filters tips that are already in the DOM,
 * and (c) recomputes the two calculators from data embedded by the server.
 */
(function () {
  'use strict';

  var inrFull = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  });

  function inr(value) {
    return Number.isFinite(value) ? inrFull.format(value) : '—';
  }

  function inrCompact(value) {
    if (!Number.isFinite(value)) return '—';
    var abs = Math.abs(value);
    var sign = value < 0 ? '-' : '';
    if (abs >= 1e7) return sign + '₹' + (abs / 1e7).toFixed(2) + ' Cr';
    if (abs >= 1e5) return sign + '₹' + (abs / 1e5).toFixed(1) + ' L';
    if (abs >= 1e3) return sign + '₹' + (abs / 1e3).toFixed(1) + 'k';
    return sign + '₹' + abs.toFixed(0);
  }

  function pct(value, digits) {
    if (!Number.isFinite(value)) return '—';
    return value.toFixed(digits === undefined ? 1 : digits) + '%';
  }

  function pageData() {
    var node = document.getElementById('page-data');
    if (!node) return null;
    try {
      return JSON.parse(node.textContent || '{}');
    } catch (error) {
      return null;
    }
  }

  function line(label, value, tone) {
    var cls = 'calc-line' + (tone ? ' is-' + tone : '');
    return '<div class="' + cls + '"><span>' + label + '</span><span>' + value + '</span></div>';
  }

  /* ------------------------------------------------------- live price --- */
  function initLivePrice() {
    var priceNode = document.querySelector('[data-live-price]');
    var changeNode = document.querySelector('[data-live-change]');
    if (!priceNode) return;

    function refresh() {
      fetch('/api/price', { headers: { accept: 'application/json' } })
        .then(function (response) {
          if (!response.ok) throw new Error('bad status ' + response.status);
          return response.json();
        })
        .then(function (spot) {
          if (typeof spot.priceInr !== 'number') return;
          priceNode.textContent = inr(spot.priceInr);
          if (changeNode && typeof spot.change24hPct === 'number') {
            var up = spot.change24hPct >= 0;
            changeNode.textContent =
              (up ? '+' : '') + spot.change24hPct.toFixed(2) + '% in the last 24 hours';
            changeNode.classList.toggle('is-gain', up);
            changeNode.classList.toggle('is-loss', !up);
          }
        })
        .catch(function () {
          /* Keep the server-rendered value; a failed refresh is not user-visible. */
        });
    }

    refresh();
    window.setInterval(refresh, 60000);
  }

  /* ---------------------------------------------------- tips filtering --- */
  function initTipFilters() {
    var root = document.querySelector('[data-filters]');
    if (!root) return;
    var search = root.querySelector('[data-filter-search]');
    var status = root.querySelector('[data-filter-status]');
    var tips = Array.prototype.slice.call(document.querySelectorAll('[data-tip]'));
    var groups = Array.prototype.slice.call(document.querySelectorAll('[data-tip-group]'));
    var state = { category: 'all', priority: 'all', query: '' };

    function apply() {
      var visible = 0;
      tips.forEach(function (tip) {
        var matchesCategory = state.category === 'all' || tip.getAttribute('data-category') === state.category;
        var matchesPriority = state.priority === 'all' || tip.getAttribute('data-priority') === state.priority;
        var haystack = (tip.textContent || '').toLowerCase();
        var matchesQuery = state.query === '' || haystack.indexOf(state.query) !== -1;
        var show = matchesCategory && matchesPriority && matchesQuery;
        tip.classList.toggle('is-hidden', !show);
        if (show) visible += 1;
      });
      groups.forEach(function (group) {
        var any = group.querySelector('[data-tip]:not(.is-hidden)');
        group.classList.toggle('is-hidden', !any);
      });
      if (status) {
        status.textContent =
          visible === tips.length
            ? 'Showing all ' + tips.length + ' tips.'
            : 'Showing ' + visible + ' of ' + tips.length + ' tips.';
      }
    }

    function wireChips(attribute, key) {
      var chips = Array.prototype.slice.call(root.querySelectorAll('[data-filter-' + attribute + ']'));
      chips.forEach(function (chip) {
        chip.addEventListener('click', function () {
          chips.forEach(function (other) {
            other.classList.toggle('is-active', other === chip);
          });
          state[key] = chip.getAttribute('data-filter-' + attribute);
          apply();
        });
      });
    }

    wireChips('category', 'category');
    wireChips('priority', 'priority');
    if (search) {
      search.addEventListener('input', function () {
        state.query = (search.value || '').trim().toLowerCase();
        apply();
      });
    }
    apply();
  }

  /* ---------------------------------------------------- tax calculator --- */
  function surchargeRate(income, regime, slabs) {
    var table = slabs[regime] || [];
    var rate = 0;
    for (var i = 0; i < table.length; i += 1) {
      if (income > table[i].aboveInr) rate = table[i].rate;
    }
    return rate;
  }

  function initTaxCalculator() {
    var root = document.querySelector('[data-tax-calculator]');
    if (!root) return;
    var data = pageData();
    if (!data || !data.tax) return;
    var tax = data.tax;

    var gainInput = root.querySelector('[data-tax-gain]');
    var gainRange = root.querySelector('[data-tax-gain-range]');
    var incomeInput = root.querySelector('[data-tax-income]');
    var regimeInput = root.querySelector('[data-tax-regime]');
    var output = root.querySelector('[data-tax-output]');

    function compute() {
      var gain = Math.max(0, Number(gainInput.value) || 0);
      var income = Math.max(0, Number(incomeInput.value) || 0);
      var regime = regimeInput.value === 'old' ? 'old' : 'new';

      var baseTax = gain * tax.vdaRate;
      var sRate = surchargeRate(income, regime, tax.surchargeSlabs);
      var surcharge = baseTax * sRate;
      var cess = (baseTax + surcharge) * tax.cessRate;
      var totalTax = baseTax + surcharge + cess;
      var net = gain - totalTax;
      var effective = gain > 0 ? (totalTax / gain) * 100 : 0;

      // The same gain under listed-equity long-term rules, for contrast.
      var equityExemption = 125000;
      var equityTaxable = Math.max(0, gain - equityExemption);
      var equityTax = equityTaxable * (tax.equity.equityLtcgRatePct / 100);

      var html =
        '<p class="calc-headline">' + inr(totalTax) + '</p>' +
        '<p class="calc-sub">Total tax on a ' + inr(gain) + ' realised gain — an effective rate of ' +
        pct(effective, 2) + ' of the gain.</p>' +
        line('Tax at 30%', inr(baseTax)) +
        line('Surcharge at ' + pct(sRate * 100, 0), inr(surcharge)) +
        line('Health and education cess at 4%', inr(cess)) +
        line('Total tax', inr(totalTax), 'total') +
        line('You keep', inr(net), net >= 0 ? 'gain' : 'loss') +
        line('Effective rate on the gain', pct(effective, 2)) +
        '<p class="calc-sub calc-note">For contrast, the same gain from listed equity held over a year ' +
        '(12.5% above the ₹1.25 lakh exemption) would attract about ' + inr(equityTax) +
        ' — roughly ' + (totalTax > 0 ? (totalTax / Math.max(equityTax, 1)).toFixed(1) : '0') + '× less.</p>';

      output.innerHTML = html;
    }

    function syncFromRange() {
      gainInput.value = gainRange.value;
      compute();
    }

    gainInput.addEventListener('input', function () {
      gainRange.value = gainInput.value;
      compute();
    });
    gainRange.addEventListener('input', syncFromRange);
    incomeInput.addEventListener('input', compute);
    regimeInput.addEventListener('change', compute);
    compute();
  }

  /* ---------------------------------------------------- SIP calculator --- */
  function xirr(cashflows) {
    var hasPos = false;
    var hasNeg = false;
    cashflows.forEach(function (cf) {
      if (cf.amount > 0) hasPos = true;
      if (cf.amount < 0) hasNeg = true;
    });
    if (!hasPos || !hasNeg) return null;
    var t0 = cashflows[0].time;
    function npv(rate) {
      var sum = 0;
      for (var i = 0; i < cashflows.length; i += 1) {
        var years = (cashflows[i].time - t0) / (365.25 * 86400000);
        sum += cashflows[i].amount / Math.pow(1 + rate, years);
      }
      return sum;
    }
    var lo = -0.9999;
    var hi = 1;
    var fLo = npv(lo);
    var fHi = npv(hi);
    var candidates = [1, 10, 100, 1000];
    for (var c = 0; c < candidates.length; c += 1) {
      if (isFinite(fLo) && isFinite(fHi) && fLo * fHi <= 0) break;
      hi = candidates[c];
      fHi = npv(hi);
    }
    if (!isFinite(fLo) || !isFinite(fHi) || fLo * fHi > 0) return null;
    for (var i = 0; i < 200; i += 1) {
      var mid = (lo + hi) / 2;
      var fMid = npv(mid);
      if (!isFinite(fMid)) return null;
      if (fLo * fMid < 0) { hi = mid; fHi = fMid; } else { lo = mid; fLo = fMid; }
    }
    return (lo + hi) / 2;
  }

  function simulate(series, monthly, startDate) {
    var startIndex = 0;
    for (var i = 0; i < series.length; i += 1) {
      if (series[i][0] >= startDate) { startIndex = i; break; }
      if (i === series.length - 1) return null;
    }
    var units = 0;
    var invested = 0;
    var months = 0;
    var lastMonth = '';
    var firstTime = null;
    var cashflows = [];
    for (var j = startIndex; j < series.length; j += 1) {
      var date = series[j][0];
      var price = series[j][1];
      var month = date.substring(0, 7);
      if (month !== lastMonth) {
        lastMonth = month;
        units += monthly / price;
        invested += monthly;
        months += 1;
        var time = Date.parse(date + 'T00:00:00Z');
        if (firstTime === null) firstTime = time;
        cashflows.push({ time: time, amount: -monthly });
      }
    }
    var finalPrice = series[series.length - 1][1];
    var finalDate = series[series.length - 1][0];
    var value = units * finalPrice;
    cashflows.push({ time: Date.parse(finalDate + 'T00:00:00Z'), amount: value });
    return {
      months: months,
      invested: invested,
      units: units,
      value: value,
      multiple: invested > 0 ? value / invested : 0,
      rate: xirr(cashflows),
      from: series[startIndex][0],
      to: finalDate,
    };
  }

  function initSipCalculator() {
    var root = document.querySelector('[data-sip-calculator]');
    if (!root) return;
    var data = pageData();
    if (!data || !data.series) return;
    var series = data.series;

    var amountInput = root.querySelector('[data-sip-amount]');
    var rangeInput = root.querySelector('[data-sip-range]');
    var startInput = root.querySelector('[data-sip-start]');
    var output = root.querySelector('[data-sip-output]');
    var presets = Array.prototype.slice.call(root.querySelectorAll('[data-sip-preset]'));

    function compute() {
      var monthly = Math.max(0, Number(amountInput.value) || 0);
      var start = startInput.value;
      var result = simulate(series, monthly, start);
      if (!result) {
        output.innerHTML = '<p class="calculator-placeholder">Pick a start date inside the available range.</p>';
        return;
      }
      var gain = result.value - result.invested;
      var rateText = result.rate === null ? 'not computable' : pct(result.rate * 100, 1);
      output.innerHTML =
        '<p class="calc-headline">' + inrCompact(result.value) + '</p>' +
        '<p class="calc-sub">' + result.months + ' monthly purchases of ' + inr(monthly) + ' from ' +
        result.from + ' to ' + result.to + '.</p>' +
        line('Total invested', inr(result.invested)) +
        line('Value at the last close', inr(result.value)) +
        line('Profit or loss', inr(gain), gain >= 0 ? 'gain' : 'loss') +
        line('Multiple of money in', result.multiple.toFixed(2) + '×') +
        line('Annualised return (XIRR)', rateText) +
        '<p class="calc-sub calc-note">' +
        'Pre-tax figures on real prices, before brokerage, spread and the 1% TDS on sales. ' +
        'A withdrawal would trigger 30% tax on any gain above the cost of acquisition.</p>';
    }

    amountInput.addEventListener('input', function () {
      rangeInput.value = amountInput.value;
      compute();
    });
    rangeInput.addEventListener('input', function () {
      amountInput.value = rangeInput.value;
      compute();
    });
    startInput.addEventListener('change', compute);
    presets.forEach(function (button) {
      button.addEventListener('click', function () {
        startInput.value = button.getAttribute('data-sip-preset');
        presets.forEach(function (other) { other.classList.toggle('is-active', other === button); });
        compute();
      });
    });
    compute();
  }

  function init() {
    initLivePrice();
    initTipFilters();
    initTaxCalculator();
    initSipCalculator();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
