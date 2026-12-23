// Treble and Lucky 15 calculator: the sums (tested in tests/multiple-calculator.test.mjs) and the page behaviour.
// The form is written by tissue-hub.mjs with the day's picks already in it.

/** "11/4", "Evens" or a decimal such as "3.75" as decimal odds; null when it is not a price. */
export function decimalOdds(text) {
  const value = String(text ?? '').trim().toLowerCase();
  if (/^(evens?|evs)$/.test(value)) return 2;
  const fraction = value.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (fraction) return Number(fraction[2]) > 0 && Number(fraction[1]) > 0 ? 1 + fraction[1] / fraction[2] : null;
  return /^\d+(\.\d+)?$/.test(value) && Number(value) > 1 ? Number(value) : null;
}

/**
 * legs: [{ odds (decimal), result: 'won' | 'placed' | 'lost' | 'nr' }]. bet: 'treble' (one line) or
 * 'lucky-15' (every single, double, treble and the fourfold). A non-runner counts as odds of 1.
 */
export function settle(legs, { bet, stake, eachWay = false, placeTerms = 0.2 }) {
  const all = (1 << legs.length) - 1;
  const lines = bet === 'treble' ? [all] : Array.from({ length: all }, (_, i) => i + 1);
  const win = (leg) => (leg.result === 'won' ? leg.odds : leg.result === 'nr' ? 1 : 0);
  const place = (leg) => (leg.result === 'nr' ? 1 : leg.result === 'lost' ? 0 : 1 + (leg.odds - 1) * placeTerms);
  const pay = (line, part) => legs.reduce((total, leg, i) => (line & (1 << i) ? total * part(leg) : total), stake);
  const returns = lines.reduce((sum, line) => sum + pay(line, win) + (eachWay ? pay(line, place) : 0), 0);
  const staked = lines.length * stake * (eachWay ? 2 : 1);
  return { bets: lines.length * (eachWay ? 2 : 1), staked, returns, profit: returns - staked };
}

export function initMultipleCalculator(form) {
  const money = (n) => `${n < 0 ? '-' : ''}£${Math.abs(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const out = (name) => form.querySelector(`[data-out="${name}"]`);
  const update = () => {
    const legs = [...form.querySelectorAll('[data-leg]')].map((row) => {
      const input = row.querySelector('input');
      const odds = decimalOdds(input.value);
      input.setAttribute('aria-invalid', String(odds === null));
      return { odds, result: row.querySelector('select').value };
    });
    const stake = Number(form.elements.stake.value);
    const eachWay = form.elements.eachway.checked;
    form.elements.terms.disabled = !eachWay;
    const ok = stake > 0 && legs.every((leg) => leg.odds !== null);
    out('error').hidden = ok;
    const bet = ok ? settle(legs, { bet: form.dataset.betCalc, stake, eachWay, placeTerms: Number(form.elements.terms.value) }) : null;
    for (const name of ['staked', 'returns', 'profit']) out(name).textContent = bet ? money(bet[name]) : '-';
  };
  form.addEventListener('input', update);
  form.addEventListener('submit', (event) => event.preventDefault());
  update();
}
