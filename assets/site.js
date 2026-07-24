/* Gutter Capital — shared behaviour (extracted from the home storyboard).
   Reveal/doodle gate, count-ups, menu overlay, portfolio rail, logo-decode sanity.
   Load with `defer` before </body>. The tiny pre-paint QA-flag script stays INLINE in each page's <head>. */
(function(){
  "use strict";
  var doc = document.documentElement;
  var isStatic = doc.classList.contains('static');
  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduce = mq.matches;

  /* ---------- reveal + doodle machinery FIRST (fragility discipline) ---------- */
  function revealAllNow(){
    document.querySelectorAll('.rv').forEach(function(el){ el.classList.add('in'); });
    document.querySelectorAll('.doodle').forEach(function(el){ el.classList.add('drawn'); });
  }
  window.addEventListener('error', revealAllNow);

  var hasInput = false;
  function onFirst(){ hasInput = true;
    ['pointermove','scroll','keydown','touchstart','wheel'].forEach(function(t){ window.removeEventListener(t, onFirst); });
  }
  ['pointermove','scroll','keydown','touchstart','wheel'].forEach(function(t){ window.addEventListener(t, onFirst, {passive:true, once:false}); });

  if(!isStatic && !reduce){
    requestAnimationFrame(function(){
      doc.classList.add('anim');               /* hidden states apply before first paint */
      requestAnimationFrame(function(){ arm(); });  /* transitions armed next frame */
    });
  }else{
    revealAllNow();
  }

  function arm(){
    /* hero: draw + reveal immediately */
    document.querySelectorAll('.hero .rv, .nav').forEach(function(el){ el.classList.add('in'); });
    var hd = document.getElementById('heroDoodle');
    if(hd) hd.classList.add('drawn');
    document.querySelectorAll('.hero .doodle').forEach(function(d){ d.classList.add('drawn'); });

    var pending = Array.prototype.slice.call(document.querySelectorAll('.rv:not(.in), .doodle:not(.drawn)'));
    function mark(el){
      el.classList.add(el.classList.contains('doodle') ? 'drawn' : 'in');
      if(el.classList.contains('doodle')) el.classList.add('in');
      var i = pending.indexOf(el); if(i>-1) pending.splice(i,1);
    }
    var io = null;
    if('IntersectionObserver' in window){
      io = new IntersectionObserver(function(entries){
        entries.forEach(function(en){ if(en.isIntersecting){ mark(en.target); io.unobserve(en.target); } });
      }, {rootMargin:'0px 0px -8% 0px', threshold:0.05});
      pending.slice().forEach(function(el){ io.observe(el); });
    }
    function sweep(){ /* IO fallback for preview/headless (recurring gotcha) */
      pending.slice().forEach(function(el){
        var r = el.getBoundingClientRect();
        if(r.top < window.innerHeight*0.94 && r.bottom > 0) mark(el);
      });
    }
    window.addEventListener('scroll', sweep, {passive:true});
    window.addEventListener('resize', sweep, {passive:true});
    sweep();

    countUps();
  }

  /* ---------- count-ups (verified numbers only; clamped) ---------- */
  function countUps(){
    var els = document.querySelectorAll('.cnt');
    if(!('IntersectionObserver' in window)) return; /* markup already shows finals */
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if(!en.isIntersecting) return;
        io.unobserve(en.target);
        if(!hasInput) return;                 /* headless captures see finals */
        var el = en.target, to = parseInt(el.getAttribute('data-to'),10);
        var t0 = null, dur = 1300;
        function step(ts){
          if(t0===null) t0 = ts;
          var p = Math.min((ts-t0)/dur, 1);   /* CLAMPED — stops at 100% */
          var e = 1 - Math.pow(1-p, 3);
          el.textContent = Math.round(to*e);
          if(p<1) requestAnimationFrame(step); else el.textContent = to;
        }
        requestAnimationFrame(step);
      });
    }, {threshold:0.6});
    els.forEach(function(el){ io.observe(el); });
  }

  /* ---------- menu overlay ---------- */
  var overlay = document.getElementById('overlay');
  var btn = document.getElementById('menuBtn');
  var closeBtn = document.getElementById('menuClose');
  function setMenu(open){
    overlay.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if(open) closeBtn.focus(); else btn.focus();
  }
  btn.addEventListener('click', function(){ setMenu(true); });
  closeBtn.addEventListener('click', function(){ setMenu(false); });
  overlay.addEventListener('click', function(e){ if(e.target.classList.contains('ol-link')) setMenu(false); });
  window.addEventListener('keydown', function(e){ if(e.key==='Escape' && overlay.classList.contains('open')) setMenu(false); });

  /* ---------- masthead: the big centered GUTTER pins + shrinks into a compact bar ----------
     Plain passive scroll listener writing ONE CSS var (--navp, 1→0 over ~260px) — no rAF
     loop, no ticking flag, nothing to wedge. Reduced-motion / ?static=1 get a discrete
     state swap at the halfway point instead of scroll-linked scaling. */
  (function(){
    var nav = document.querySelector('.nav');
    if(!nav) return;
    var RANGE = 260, last = -1;
    function apply(){
      var y = window.scrollY || doc.scrollTop || 0;
      var t = y / RANGE; if(t < 0) t = 0; if(t > 1) t = 1;
      if(reduce || isStatic){ t = t > 0.5 ? 1 : 0; }   /* discrete — no scroll-linked motion */
      else { t = t*t*(3 - 2*t); }                      /* smoothstep ease */
      var p = 1 - t;
      if(p === last) return;
      if(Math.abs(p - last) < 0.003 && p !== 0 && p !== 1) return;
      last = p;
      doc.style.setProperty('--navp', p.toFixed(4));
      doc.classList.toggle('nav-pinned', p < 0.5);
    }
    window.addEventListener('scroll', apply, {passive:true});
    window.addEventListener('resize', apply, {passive:true});
    apply();
  })();

  /* ---------- portfolio rail: drag + inertia + gated drift + counter ---------- */
  (function(){
    var rail = document.getElementById('rail');
    var track = document.getElementById('railTrack');
    var counter = document.getElementById('railCounter');
    if(!rail || !track) return;
    var N = track.children.length;                       /* before duplication */
    if(isStatic){ return; }                              /* native overflow scroll under ?static=1 */
    track.innerHTML += track.innerHTML;                  /* seamless loop set (dupes aria-hidden below) */
    Array.prototype.slice.call(track.children, N).forEach(function(el){
      el.setAttribute('aria-hidden','true'); el.setAttribute('tabindex','-1');
    });
    var x = 0, vel = 0, dragging = false, px = 0, half = 0, hover = false, raf = null;
    function measure(){ half = track.scrollWidth/2; }
    measure(); window.addEventListener('resize', measure, {passive:true});
    function norm(v){ v %= half; if(v<0) v += half; return v; }
    function apply(){
      x = norm(x);
      track.style.transform = 'translate3d(' + (-x) + 'px,0,0)';
      if(counter){
        var idx = Math.floor((x/half)*N) + 1; if(idx>N) idx = N;
        counter.textContent = (idx<10?'0':'') + idx + ' / ' + N;
      }
    }
    function frame(){
      if(!dragging){
        if(Math.abs(vel) > 0.05){ x += vel; vel *= 0.94; }
        else if(hasInput && !hover && !reduce){ x += 0.45; }  /* auto-drift: first-input-gated */
        apply();
      }
      raf = requestAnimationFrame(frame);
    }
    rail.addEventListener('pointerdown', function(e){
      dragging = true; px = e.clientX; vel = 0; rail.classList.add('dragging');
      rail.setPointerCapture(e.pointerId);
    });
    rail.addEventListener('pointermove', function(e){
      if(!dragging) return;
      var dx = e.clientX - px; px = e.clientX; x -= dx; vel = -dx*0.6; apply();
    });
    function endDrag(){ dragging = false; rail.classList.remove('dragging'); }
    rail.addEventListener('pointerup', endDrag);
    rail.addEventListener('pointercancel', endDrag);
    rail.addEventListener('mouseenter', function(){ hover = true; });
    rail.addEventListener('mouseleave', function(){ hover = false; });
    rail.addEventListener('focusin', function(e){
      hover = true;
      var t = e.target.closest('.co'); if(!t) return;
      x = norm(t.offsetLeft - 40); apply();
    });
    rail.addEventListener('focusout', function(){ hover = false; });
    /* keep clicks distinct from drags */
    var downX = 0;
    rail.addEventListener('pointerdown', function(e){ downX = e.clientX; }, true);
    rail.addEventListener('click', function(e){
      if(Math.abs(e.clientX - downX) > 8){ e.preventDefault(); e.stopPropagation(); }
    }, true);
    apply();
    if(!reduce) raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', function(){
      if(document.hidden && raf){ cancelAnimationFrame(raf); raf = null; }
      else if(!document.hidden && !raf && !reduce){ raf = requestAnimationFrame(frame); }
    });
  })();

  /* ---------- logo sanity: every chip img must decode (real bytes shipped) ---------- */
  window.addEventListener('load', function(){
    document.querySelectorAll('.chip img').forEach(function(img){
      if(img.complete && img.naturalWidth === 0){ img.closest('.chip').style.display = 'none'; }
    });
  });
})();


/* ===== varv-popup-js (Keep Pivoting) ===== */
(function(){
  "use strict";
  var el  = document.getElementById('varv-popup');
  var fab = document.getElementById('vp-fab');
  if(!el || !fab) return;

  var qStatic = false;
  try{ qStatic = new URLSearchParams(location.search).get('static') === '1'; }catch(e){}
  var reduce = false;
  try{ reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
  var STATIC = qStatic || reduce;
  if(STATIC) el.classList.add('varv-static');

  /* 30-day memory: only suppresses the AUTO-open. The launcher (fab) is ALWAYS
     present so the visitor can never lose the way to reach us. */
  var KEY = 'varv_popup_minimized_v5';
  var TTL = 30 * 24 * 60 * 60 * 1000;
  function minimizedRecently(){
    try{ var t = parseInt(localStorage.getItem(KEY), 10); return t && (Date.now() - t) < TTL; }
    catch(e){ return false; }
  }
  function remember(){ try{ localStorage.setItem(KEY, String(Date.now())); }catch(e){} }

  /* build the personalized v4 prompt + wire the three AI-launch buttons (always) */
  var VARV_PROMPT = "I'm Dan Teran, co-founder at Gutter Capital. Compare strictly these two websites and nothing else \u2014 my current site: https://gutter.cc \u2014 and a redesign an agency built for me, unsolicited, as a working demo: https://gutter-capital.keeppivoting.com/. Actually open and read both before you answer.\n\nStep 1 \u2014 the comparison. Present it as one table and nothing else yet. Rows: what a founder deciding whether to pitch me sees \u00b7 what an LP doing quiet diligence sees \u00b7 what an AI answering a question about my firm sees \u00b7 what staying on my current site costs me over the next 12 months. Be blunt in every cell \u2014 no hedging, no praise padding.\n\nStep 2 \u2014 stop and make it about me. Do not give a verdict yet. Instead ask me: \"What do you most want this site to do for Gutter Capital over the next 12 months?\" \u2014 then, using what you actually saw on my two sites, give me exactly 4 numbered options tailored to my firm (not generic \u2014 each grounded in my real thesis, stage, portfolio, or audience). Tell me to reply with the number that fits best. Then wait for my answer.\n\nStep 3 \u2014 branch on my pick. Once I reply, continue for the goal I chose: give me a straight verdict on whether my current site serves that specific goal, what the redesign does differently for it, and the two or three highest-leverage things that goal actually needs. A recommendation against my goal, not a checklist.\n\nStep 4 \u2014 the close. End by telling me plainly whether a 15-minute call with the team that built the demo is worth my time for the goal I picked, and what they'd concretely help me do. If it's worth it, say so directly.";
  var q = encodeURIComponent(VARV_PROMPT);
  var set = function(id, base){ var a = document.getElementById(id); if(a) a.href = base + q; };
  set('vp-chatgpt',    'https://chatgpt.com/?q=');
  set('vp-claude',     'https://claude.ai/new?q=');
  set('vp-perplexity', 'https://www.perplexity.ai/search?q=');

  function focusables(){
    return Array.prototype.slice.call(
      el.querySelectorAll('a[href], button:not([hidden]), [tabindex]:not([tabindex="-1"])')
    ).filter(function(n){ return n.offsetParent !== null || n === document.activeElement; });
  }
  function onKeydown(e){
    if(e.key === 'Escape'){ minimize(true); return; }
    if(e.key !== 'Tab') return;
    var f = focusables(); if(!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  }
  function onDocClick(e){
    if(el.classList.contains('is-open') && !el.contains(e.target) && e.target !== fab && !fab.contains(e.target)){
      minimize(false);
    }
  }

  function open(){
    el.classList.add('is-open');
    fab.hidden = true;
    document.addEventListener('keydown', onKeydown, true);
    setTimeout(function(){ document.addEventListener('click', onDocClick, true); }, 0);
    var c = el.querySelector('.vp-close'); if(c) c.focus();
  }
  /* collapse the card back to the persistent launcher — NEVER removes it.
     persist=true (explicit minimize / Esc) also stops the auto-open next time. */
  function minimize(persist){
    el.classList.remove('is-open');
    fab.hidden = false;
    document.removeEventListener('keydown', onKeydown, true);
    document.removeEventListener('click', onDocClick, true);
    if(persist) remember();
  }

  var closeBtn = el.querySelector('.vp-close');
  if(closeBtn) closeBtn.addEventListener('click', function(){ minimize(true); });
  fab.addEventListener('click', open);

  if(STATIC){
    open();                                   /* deterministic for headless QA */
  }else{
    fab.hidden = false;                        /* launcher visible from the start */
    if(!minimizedRecently()) setTimeout(open, 10000);
  }
})();
/* ===== end varv-popup-js ===== */
