// The stand-out daily email sign-up box on the busiest racing tip pages.
// Posts to the same AWeber list and web form as components/launch/NewsletterSignup.astro; `source`
// is stored as AWeber ad tracking, so each page can be compared. Returned as HTML because the box
// goes inside the WordPress body. Styles: ".signup-box" in styles/launch.css.
// The consent tick is required by law, as on OddsTips: the form won't submit without it. It has no
// name, so nothing AWeber doesn't expect is sent; a "box-" source means the reader ticked it.

// before: what the box sits in front of, so it follows today's tips. Each page lists its usual
// spot and a later one to fall back on if that wording changes; the first match wins.
export const signupBoxPages = {
  '/templegates-tips.html': { source: 'box-templegate', title: 'Get tomorrow’s racing tips by email', before: /<p[^>]*>(?:\s|<[^>]+>)*TODAY.{1,8}S TIPS FROM EVERYTIP|<h2 class="hub-day"/i },
  '/itv-racing-tips.html': { source: 'box-itv', title: 'Never miss a big race tip', before: /<p[^>]*>(?:\s|<[^>]+>)*Find more tips for each|<h2[^>]*>(?:\s|<[^>]+>)*Meet the Stars/i },
  '/nap-of-the-day.html': { source: 'box-nap', title: 'Get tomorrow’s best racing tips by email', before: /<p[^>]*>(?:\s|<[^>]+>)*Here are our top|<section class="home-ladder/i },
  '/lucky-15-tips.html': { source: 'box-lucky15', title: 'Get tomorrow’s racing tips by email', before: /<section class="racecourse-history"/ },
};

const thanks = 'https://www.everytip.co.uk/free-betting-tips?subscribed=1';

export function signupBoxHtml({ source, title }) {
  const id = `signup-${source}`;
  return `<section class="signup-box" aria-labelledby="${id}-title">
<div class="signup-box-copy"><p class="signup-box-kicker">Free daily email</p><h2 id="${id}-title">${title}</h2><p>The day’s free tips from the top tipsters, in your inbox each morning.</p></div>
<form action="https://www.aweber.com/scripts/addlead.pl" method="post" data-signup-box="${source}">
<input type="hidden" name="listname" value="evertipsweep01"><input type="hidden" name="meta_web_form_id" value="995508900"><input type="hidden" name="meta_adtracking" value="${source}"><input type="hidden" name="meta_message" value="1"><input type="hidden" name="meta_required" value="email"><input type="hidden" name="redirect" value="${thanks}"><input type="hidden" name="meta_redirect_onlist" value="${thanks}">
<label class="signup-box-label" for="${id}">Your email address</label>
<div class="signup-box-row"><input id="${id}" type="email" name="email" required autocomplete="email" inputmode="email" placeholder="you@example.com"><button type="submit">Send me free tips</button></div>
<label class="signup-box-consent"><input type="checkbox" required><span>Email me free tips and bookmaker offers from EveryTip. <a href="/privacy-policy">See privacy policy.</a></span></label>
<p class="signup-box-note">18+ only. Unsubscribe any time.</p>
</form></section>`;
}

// Adds the box after today's tips, or at the end of the page if the usual place is missing.
export function withSignupBox(uri, body) {
  const page = signupBoxPages[uri];
  if (!page || !body) return body;
  const at = body.search(page.before);
  const end = at < 0 ? body.length : at;
  return `${body.slice(0, end)}${signupBoxHtml(page)}${body.slice(end)}`;
}
