/* Reading statistics for the brochure pages (Umami Cloud, no cookies, no local storage).
   Active only when the page was opened with a recipient code (?r=...) from an e-mail and the
   site has an Umami website id. The code is a random string; who it belongs to is known only
   in the sender's Excel file. Every event is sent as a page view of a "path", so the Excel macro can read
   it back from the Umami page statistics:
     /x/<code>/<brochure>/open/<pages>     page opened (one per visit)
     /x/<code>/<brochure>/p/<n>            page n was on screen for at least 2 seconds
     /x/<code>/<brochure>/t/<seconds>      active reading time reached 10, 30, 60, 120, 300, 600 s
     /x/<code>/<brochure>/dl               "Download PDF" clicked
     /x/<code>/<brochure>/contact          "Contact us" clicked
     /x/<code>/<brochure>/site             a link to lykomitros-steel.gr clicked
     /x/<code>/<brochure>/more/<other>     another brochure opened from this page
     /x/<code>/<brochure>/dev/<m|d>        mobile or desktop
*/
(function () {
  var W = window.LYK_UMAMI || '';
  var HOST = window.LYK_UMAMI_HOST || 'https://cloud.umami.is';
  var m = /[?&]r=([A-Za-z0-9]{6,20})(?:&|$)/.exec(location.search);
  var code = m ? m[1] : '';
  var slug = (location.pathname.replace(/\/+$/, '').split('/').pop() || '').toLowerCase();
  var noTrack = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';

  // keep the code on links to the other brochures, remove it from the address bar
  if (code) {
    var links = document.querySelectorAll('section.more a[href^="../"]');
    for (var i = 0; i < links.length; i++) links[i].href = links[i].getAttribute('href') + '?r=' + code;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  }
  if (!W || !code || !slug || noTrack || !window.fetch) { window.LykTrack = { page: function () {} }; return; }

  var base = '/x/' + code + '/' + slug + '/';
  var sent = {};
  function send(path, name) {
    if (sent[path]) return;
    sent[path] = 1;
    var body = JSON.stringify({ type: 'event', payload: {
      website: W, hostname: location.hostname, url: base + path,
      language: navigator.language || '', screen: screen.width + 'x' + screen.height, referrer: '', title: slug
    } });
    try { fetch(HOST + '/api/send', { method: 'POST', body: body, keepalive: true, credentials: 'omit',
                                       headers: { 'Content-Type': 'application/json' } }); } catch (e) {}
  }

  // active time: tab in front and some movement in the last 60 seconds
  var active = 0, last = Date.now(), marks = [10, 30, 60, 120, 300, 600];
  ['scroll', 'mousemove', 'touchstart', 'keydown', 'wheel', 'click'].forEach(function (ev) {
    window.addEventListener(ev, function () { last = Date.now(); }, { passive: true });
  });
  function tick() {
    if (document.visibilityState === 'visible' && Date.now() - last < 60000) {
      active++;
      if (marks.indexOf(active) >= 0) send('t/' + active, 'time');
      pageTick();
    }
  }

  // pages on screen: a page counts once it has been mostly visible for 2 active seconds
  var vis = {}, dwell = {};
  function pageTick() {
    for (var k in vis) if (vis[k]) {
      dwell[k] = (dwell[k] || 0) + 1;
      if (dwell[k] === 2) send('p/' + k, 'page');
    }
  }
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var n = e.target.dataset.page;
      vis[n] = e.isIntersecting && (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= 0.5 * window.innerHeight);
    });
  }, { threshold: [0, 0.25, 0.5, 0.75] }) : null;

  window.LykTrack = {
    page: function (canvas) { if (io) io.observe(canvas); },
    opened: function (pages) {
      send('open/' + pages, 'open');
      send('dev/' + (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'm' : 'd'), 'device');
      setInterval(tick, 1000);
    }
  };

  document.addEventListener('click', function (ev) {
    var a = ev.target.closest ? ev.target.closest('a') : null;
    if (!a) return;
    var h = a.getAttribute('href') || '';
    if (a.hasAttribute('download') || /\.pdf$/i.test(h)) send('dl', 'download');
    else if (/contact/i.test(h)) send('contact', 'contact');
    else if (/^\.\.\/[a-z0-9-]+\//.test(h)) send('more/' + h.split('/')[1], 'more');
    else if (/lykomitros-steel\.gr/i.test(h)) send('site', 'site');
  }, true);
})();
