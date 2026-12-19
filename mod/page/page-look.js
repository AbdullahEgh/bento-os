/* Bento OS 1.0.425 - A CLICK IN A PAGE IS TOLD TO BENTO, so a window behind another comes to the front from a click
   anywhere in it, at once (a page's clicks never reach Bento by themselves). This same file also runs in the extension's
   own side of each page (its isolated world - nothing the site can see or change): there it does only this - each real
   click (one per 250 ms at most) is a message to Bento, which knows the tab it came from. */
(function () {
  if (!(typeof chrome === "object" && chrome && chrome.runtime && chrome.runtime.id)) return;   // (the page's own world: the rest of this file)
  window.__vosIso = 1;
  if (window.__vosClickIso) return; window.__vosClickIso = 1;
  var last = 0;
  addEventListener("pointerdown", function (e) {
    if (!e.isTrusted) return;
    var n = Date.now(); if (n - last < 250) return; last = n;
    try { chrome.runtime.sendMessage({ vosClick: 1 }, function () { void chrome.runtime.lastError; }); } catch (x) {}
  }, true);
})();

/* Bento OS - one tab's own look (light / dark), page side. Runs at the start of every page, in the page's own world.
   Without this tab's flag it does nothing but hand back the browser's own answers. With it, the page's "which look do
   you prefer?" question (matchMedia prefers-color-scheme) answers this tab's look, and when the look changes the page
   is told at once - the same signal a site gets when the Mac itself turns light or dark - so it redraws without a reload. */
(function () {
  if (window.__vosIso || window.__vosLookSet) return;   // (1.0.425: the extension's side of the page: only the click above)
  var KEY = "__vosLook", real = window.matchMedia, W = window, late = document.readyState !== "loading";   // (1.0.303: late - loaded into a page already running)
  var look = null; try { look = sessionStorage.getItem(KEY); } catch (e) {}
  if (look !== "light" && look !== "dark") look = null;
  var RE = /\(\s*prefers-color-scheme\s*:\s*(light|dark)\s*\)/gi, lists = [];
  var answer = function (q) {
    if (!look) return real.call(W, q).matches;
    return real.call(W, q.replace(RE, function (m, s) { return s.toLowerCase() === look ? "(min-width: 0px)" : "(max-width: 0px)"; })).matches;
  };
  function wrap(q) {
    var base = real.call(W, q), fns = [], on = null, was = answer(q);
    var mq = Object.create(MediaQueryList.prototype);
    var fire = function () {
      var now = answer(q); if (now === was) return; was = now;
      var ev; try { ev = new MediaQueryListEvent("change", { matches: now, media: q }); } catch (e) { ev = { type: "change", matches: now, media: q }; }
      fns.slice().forEach(function (f) { try { typeof f === "function" ? f.call(mq, ev) : f.handleEvent(ev); } catch (e) { setTimeout(function () { throw e; }); } });
      if (typeof on === "function") try { on.call(mq, ev); } catch (e) { setTimeout(function () { throw e; }); }
    };
    base.addEventListener("change", function () { if (!look) fire(); else was = answer(q); });
    Object.defineProperties(mq, {
      matches: { get: function () { return answer(q); } },
      media: { get: function () { return base.media; } },
      onchange: { get: function () { return on; }, set: function (f) { on = f; } },
      addEventListener: { value: function (t, f) { if (t === "change" && f && fns.indexOf(f) < 0) fns.push(f); } },
      removeEventListener: { value: function (t, f) { var i = fns.indexOf(f); if (t === "change" && i >= 0) fns.splice(i, 1); } },
      addListener: { value: function (f) { if (f && fns.indexOf(f) < 0) fns.push(f); } },
      removeListener: { value: function (f) { var i = fns.indexOf(f); if (i >= 0) fns.splice(i, 1); } },
      dispatchEvent: { value: function () { return true; } }
    });
    lists.push(fire);
    return mq;
  }
  var mqs = {};                                               // 1.0.340: one per query - asked again (a site's every render, a scroll): the same one
  window.matchMedia = function matchMedia(q) { q = String(q); return /prefers-color-scheme/i.test(q) ? (mqs[q] || (mqs[q] = wrap(q))) : real.call(W, q); };
  var paint = function () {                                     // (how the page is drawn now: its colours and theme marks)
    try { var D = document, h = D.documentElement, bd = D.body, c = getComputedStyle(h), cb = bd ? getComputedStyle(bd) : c;
      return c.backgroundColor + c.color + cb.backgroundColor + cb.color + h.className + (bd ? bd.className : "") + (h.getAttribute("data-theme") || "") + D.adoptedStyleSheets.length; } catch (e) { return ""; }
  };
  /* 1.0.415: THE FRAMES IN A PAGE (iCloud's home puts its apps in frames, added after the page has loaded): each one
     switches its own style rules to the tab's look as it starts - before, only the top page did, so the apps in it kept
     their dark design in a light window. A frame of another site (its own storage, never told by the tab) asks the page
     around it, and a page passes each change of look on to its frames. (The same code as floating-tile.js's vosLookPage.) */
  function vosLookPage(target, on, live) {
    var W = window, D = document, st = W.__vosLook || (W.__vosLook = { saved: [], added: [], disabled: [], attrs: [], done: new WeakSet(), obs: null, t: 0, target: null });
    function undo() {
      st.saved.forEach(function (x) { try { x[0].mediaText = x[1]; } catch (e) {} }); st.saved = [];
      st.added.forEach(function (n) { n.remove(); }); st.added = [];
      st.disabled.forEach(function (sh) { try { sh.disabled = false; } catch (e) {} }); st.disabled = [];
      st.attrs.forEach(function (x) { x[0].setAttribute(x[1], x[2]); }); st.attrs = [];
      st.done = new WeakSet(); if (st.obs) { st.obs.disconnect(); st.obs = null; }
      var s0 = D.getElementById("vos-look"); if (s0) s0.remove();
      var f0 = D.getElementById("vos-look-flip"); if (f0) f0.remove();
      if (st.imgObs) { st.imgObs.disconnect(); st.imgObs = null; } st.flip = false;
      st.target = null;
    }
    if (!on) { undo(); return "off"; }
    if (st.target && st.target !== target) undo();
    st.target = target;
    var other = target === "light" ? "dark" : "light";
    var reO = new RegExp("\\(\\s*prefers-color-scheme\\s*:\\s*" + other + "\\s*\\)", "gi"), reT = new RegExp("\\(\\s*prefers-color-scheme\\s*:\\s*" + target + "\\s*\\)", "gi");
    var fix = function (t) { return t.replace(reO, "(max-width: 0px)").replace(reT, "(min-width: 0px)"); };   // never / always
    var has = function (t) { return /prefers-color-scheme/i.test(t || ""); };
    if (!D.getElementById("vos-look")) { var cs = D.createElement("style"); cs.id = "vos-look"; cs.textContent = ":root{color-scheme:" + target + " !important}"; (D.head || D.documentElement).appendChild(cs); }
    if (!live && !W.__vosMM) {                                        // the page's own scripts ask too (their answer: this look; 1.0.276: only without the page-start file)
      W.__vosMM = 1;
      var sc = D.createElement("script");
      sc.textContent = "(function(){if(window.__vosMMp)return;window.__vosMMp=1;var o=window.matchMedia;window.matchMedia=function(q){q=String(q).replace(/\\(\\s*prefers-color-scheme\\s*:\\s*" + other + "\\s*\\)/gi,'(max-width: 0px)').replace(/\\(\\s*prefers-color-scheme\\s*:\\s*" + target + "\\s*\\)/gi,'(min-width: 0px)');return o.call(window,q);};})();";
      (D.head || D.documentElement).appendChild(sc); sc.remove();
    }
    function fixMedia(ml) { try { var t = ml.mediaText; if (has(t)) { st.saved.push([ml, t]); ml.mediaText = fix(t); } } catch (e) {} }
    function walk(rules) { for (var i = 0; i < rules.length; i++) { var r = rules[i]; if (r.media) fixMedia(r.media); if (r.styleSheet) sheet(r.styleSheet); if (r.cssRules) walk(r.cssRules); } }
    function far(sh) {                                                // another site's style sheet: read again, the same changes, in its place
      if (!sh.href || sh.disabled) return;
      fetch(sh.href, { credentials: "omit" }).then(function (r) { return r.ok ? r.text() : null; }).then(function (txt) {
        if (!txt || !has(txt) || st.target !== target) return;
        txt = txt.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, function (m, q, u) { if (/^(data:|https?:|\/\/|#|blob:)/i.test(u)) return m; try { return 'url("' + new URL(u, sh.href).href + '")'; } catch (e) { return m; } });
        var s = D.createElement("style"); s.textContent = fix(txt); var own = sh.ownerNode;
        if (own && own.parentNode) own.parentNode.insertBefore(s, own.nextSibling); else (D.head || D.documentElement).appendChild(s);
        st.added.push(s); if (s.sheet) st.done.add(s.sheet); sh.disabled = true; st.disabled.push(sh);
      }).catch(function () {});
    }
    function sheet(sh) { if (!sh || st.done.has(sh)) return; st.done.add(sh); try { if (sh.media) fixMedia(sh.media); walk(sh.cssRules); } catch (e) { far(sh); } }
    function pass() {
      for (var i = 0; i < D.styleSheets.length; i++) sheet(D.styleSheets[i]);
      var els = D.querySelectorAll("link[media],style[media],source[media],meta[name='color-scheme']");
      for (var j = 0; j < els.length; j++) {
        var e = els[j], at = e.tagName === "META" ? "content" : "media", v = e.getAttribute(at) || "";
        if (e.__vosLook) continue;
        if (at === "content") { e.__vosLook = 1; st.attrs.push([e, at, v]); e.setAttribute(at, target); }
        else if (has(v)) { e.__vosLook = 1; st.attrs.push([e, at, v]); e.setAttribute(at, fix(v)); }
      }
    }
    pass();
    // 1.0.274: a site that does not change with it (its look picked by its own script): its colours turned over instead,
    // every picture (and a site's background picture) turned back once - never twice
    function lum() {
      var e = D.elementFromPoint(Math.round(innerWidth / 2), Math.round(innerHeight / 2));
      for (; e; e = e.parentElement) { var c = (getComputedStyle(e).backgroundColor.match(/[\d.]+/g) || []).map(Number);
        if (c.length >= 3 && (c.length < 4 || c[3] > 0.5)) return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
      var b = D.body && (getComputedStyle(D.body).backgroundColor.match(/[\d.]+/g) || []).map(Number);
      return b && b.length >= 3 && (b.length < 4 || b[3] > 0.5) ? 0.2126 * b[0] + 0.7152 * b[1] + 0.0722 * b[2] : 255;
    }
    function flipOn() {
      if (st.flip || st.target !== target) return; st.flip = true;
      var M = "img,video,canvas,iframe,embed,object,svg image,[data-vos-img]";
      var f = D.createElement("style"); f.id = "vos-look-flip";
      f.textContent = "html{filter:invert(1) hue-rotate(180deg) !important} :is(" + M + "):not(:is(" + M + ") *){filter:invert(1) hue-rotate(180deg) !important} :is(" + M + ") :is(" + M + "){filter:none !important}";
      (D.head || D.documentElement).appendChild(f);
      var tint = function (v) { return v && v !== "none" && v.indexOf("url(") < 0 && !/rgba?\([^)]*,\s*0\)$/.test(v) ? v : null; };
      var coloured = function (svg) {                               // 1.0.275: an icon with colours of its own (a logo): 2+ colours, not just the text's
        var cols = {}, n = 0, txt = getComputedStyle(svg).color, parts = svg.querySelectorAll("path,circle,rect,polygon,ellipse,g,use,line,polyline");
        for (var k = 0; k < parts.length && k < 60; k++) { var cs = getComputedStyle(parts[k]); [tint(cs.fill), tint(cs.stroke)].forEach(function (c) { if (c && c !== txt && c !== "rgb(0, 0, 0)" && c !== "rgb(255, 255, 255)" && !cols[c]) { cols[c] = 1; n++; } }); }
        return n >= 2;
      };
      var mark = function () { var all = D.querySelectorAll("*"); for (var i = 0; i < all.length && i < 6000; i++) { var el = all[i]; if (el.hasAttribute("data-vos-img") || el.__vosSeen) continue;
        if (el.tagName === "svg" || el.tagName === "SVG") { el.__vosSeen = 1; if (coloured(el)) el.setAttribute("data-vos-img", ""); continue; }
        var bg = getComputedStyle(el).backgroundImage; if (bg && bg.indexOf("url(") >= 0) el.setAttribute("data-vos-img", ""); } };
      mark();
      var tt = 0; st.imgObs = new MutationObserver(function () { if (tt) return; tt = setTimeout(function () { tt = 0; if (st.flip) mark(); }, 400); });
      st.imgObs.observe(D.documentElement, { childList: true, subtree: true });
    }
    function check() { if (!st.target || st.flip || !D.body) return; var L = lum(); if (target === "light" ? L < 110 : L > 150) flipOn(); }
    // 1.0.276: no colour flip any more - only the site's own design for that look (check() kept unused)
    if (!st.obs) {                                                   // what the page adds later (and the sheets still loading)
      st.obs = new MutationObserver(function () { if (st.t) return; st.t = setTimeout(function () { st.t = 0; if (st.target) pass(); }, 250); });
      st.obs.observe(D.documentElement, { childList: true, subtree: true });
      D.addEventListener("DOMContentLoaded", pass); W.addEventListener("load", pass);
    }
    return "on " + target;
  }
  function styleLook() { try { vosLookPage(look || "light", !!look, true); } catch (e) {} }
  function kids() { try { for (var i = 0; i < W.frames.length; i++) W.frames[i].postMessage({ __vosLookIs: look || "" }, "*"); } catch (e) {} }
  addEventListener("message", function (e) {
    var d = e.data; if (!d || typeof d !== "object") return;
    if (d.__vosLookAsk === 1) {                                   // (a frame of ours asks: told, when this page has a look)
      if (!look || !e.source) return;
      for (var i = 0; i < W.frames.length; i++) if (W.frames[i] === e.source) { try { e.source.postMessage({ __vosLookIs: look }, "*"); } catch (x) {} return; }
      return;
    }
    if (typeof d.__vosLookIs === "string" && W !== W.top && e.source === W.parent) {   // (only from the page around this frame)
      var t = d.__vosLookIs === "light" || d.__vosLookIs === "dark" ? d.__vosLookIs : null;
      if (t !== look) window.__vosLookSet(t, true);
    }
  });
  if (look) styleLook();
  else if (W !== W.top) try { W.parent.postMessage({ __vosLookAsk: 1 }, "*"); } catch (e) {}
  window.__vosLookSet = function (t, quiet) {                 // (called by Bento OS for this tab only)
    look = t === "light" || t === "dark" ? t : null;
    try { look ? sessionStorage.setItem(KEY, look) : sessionStorage.removeItem(KEY); } catch (e) {}
    var go = function () { styleLook(); lists.forEach(function (f) { f(); }); kids(); };
    var D = document;                                         // the old look dissolves into the new one (the browser's own cross-fade)
    if (!quiet && D.startViewTransition && D.visibilityState === "visible" && D.body && !D.fullscreenElement) {   // (1.0.405: never over a full-screen video - its picture froze for the fade)
      try {
        var css = new CSSStyleSheet();
        css.replaceSync("::view-transition-old(root),::view-transition-new(root){animation-duration:.33s !important;animation-timing-function:ease !important}");   // 1.0.401: .45s -> .33s
        D.adoptedStyleSheets = D.adoptedStyleSheets.concat([css]);
        var vt = D.startViewTransition(function () {                 // 1.0.345: no frames run inside a view transition's update (rAF waited for ever,
          var look0 = paint(); go();                                  // the fade was dropped): plain timers - on as soon as the page has redrawn, at most 260ms
          return new Promise(function (r) { var t0 = Date.now(), tick = function () {
            if (paint() !== look0 || Date.now() - t0 >= 260) { judge(); setTimeout(r, 20); } else setTimeout(tick, 25); }; setTimeout(tick, 25); }); });   // (the site redraws, its rules switch; a made-up dark on or off with it)
        var done = function () { D.adoptedStyleSheets = D.adoptedStyleSheets.filter(function (x) { return x !== css; }); };
        vt.finished.then(done, done);
        return (look || "off") + (late ? "|late" : "");
      } catch (e) {}
    }
    go(); soon(400);
    return (look || "off") + (late ? "|late" : "");
  };

  /* 1.0.289: A SITE WITH NO DARK DESIGN OF ITS OWN gets one written for it - from its own style rules, not by turning its
     colours over. When this page should be dark (Vivaldi dark, or this window switched to dark) and is still drawn light
     once loaded: each of its rules is read and a dark twin written after it - light surfaces become deep ones (their hue
     kept), dark text becomes light, borders soften, links and brand colours keep their colour (lighter where they were
     dark). Pictures, videos and icons are never touched. Its own colour variables are re-written the same way, and colours
     written on the elements themselves too. A site with a dark design of its own is never touched; one that turns dark by
     itself later loses the written one again. Light is never written. */
  var nfetch = W.fetch && W.fetch.bind(W);                       // 1.0.340: the browser's own fetch (taken before the site's scripts can wrap it)
  var gen = null, genT = 0, genObs = null, genWatch = null, inl = [], swept = [], far = {}, probe = null, pc = {};
  var want = function () { return answer("(prefers-color-scheme: dark)"); };
  /* 1.0.518: APPS WITH A LOOK OF THEIR OWN KEEP IT - design apps (Figma, Framer, Canva...: written dark recoloured the work
     itself) and apps with their own dark mode (ChatGPT, Claude, GitHub...: written dark over theirs left light patches -
     ChatGPT's top fade). They follow the browser's light / dark (their "system" setting) or their own choice; never written */
  var APPS = /(^|[.\/\s])(figma\.com|framer\.com|framer\.website|framercanvas\.com|framerusercontent\.com|canva\.com|miro\.com|excalidraw\.com|photopea\.com|tldraw\.com|whimsical\.com|penpot\.app|diagrams\.net|draw\.io|spline\.design|rive\.app|lucid\.app|kittl\.com|pixlr\.com|webflow\.com|adobe\.com|express\.adobe\.com|sketch\.com|zeplin\.io|uizard\.io|lovable\.dev|v0\.dev|chatgpt\.com|chat\.openai\.com|openai\.com|claude\.ai|gemini\.google\.com|aistudio\.google\.com|perplexity\.ai|grok\.com|copilot\.microsoft\.com|github\.com|notion\.so|linear\.app|slack\.com|discord\.com|youtube\.com|x\.com|reddit\.com|vercel\.com)(?=$|[:\/\s])/i;
  var designApp = function () { var h = location.hostname; try { var ao = location.ancestorOrigins; if (ao) h += " " + [].join.call(ao, " "); } catch (e) {} return APPS.test(h); };
  function rgbOf(c) {                                            // any CSS colour -> [r, g, b, a] (null: not a plain colour)
    if (!c || /var\(|currentcolor|inherit|initial|unset|transparent|none/i.test(c)) return null;
    if (c in pc) return pc[c];
    if (!probe) { probe = document.createElement("vos-cprobe"); probe.style.cssText = "display:none !important"; }
    if (!probe.isConnected) (document.documentElement || document).appendChild(probe);
    probe.style.color = ""; probe.style.color = c;
    var out = null;
    if (probe.style.color) {
      var v = getComputedStyle(probe).color, m = v.match(/^rgba?\(([^)]+)\)/), k;
      if (m) { k = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); out = [k[0], k[1], k[2], k.length > 3 ? k[3] : 1]; }
      else if ((m = v.match(/^color\(srgb ([^)]+)\)/))) { k = m[1].split(/[\s\/]+/).filter(Boolean).map(Number); out = [k[0] * 255, k[1] * 255, k[2] * 255, k.length > 3 ? k[3] : 1]; }
      else out = pixel(v);                                     // 1.0.424: oklch(), lab(), color-mix()... (Tailwind 4, today's shadcn): read as the screen shows it
    }
    return (pc[c] = out);
  }
  var cvx = null;
  function pixel(v) {                                            // any colour the browser knows -> [r, g, b, a], through one canvas pixel
    try {
      if (!cvx) { var cv = document.createElement("canvas"); cv.width = cv.height = 1; cvx = cv.getContext("2d", { willReadFrequently: true }); }
      cvx.clearRect(0, 0, 1, 1); cvx.fillStyle = "#000"; cvx.fillStyle = v; cvx.fillRect(0, 0, 1, 1);
      var d = cvx.getImageData(0, 0, 1, 1).data; return d[3] ? [d[0], d[1], d[2], +(d[3] / 255).toFixed(3)] : null;
    } catch (e) { return null; }
  }
  function hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, s, l];
  }
  var css = function (h, s, l, a) { return "hsla(" + h.toFixed(1) + "," + (s * 100).toFixed(1) + "%," + (l * 100).toFixed(1) + "%," + (+a).toFixed(3) + ")"; };
  function mapX(v, kind) {                                       // [r, g, b, a] -> its dark version [h, s, l, a] (null: kept as it is)
    if (!v || v[3] === 0) return null;
    var x = hsl(v[0], v[1], v[2]), h = x[0], s = x[1], l = x[2];
    if (kind === "bg") { if (l > 0.75 || (l > 0.35 && s < 0.22)) return [h, s * 0.65, 0.075 + (1 - l) * 0.3, v[3]]; return null; }
    if (kind === "fg") { if (l < 0.55) return [h, s, 0.92 - l * 0.45, v[3]]; return null; }
    if (l > 0.6) return [h, s * 0.6, 0.2 + (1 - l) * 0.3, v[3]];
    if (l < 0.3) return [h, s, 0.42, v[3]];
    return null;
  }
  function mapC(c, kind) {                                       // kind: bg (a surface) / fg (text, icons drawn in a colour) / bd (a line)
    var x = mapX(rgbOf(c), kind); return x ? css(x[0], x[1], x[2], x[3]) : null;
  }
  var TOK = /#[0-9a-f]{3,8}\b|(?:rgba?|hsla?)\([^)]*\)|\b(?:white|black|whitesmoke|gainsboro|lightgr[ae]y|silver|gr[ae]y)\b/gi;
  var mapG = function (v) { return /gradient\(/i.test(v) ? v.replace(TOK, function (t) { return mapC(t, "bg") || t; }) : null; };
  var KIND = function (p) {
    if (p === "background-color") return "bg";
    if (p === "color" || p === "fill" || p === "stroke" || p === "caret-color" || p === "text-decoration-color" || p === "-webkit-text-fill-color") return "fg";
    if (/^(border-(top|right|bottom|left|block|inline)(-start|-end)?-color|outline-color|column-rule-color)$/.test(p)) return "bd";
    if (p === "background-image") return "img";
    return null;
  };
  var vuse = {}, vuseBg = {}, vwrap = {}, scan = false;             // the site's own colour variables: where each is used (vwrap: hsl / rgb around it)
  /* 1.0.424: TODAY'S SITES WRITE THEIR COLOURS IN PIECES, and none of these were turned dark before (the page kept dark
     text on the dark page, white bars and buttons):
     - shadcn / Radix / many themes: a variable holds bare numbers, "222 84% 5%" or "0, 0, 0", used as hsl(var(--x)) or
       rgb(var(--x)) - the variable is read with what is around it where it is used, and written dark in the same numbers
     - Tailwind 3: rgb(255 255 255 / var(--tw-bg-opacity)) - the colour is turned dark, its see-through part kept as it is
     - Tailwind 4 / new shadcn: oklch() colours - read as the screen shows them (one canvas pixel) */
  function alphaVar(v) {                                         // "rgb(r g b / var(--a))" -> { solid: "rgb(r g b)", alpha: "var(--a)" }
    var m = v.match(/^(rgba?|hsla?)\((.*)\)$/i); if (!m) return null;
    var inner = m[2], chan, alpha, i = inner.lastIndexOf("/");
    if (i >= 0) { chan = inner.slice(0, i); alpha = inner.slice(i + 1); }
    else { var parts = inner.split(","); if (parts.length !== 4) return null; alpha = parts.pop(); chan = parts.join(","); }
    if (/var\(/.test(chan) || !/var\(/.test(alpha)) return null;
    return { solid: m[1].replace(/a$/i, "") + "(" + chan + ")", alpha: alpha.trim() };
  }
  var rgbA = function (x, alpha) { var c = rgbHsl(x[0], x[1], x[2]); return "rgb(" + Math.round(c[0]) + " " + Math.round(c[1]) + " " + Math.round(c[2]) + " / " + alpha + ")"; };
  function chanOut(w, x, like) {                                 // a dark colour back in the numbers its variable holds
    var comma = /,/.test(like);
    if (w === "hsl") return comma ? x[0].toFixed(1) + ", " + (x[1] * 100).toFixed(1) + "%, " + (x[2] * 100).toFixed(1) + "%" : x[0].toFixed(1) + " " + (x[1] * 100).toFixed(1) + "% " + (x[2] * 100).toFixed(1) + "%";
    var c = rgbHsl(x[0], x[1], x[2]).map(Math.round); return comma ? c.join(", ") : c.join(" ");
  }
  /* 1.0.424: A VARIABLE'S JOB comes from all its uses, not the first one: a dark one used for text is text (it turns light),
     a light one used as a surface is a surface (it turns deep) - and a use for the other job gets a colour of its own
     there (a near-black "ink" that is both the text and a button's fill: the text turns light, the button stays dark).
     Variables used in a shorthand (background: var(--x), border: 1px solid var(--x)) are counted too. */
  var vcnt = {}, vdef = {};
  var SHORT = { background: "bg", border: "bd", "border-top": "bd", "border-right": "bd", "border-bottom": "bd", "border-left": "bd", "border-color": "bd", outline: "bd" };
  function useVar(n, k) { var c = vcnt[n] || (vcnt[n] = {}); c[k] = (c[k] || 0) + 1; if (k === "bg") vuseBg[n] = 1; if (!vuse[n]) vuse[n] = k; }
  function kindFor(n, rgb) {
    var c = vcnt[n] || {}, l = hsl(rgb[0], rgb[1], rgb[2])[2];
    if (c.fg && l < 0.5) return "fg";                              // (dark, and some text uses it: text)
    if (c.bg && l > 0.6) return "bg";                              // (light, and a surface uses it: a surface)
    var best = vuse[n] || "fg", bn = -1; for (var k in c) if (c[k] > bn) { bn = c[k]; best = k; } return best;
  }
  var names = function (v) { return (v.match(/var\(\s*--[\w-]+/g) || []).map(function (x) { return x.replace(/var\(\s*/, ""); }); };
  function decls(st, out) {                                      // one rule's colours, written dark (its own order kept)
    if (scan) for (var sp in SHORT) { var sv = st.getPropertyValue(sp); if (sv && /var\(/.test(sv)) names(sv).forEach(function (n) { useVar(n, SHORT[sp]); }); }
    else {                                                         // background: var(--x) - a fill given by one variable, kept with its text
      var bs = st.getPropertyValue("background").trim(), b1 = bs.match(/^var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)$/);
      if (b1) { var bd = vdef[b1[1]], br = bd && rgbOf(bd);
        if (br && kindFor(b1[1], br) !== "bg") { var bx = mapX(br, "bg"); out.push("background-color:" + (bx ? css(bx[0], bx[1], bx[2], bx[3]) : bd) + (st.getPropertyPriority("background") ? " !important" : "")); } }
    }
    for (var i = 0; i < st.length; i++) {
      var p = st[i], v = st.getPropertyValue(p), imp = st.getPropertyPriority(p) ? " !important" : "";
      if (p.indexOf("--") === 0) {                                // a colour variable: written dark where it is defined, for what it is used for
        var vv = v.trim();
        if (scan) { if (!(p in vdef) && vv) vdef[p] = vv; continue; }
        if (!vcnt[p]) continue;
        if (/gradient\(/i.test(vv)) { var gm = mapG(vv); if (gm) out.push(p + ":" + gm + imp); continue; }
        var rgb = rgbOf(vv), w = vwrap[p];
        if (!rgb && w && /^[\d.\s,%deg-]+$/.test(vv)) {          // bare numbers, used inside hsl() / rgb()
          var cr = rgbOf(w + "(" + vv + ")"), cx = cr && mapX(cr, kindFor(p, cr));
          if (cx) out.push(p + ":" + chanOut(w, cx, vv) + imp);
          continue; }
        var mx = rgb && mapX(rgb, kindFor(p, rgb)); if (mx) out.push(p + ":" + css(mx[0], mx[1], mx[2], mx[3]) + imp);
        continue; }
      var k = KIND(p); if (!k) continue;
      if (/var\(/.test(v)) {
        var vt = v.trim();
        if (scan) {
          names(vt).forEach(function (n) { useVar(n, k === "img" ? "bg" : k); });
          var wr = /(rgba?|hsla?)\(\s*var\(\s*(--[\w-]+)/gi, wm; while ((wm = wr.exec(vt))) vwrap[wm[2]] = wm[1].toLowerCase().replace(/a$/, "");
          continue; }
        if (k === "img") continue;
        var one = vt.match(/^var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)$/);
        if (one) {                                                 // a use for the other job: a colour of its own here
          var d1 = vdef[one[1]], r1 = d1 && rgbOf(d1);
          if (r1 && kindFor(one[1], r1) !== k) { var x1 = mapX(r1, k); out.push(p + ":" + (x1 ? css(x1[0], x1[1], x1[2], x1[3]) : d1) + imp); }
          continue; }
        var cw = vt.match(/^(rgba?|hsla?)\(\s*var\(\s*(--[\w-]+)\s*\)\s*(?:\/\s*([^)]+))?\)$/i);
        if (cw) {                                                  // (the same, for hsl(var(--x) / .5))
          var fn = cw[1].toLowerCase().replace(/a$/, ""), d2 = vdef[cw[2]], r2 = d2 && rgbOf(fn + "(" + d2 + ")");
          if (r2 && kindFor(cw[2], r2) !== k) { var x2 = mapX(r2, k) || hsl(r2[0], r2[1], r2[2]).concat([1]); out.push(p + ":" + (cw[3] ? rgbA(x2, cw[3].trim()) : css(x2[0], x2[1], x2[2], 1)) + imp); }
          continue; }
        var av = alphaVar(vt), ax = av && mapX(rgbOf(av.solid), k);   // a colour with only its see-through part in a variable
        if (ax) out.push(p + ":" + rgbA(ax, av.alpha) + imp);
        continue; }
      if (scan) continue;
      var m = k === "img" ? mapG(v) : mapC(v.trim(), k);
      if (m) out.push(p + ":" + m + imp);
    }
  }
  function rules(list, out) {
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      try {
        if (r.selectorText !== undefined && r.style) { var d = []; decls(r.style, d); if (d.length) out.push(outside(r.selectorText) + "{" + d.join(";") + "}"); if (r.cssRules && r.cssRules.length) { var n = []; rules(r.cssRules, n); if (n.length) out.push(r.selectorText + "{" + n.join("") + "}"); } }
        else if (r.media && r.cssRules) { var mo = []; rules(r.cssRules, mo); if (mo.length) out.push("@media " + r.media.mediaText + "{" + mo.join("") + "}"); }
        else if (r.conditionText !== undefined && r.cssRules) { var so = []; rules(r.cssRules, so); if (so.length) out.push("@supports " + r.conditionText + "{" + so.join("") + "}"); }
        else if (r.styleSheet) sheet(r.styleSheet, out);
        else if (r.cssRules && !r.name) rules(r.cssRules, out);      // (a layer's rules)
      } catch (e) {}
    }
  }
  var unread = 0;
  /* 1.0.291: A PICTURE FRAME stays as the site made it - a light box mostly filled by a picture (a shop's product card, its
     photo on white) keeps its own colours inside, so its labels and badges read as one piece with it on the dark page.
     1.0.292: kept out with one scope boundary (cheap for the browser), and found only as pictures arrive, when it is idle */
  var outside = function (sel) { return sel.replace(/(^|,)(\s*)(html|:root)(?=$|[\s.#\[:>+~,])/gi, "$1$2:scope"); };   // (inside the boundary the page's root is :scope)
  var kept = [], idle = window.requestIdleCallback || function (f) { return setTimeout(f, 200); };
  function frameOf(im) {
    var ir = im.getBoundingClientRect(); if (ir.width < 60 || ir.height < 60) return null;
    for (var e = im.parentElement, up = 0; e && up < 5 && e !== document.body; e = e.parentElement, up++) {
      var cs = getComputedStyle(e), c = rgbOf(cs.backgroundColor);
      if (!c || c[3] < 0.5) continue;                            // (the first box with a colour of its own)
      var r = e.getBoundingClientRect(), A = r.width * r.height;
      if (!A || A > innerWidth * innerHeight * 0.6) return null;
      return hsl(c[0], c[1], c[2])[2] > 0.85 && (ir.width * ir.height) / A > 0.3 ? e : null;   // (still light with the dark on: a frame)
    }
    return null;
  }
  var fq = [], fT = 0;
  function frames(list) {                                        // (the pictures given, or every one not looked at yet)
    if (!gen) return;
    (list || document.querySelectorAll("img,picture,video")).forEach(function (im) { if (!im.__vosF) fq.push(im); });
    if (fT) return;
    fT = idle(function () {
      fT = 0; var n = 0;
      while (fq.length && n++ < 120) {
        var im = fq.shift(); if (!im.isConnected || im.__vosF) continue; im.__vosF = 1;
        if (im.closest("[data-vos-keep]")) continue;
        var e = frameOf(im); if (e && !e.hasAttribute("data-vos-keep")) { e.setAttribute("data-vos-keep", ""); kept.push(e); }
      }
      if (fq.length) frames([]);
    });
  }
  function sheet(sh, out) {
    if (!sh || sh === gen || sh.disabled) return;
    var list = null; try { list = sh.cssRules; } catch (e) {}
    if (list) return rules(list, out);
    var href = sh.href; if (!href) return;
    if (far[href] === undefined) {                              // another site's style sheet: read again, once
      far[href] = null;
      (nfetch || fetch)(href, { credentials: "omit" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
        if (!t) { far[href] = false; unread++; return; }
        var s2 = new CSSStyleSheet(); try { s2.replaceSync(t); far[href] = s2; } catch (e) { far[href] = false; unread++; }
        later();
      }).catch(function () { far[href] = false; unread++; later(); });
      return;
    }
    if (far[href]) rules(far[href].cssRules, out);
  }
  var sig = "";
  function build() {                                             // the dark twin of the page's style sheets (only when they change)
    if (!gen) return;
    var D = document, list = [].slice.call(D.styleSheets).concat((D.adoptedStyleSheets || []).filter(function (x) { return x !== gen; }));
    var now = list.map(function (x) { var n = 0; try { n = x.cssRules.length; } catch (e) { n = far[x.href] ? -far[x.href].cssRules.length : 0; } return (x.href || "") + n; }).join("|") + "#" + unread;
    if (now === sig) return; sig = now;                          // (nothing new: nothing to do)
    vuse = {}; vuseBg = {}; vwrap = {}; vcnt = {}; vdef = {}; var out = [];
    var all = function (o) { list.forEach(function (x) { sheet(x, o); }); };
    scan = true; all([]); scan = false;
    all(out);
    var base = ":root{color-scheme:dark}html{background-color:#141517;color:#e4e4e6}[data-vos-keep]{color:#16191d}";
    try { gen.replaceSync(base + "@scope (:root) to ([data-vos-keep]){" + out.join("\n") + "}"); } catch (e) { try { gen.replaceSync(base); } catch (e2) {} }
    if (unread) sweep();
  }
  function inlineOne(el) {                                       // colours written on one element itself
    var st = el.style; if (!st || el.__vosInl === st.cssText || el.__vosMail || el.closest("[data-vos-keep]")) return;   // (1.0.424: an email's colour set by its own pass: left to it)
    var done = [];
    for (var j = 0; j < st.length; j++) {
      var p = st[j], k = KIND(p); if (!k || k === "img" && !/gradient/i.test(st.getPropertyValue(p))) continue;
      var v = st.getPropertyValue(p), m = k === "img" ? mapG(v) : mapC(v, k);
      if (m) done.push([p, v, st.getPropertyPriority(p), m]);
    }
    done.forEach(function (x) { st.setProperty(x[0], x[3], x[2]); inl.push([el, x[0], x[1], x[2]]); });
    el.__vosInl = st.cssText;
  }
  function inline(root) { var els = (root || document).querySelectorAll("[style]"); for (var i = 0; i < els.length && i < 3000; i++) inlineOne(els[i]); if (root && root.hasAttribute && root.hasAttribute("style")) inlineOne(root); }
  function sweep(sel) {                                          // (a style sheet that could not be read: what it drew, element by element)
    var all = document.querySelectorAll(sel || "body *"), todo = [], n = 0;   // 1.0.340: every colour read first, then all written (one style pass)
    for (var i = 0; i < all.length && n < 5000; i++) {
      var el = all[i]; if (el.__vosSw || el.closest("[data-vos-keep]")) continue; el.__vosSw = 1; n++;
      if (/^(IMG|VIDEO|CANVAS|PICTURE|SVG|IFRAME|EMBED|OBJECT)$/i.test(el.tagName)) continue;
      var cs = getComputedStyle(el), b = mapC(cs.backgroundColor, "bg"), f = mapC(cs.color, "fg");
      /* 1.0.520: GRADIENTS TOO, and the ::before / ::after layers - a site whose style sheets can't be read (Amazon's come
         from its image server) kept its white fades: its section divider showed as a white bar with a black middle */
      var g = lightG(cs.backgroundImage);
      if (b || f || g) todo.push([el, b, f, g]);
      for (var ps = 0; ps < 2; ps++) {
        var pn = ps ? "::after" : "::before", pcs = getComputedStyle(el, pn);
        if (!pcs.content || pcs.content === "none" || pcs.content === "normal") continue;
        var pg = lightG(pcs.backgroundImage), pb = mapC(pcs.backgroundColor, "bg");
        if (pg || pb) pseudoRule(el, pn, pg, pb);
      }
    }
    todo.forEach(function (x) { var el = x[0];
      if (x[1]) { swept.push([el, "background-color", el.style.getPropertyValue("background-color"), el.style.getPropertyPriority("background-color")]); el.style.setProperty("background-color", x[1], "important"); }
      if (x[2]) { swept.push([el, "color", el.style.getPropertyValue("color"), el.style.getPropertyPriority("color")]); el.style.setProperty("color", x[2], "important"); }
      if (x[3]) { swept.push([el, "background-image", el.style.getPropertyValue("background-image"), el.style.getPropertyPriority("background-image")]); el.style.setProperty("background-image", x[3], "important"); } });
    if (pq.length) { var ss = pseudoSheet(); ss.textContent += pq.join("\n"); pq = []; }
  }
  // (a gradient with a light colour in it, written dark; null: none, or nothing light in it)
  function lightG(v) { if (!v || v === "none" || !/gradient\(/i.test(v)) return null; var m = mapG(v); return m && m !== v ? m : null; }
  var pq = [], pN = 0, pEl = null;
  function pseudoSheet() { if (!pEl || !pEl.isConnected) { pEl = document.createElement("style"); pEl.id = "vos-look-pseudo"; (document.head || document.documentElement).appendChild(pEl); } return pEl; }
  function pseudoRule(el, pn, g, b) {
    var id = el.getAttribute("data-vos-ps"); if (!id) { id = String(++pN); el.setAttribute("data-vos-ps", id); }
    pq.push('[data-vos-ps="' + id + '"]' + pn + "{" + (g ? "background-image:" + g + " !important;" : "") + (b ? "background-color:" + b + " !important;" : "") + "}");
  }
  var lT = 0;
  function later() { if (lT) return; lT = setTimeout(function () { lT = 0; idle(function () { if (gen) { build(); inline(); sweep("input,textarea,select,button"); frames(); leftLight(); mailRedo(); } }); }, 400); }
  function genOn() {
    return;                                                      // 1.0.590: never a written dark - a site shows only its own light and dark designs
    if (gen) return;
    gen = new CSSStyleSheet(); sig = "";
    document.adoptedStyleSheets = document.adoptedStyleSheets.concat([gen]);
    build(); inline(); sweep("input,textarea,select,button"); frames(); leftLight();
    var pend = [], pT = 0;                                       // (while it scrolls: only what changed, once the browser is idle)
    genObs = new MutationObserver(function (ms) {
      var sheets = false;
      for (var i = 0; i < ms.length; i++) { var m = ms[i];
        if (m.type === "attributes") { if (m.target.__vosInl !== m.target.style.cssText) pend.push(m.target); continue; }
        if (m.type === "characterData") { if (m.target.parentNode && m.target.parentNode.nodeName === "STYLE") sheets = true; continue; }   // (1.0.340: only a style's text)
        if (m.target && m.target.tagName === "STYLE") { sheets = true; continue; }
        for (var j = 0; j < m.addedNodes.length; j++) { var a = m.addedNodes[j]; if (a.nodeType !== 1) continue;
          if (/^(STYLE|LINK)$/.test(a.tagName)) sheets = true; else pend.push(a); }
        for (var k = 0; k < m.removedNodes.length; k++) if (/^(STYLE|LINK)$/.test(m.removedNodes[k].tagName || "")) sheets = true;
      }
      if (sheets) later();
      if (pend.length && !pT) pT = idle(function () {
        pT = 0; var list = pend.splice(0, pend.length), imgs = [];
        list.forEach(function (n) { if (!n.isConnected) return; inline(n); if (/^(IMG|PICTURE|VIDEO)$/.test(n.tagName)) imgs.push(n); else if (n.querySelectorAll) [].push.apply(imgs, n.querySelectorAll("img,picture,video")); });
        if (imgs.length) frames(imgs);
      });
    });
    genObs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["style"] });
    [800, 2500, 6000].forEach(function (ms) { setTimeout(later, ms); });   // (its style sheets still arriving)
  }
  document.addEventListener("load", function (e) {                 // (1.0.340: once for the page - they did nothing while no dark is written)
    var t = e.target; if (!gen || !t) return;
    if (t.tagName === "LINK") later(); else if (t.tagName === "IMG") { t.__vosF = 0; frames([t]); }   // (a picture arrived: a frame?)
  }, true);
  addEventListener("load", function () { if (gen) later(); });
  function genOff() {
    if (!gen) return; var g = gen; gen = null; sig = "";
    if (genObs) { genObs.disconnect(); genObs = null; }
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(function (x) { return x !== g; });
    kept.forEach(function (e) { e.removeAttribute("data-vos-keep"); }); kept = [];
    [].slice.call(document.querySelectorAll("img,picture,video")).forEach(function (im) { im.__vosF = 0; });
    inl.concat(swept).forEach(function (x) { try { x[0].style.setProperty(x[1], x[2], x[3]); x[0].__vosInl = null; x[0].__vosSw = 0; } catch (e) {} });
    inl = []; swept = [];
    if (pEl) { pEl.remove(); pEl = null; } pq = []; [].forEach.call(document.querySelectorAll("[data-vos-ps]"), function (e) { e.removeAttribute("data-vos-ps"); });
  }
  var lumOf = function (c) { var m = (String(c).match(/[\d.]+/g) || []).map(Number); return m.length < 3 || (m.length > 3 && m[3] < 0.5) ? null : 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
  function pageLum() {                                           // how the site itself draws its page (without the written dark)
    var D = document; if (!D.body) return null;
    if (gen) gen.disabled = true;
    var L = null;
    for (var e = D.elementFromPoint(innerWidth / 2, innerHeight / 2); e && L === null; e = e.parentElement) L = lumOf(getComputedStyle(e).backgroundColor);
    if (L === null) L = lumOf(getComputedStyle(D.body).backgroundColor);
    if (L === null) L = lumOf(getComputedStyle(D.documentElement).backgroundColor);
    if (gen) gen.disabled = false;
    return L === null ? 255 : L;
  }
  /* 1.0.312: THE SITE'S OWN DARK MODE FIRST. Many sites have a dark design they switch on themselves (a class or an attribute
     on the page: Bootstrap's data-bs-theme, Tailwind's .dark, data-theme, .dark-mode...), not from the "which look?" question.
     Its style rules say so: that switch is turned on, and if the page is then dark, it is the site's own dark design that
     shows - only a site with none gets one written for it */
  var SWITCHES = [[/\[data-bs-theme=["']?dark/i, "attr", "data-bs-theme"], [/\[data-theme=["']?dark/i, "attr", "data-theme"], [/\[data-color-mode=["']?dark/i, "attr", "data-color-mode"],
    [/\[data-mode=["']?dark/i, "attr", "data-mode"], [/\[data-color-scheme=["']?dark/i, "attr", "data-color-scheme"], [/(^|[\s,(])(html|:root)?\.dark(?![\w-])/i, "class", "dark"],
    [/\.dark-mode(?![\w-])/i, "class", "dark-mode"], [/\.theme-dark(?![\w-])/i, "class", "theme-dark"], [/\.dark-theme(?![\w-])/i, "class", "dark-theme"]];
  var siteSw = null, swTried = false;
  /* 1.0.341: A SITE WITH ITS OWN DARK THEME (a web app's own setting - Asana's theme--darkMode, a "follow the system" mode
     written for the browser's dark question): it is the site's choice - never forced. Counted in its style rules: dark
     theme selectors of its own (not a framework's generic switch above) and its own rules for the dark question */
  var THEMEISH = /(theme|mode|scheme|appearance|skin)[\w-]*(dark|night)|(dark|night)[\w-]*(theme|mode|scheme|appearance|skin)/i;
  var ownSig = "", ownVal = false;
  function ownDark() {
    var D = document, wait = false;
    var sig = [].map.call(D.styleSheets, function (x) { var n = 0; try { n = x.cssRules.length; } catch (e) {
      if (x.href && far[x.href] === undefined) sheet(x, []);           // (another site's sheet: read once, then judged again)
      if (x.href && far[x.href] === null) wait = true;
      n = far[x.href] ? far[x.href].cssRules.length : 0; } return n; }).join(",");
    if (wait) { soon(700); return true; }                            // (not all read yet: nothing forced meanwhile)
    if (sig === ownSig) return ownVal; ownSig = sig;
    var themed = 0, media = 0, n = 0;
    var walk = function (list, inDark) { for (var i = 0; i < list.length && n < 60000; i++) { var r = list[i]; n++;
      var dk = inDark || !!(r.media && /prefers-color-scheme\s*:\s*dark/i.test(r.media.mediaText || ""));
      var sel = r.selectorText;
      if (sel) { if (dk) media++;
        else if (THEMEISH.test(sel)) { var fw = false; for (var k = 0; k < SWITCHES.length; k++) if (SWITCHES[k][0].test(sel)) { fw = true; break; } if (!fw) themed++; } }
      if (r.cssRules) walk(r.cssRules, dk); } };
    for (var i = 0; i < D.styleSheets.length; i++) { var sh = D.styleSheets[i], l = null; try { l = sh.cssRules; } catch (e) { l = far[sh.href] && far[sh.href].cssRules; } if (l) walk(l, false); }
    // 1.0.518: its sheets made in script count too (not the written dark one), and a page that says it has a dark scheme
    try { (D.adoptedStyleSheets || []).forEach(function (x) { if (x !== gen) try { walk(x.cssRules, false); } catch (e) {} }); } catch (e) {}
    var meta = D.querySelector("meta[name='color-scheme']"), mv = "";
    if (meta) { mv = meta.content || ""; try { var la = W.__vosLook && W.__vosLook.attrs; if (la) for (var j = 0; j < la.length; j++) if (la[j][0] === meta) { mv = la[j][2] || ""; break; } } catch (e) {} }
    if (/dark/i.test(mv)) return (ownVal = true);
    return (ownVal = themed >= 12 || media >= 6);
  }
  function findSwitch() {
    var found = null, n = 0;
    var look = function (list) { for (var i = 0; i < list.length && !found && n < 30000; i++) { var r = list[i]; n++;
      var sel = r.selectorText; if (sel) for (var k = 0; k < SWITCHES.length; k++) if (SWITCHES[k][0].test(sel)) { found = SWITCHES[k]; break; }
      if (!found && r.cssRules) look(r.cssRules); } };
    for (var i = 0; i < document.styleSheets.length && !found; i++) { var sh = document.styleSheets[i], l = null; try { l = sh.cssRules; } catch (e) { l = far[sh.href] && far[sh.href].cssRules; } if (l) look(l); }
    return found;
  }
  function swOn(sw) {
    var els = [document.documentElement, document.body].filter(Boolean), was = [];
    els.forEach(function (e) { if (sw[1] === "attr") { was.push([e, e.getAttribute(sw[2])]); e.setAttribute(sw[2], "dark"); } else { was.push([e, e.classList.contains(sw[2])]); e.classList.add(sw[2]); } });
    siteSw = { sw: sw, was: was };
  }
  function swOff() {
    if (!siteSw) return; var sw = siteSw.sw;
    siteSw.was.forEach(function (x) { if (sw[1] === "attr") { if (x[1] == null) x[0].removeAttribute(sw[2]); else x[0].setAttribute(sw[2], x[1]); } else if (!x[1]) x[0].classList.remove(sw[2]); });
    siteSw = null;
  }
  function lightShare() {                                        // 1.0.316: how much of what is in sight is still light (a 4 x 4 look over it)
    var D = document; if (!D.body) return 0; var light = 0, seen = 0;
    if (gen) gen.disabled = false;
    for (var i = 1; i <= 4; i++) for (var j = 1; j <= 4; j++) {
      var e = D.elementFromPoint(innerWidth * i / 5, innerHeight * j / 5), L = null;
      for (; e && L === null; e = e.parentElement) L = lumOf(getComputedStyle(e).backgroundColor);
      if (L === null) L = lumOf(getComputedStyle(D.documentElement).backgroundColor);
      if (L === null) continue; seen++; if (L > 160) light++;
    }
    return seen ? light / seen : 0;
  }
  var swScrollT = 0, leftT = 0;
  function leftLight() {                                          // 1.0.318: after writing its dark: what still shows light (colours the page sets
    if (!gen || leftT) return;                                    // outside its style rules - old bgcolor / font colours, a script's) - made dark there
    leftT = setTimeout(function () { leftT = 0; if (gen && want() && lightShare() > 0.12) { sweep("body, body *"); mailRedo(); } }, 500);
  }
  addEventListener("scroll", function () { if (gen) leftLight(); }, { passive: true, capture: true });
  addEventListener("scroll", function () {                         // (scrolled on to a part its own dark design does not cover: written dark for it too)
    if (!siteSw || gen || swScrollT) return;
    swScrollT = setTimeout(function () { swScrollT = 0; if (siteSw && !gen && want() && lightShare() > 0.2) genOn(); }, 900);
  }, { passive: true, capture: true });
  function judge() {
    clearTimeout(genT); genT = 0;
    if (!/html/i.test(document.contentType || "")) return;
    if (W !== W.top && (innerWidth < 200 || innerHeight < 120)) return;   // 1.0.340: a tiny frame (an ad, a tracker): nothing to judge
    if (!want() || designApp()) { mailOff(); if (mObs) { mObs.disconnect(); mObs = null; } swOff(); swTried = false; return genOff(); }   // (1.0.518: a design app: never written dark)
    mailWatch(); mailSoon();
    if (siteSw && gen) return;
    if (siteSw) return;                                            // (the site's own dark design is on - with written dark for what it leaves light)
    if (ownDark()) { if (gen) genOff(); return; }                    // 1.0.341: its own dark theme - its own setting decides
    if (swept.length || inl.length) { if (gen) return; }
    var L = pageLum(); if (L === null) return;
    if (gen) { if (L < 110) genOff(); return; }                  // (it turned dark by itself)
    if (L <= 160 && lightShare() < 0.35) return;                  // 1.0.318: light or not - the whole of what is in sight, not one point in its middle
    if (!swTried) {                                                // its own dark switch, if it has one
      swTried = true; var sw = findSwitch();
      if (sw) { swOn(sw); setTimeout(function () {
        var L2 = pageLum(); if (L2 === null || L2 >= 110) { swOff(); if (want()) genOn(); return; }   // (its switch did nothing: written dark instead)
        if (want() && lightShare() > 0.2) genOn();               // 1.0.316: its own dark design, and written dark for the parts it leaves light
      }, 350); return; }
    }
    genOn();
  }
  /* 1.0.422: AN EMAIL'S OWN COLOURS IN DARK. A mail site's own dark theme (Outlook's) leaves the colours the sender wrote
     inside a message as they are - dark blue or black text on the dark page, unreadable. Inside a message shown dark,
     every colour gets its dark version: light boxes the sender made become deep ones (their hue kept), and any text that
     does not read on what is behind it is lifted to a light version of its own colour (dark on a box left light). A
     message the site shows light (Outlook's "light background" for one email) is left as it is. Undone with the light look. */
  var MAILS = 'div[id^="UniqueMessageBody"],[aria-label^="Message body"],div[role="textbox"][contenteditable="true"],.a3s,.msg-body,[data-test-id="message-view-body-content"]';
  var mfix = [], mT = 0, mObs = null, mSig = new WeakMap(), mTick = 0;
  function relL(c) { var f = function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
  var ratio = function (a, b) { var x = relL(a), y = relL(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function rgbHsl(h, s, l) { h /= 360; var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    var t = function (x) { x = x < 0 ? x + 1 : x > 1 ? x - 1 : x; return x < 1 / 6 ? p + (q - p) * 6 * x : x < 0.5 ? q : x < 2 / 3 ? p + (q - p) * (2 / 3 - x) * 6 : p; };
    return s ? [t(h + 1 / 3) * 255, t(h) * 255, t(h - 1 / 3) * 255] : [l * 255, l * 255, l * 255]; }
  function readable(fg, bg) {                                    // fg's own hue, lightness moved away from bg until it reads (4.5 : 1)
    var x = hsl(fg[0], fg[1], fg[2]), up = relL(bg) < 0.18, s = Math.min(x[1], 0.85);
    var l = up ? Math.max(x[2], 0.92 - x[2] * 0.45) : Math.min(x[2], 0.3);   // (as Bento's own dark: black becomes the page's light text, navy a soft light blue)
    for (var i = 0; i < 60; i++) { var c = rgbHsl(x[0], s, l); if (ratio(c, bg) >= (up ? 4.5 : 7) || l <= 0 || l >= 1) return css(x[0], s, l, fg[3]);
      l = up ? Math.min(1, l + 0.02) : Math.max(0, l - 0.02); }
    return null;
  }
  var mset = function (el, p, v, box) { mfix.push([el, p, el.style.getPropertyValue(p), el.style.getPropertyPriority(p), box]); el.__vosMail = 1; el.style.setProperty(p, v, "important"); };
  /* 1.0.423: THE SITE'S OWN SWITCH IS FOLLOWED. Outlook's own dark / light toggle (and its "light background" for one
     email) turns a message light while Vivaldi stays dark - the colours given to it are then handed back at once, and
     given again when it turns dark (before, they stayed on, and the toggle looked as if it did nothing) */
  function mailUndo(box) {
    var keep = [];
    for (var i = mfix.length - 1; i >= 0; i--) { var x = mfix[i]; if (box && x[4] !== box) { keep.unshift(x); continue; }
      try { x[0].__vosMail = 0; x[0].style.setProperty(x[1], x[2], x[3]); } catch (e) {} }
    mfix = keep; if (box) mSig.delete(box); else mSig = new WeakMap();
  }
  function mailOne(box) {
    var under = null;                                            // what is behind the message (its first box with a colour - never one Bento coloured)
    for (var e = box; e && !under; e = e.parentElement) { var c0 = rgbOf(getComputedStyle(e).backgroundColor); if (c0 && c0[3] > 0.5) under = c0; }
    if (!under) under = [255, 255, 255, 1];
    if (relL(under) > 0.18) { if (mSig.has(box)) mailUndo(box); return; }   // (a message shown light: as it is - handed back if Bento coloured it)
    var all = box.getElementsByTagName("*"), sg = all.length + "|" + relL(under).toFixed(3);
    if (mSig.get(box) === sg) return;
    if (mSig.has(box)) mailUndo(box);                             // (changed: looked at afresh, from the site's own colours)
    mSig.set(box, sg);
    var els = [box].concat([].slice.call(all, 0, 4000)), bgs = [];
    els.forEach(function (el) {                                  // 1. the sender's light boxes: their dark version
      if (/^(IMG|VIDEO|CANVAS|PICTURE|SVG|IFRAME|svg)$/.test(el.tagName) || el === box) return;
      var b = mapC(getComputedStyle(el).backgroundColor, "bg"); if (!b) return;
      if (el.querySelector("img") && !/\S/.test([].map.call(el.childNodes, function (n) { return n.nodeType === 3 ? n.data : ""; }).join(""))) return;   // (a picture on its own white: kept)
      bgs.push([el, b]); });
    bgs.forEach(function (x) { mset(x[0], "background-color", x[1], box); });
    var bc = new Map(), todo = [];
    var behind = function (el) { var path = [], b = null;
      for (var e = el; e; e = e.parentElement) { if (bc.has(e)) { b = bc.get(e); break; } path.push(e);
        var c = rgbOf(getComputedStyle(e).backgroundColor); if (c && c[3] > 0.5) { b = c; break; } if (e === box) { b = under; break; } }
      b = b || under; path.forEach(function (p) { bc.set(p, b); }); return b; };
    els.forEach(function (el) {                                  // 2. text that does not read on what is behind it
      var t = false; for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.data)) { t = true; break; }
      if (!t) return;
      var f = rgbOf(getComputedStyle(el).color); if (!f || f[3] === 0) return;
      var b = behind(el); if (ratio(f, b) >= 4.5) return;
      var v = readable(f, b); if (v) todo.push([el, v]); });
    todo.forEach(function (x) { mset(x[0], "color", x[1], box); });
  }
  function mailRun() { mT = 0; if (!want()) return;
    for (var j = mfix.length - 1; j >= 0; j--) if (!mfix[j][4].isConnected) mfix.splice(j, 1);   // (a message closed)
    var boxes = document.querySelectorAll(MAILS);
    for (var i = 0; i < boxes.length && i < 30; i++) if (!boxes[i].parentElement || !boxes[i].parentElement.closest(MAILS)) try { mailOne(boxes[i]); } catch (e) {} }
  function mailSoon() { if (!mT) mT = setTimeout(function () { idle(mailRun); }, 350); }
  function mailRedo() { if (!mfix.length && !mObs) return; mSig = new WeakMap(); mailSoon(); }   // (written dark changed colours: looked at again)
  function mailOff() { mailUndo(null); clearInterval(mTick); mTick = 0; }
  function mailWatch() {
    if (mObs || !document.body || !want()) return;
    mObs = new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) if (ms[i].addedNodes.length) { mailSoon(); return; } });
    mObs.observe(document.body, { childList: true, subtree: true });
    if (!mTick) mTick = setInterval(function () {                // (a theme switch changes no element - a light look every 1.5 s at what is behind each message)
      if (!document.hidden && document.querySelector(MAILS)) mailRun(); }, 1500);
    mailSoon();
  }
  function soon(ms) { clearTimeout(genT); genT = setTimeout(judge, ms || 600); }
  real.call(W, "(prefers-color-scheme: dark)").addEventListener("change", function () { soon(500); });
  var ready = function () {
    soon(500);
    var t = 0; genWatch = new MutationObserver(function () {   // (a site that changes its own look later - while dark is written, only a theme-like change is measured)
      if (t) return;
      if (gen && !/dark|night|theme|mode/i.test((document.documentElement.className || "") + " " + ((document.body && document.body.className) || "") + " " + (document.documentElement.getAttribute("data-theme") || ""))) return;
      t = setTimeout(function () { t = 0; judge(); }, 800); });
    genWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "data-color-mode"] });
    if (document.body) genWatch.observe(document.body, { attributes: true, attributeFilter: ["class", "data-theme"] });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready); else ready();   // (1.0.303: loaded into a page already open: at once)
  if (document.readyState === "complete") setTimeout(judge, 2500); else addEventListener("load", function () { soon(500); setTimeout(judge, 2500); });
})();

/* Bento OS - Windows only: Mac-style scroll bars on websites. The page's own bars are hidden and take no room; a thin
   rounded bar shows only while a page (or a box in it) is scrolling, then fades. */
(function () {
  var plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
  if (window.__vosIso || !/^win/i.test(plat) || window.__vosBars) return;
  window.__vosBars = 1;
  var D = document;
  try {
    var css = new CSSStyleSheet();
    css.replaceSync("*{scrollbar-width:none !important} ::-webkit-scrollbar{display:none !important;width:0 !important;height:0 !important}");
    D.adoptedStyleSheets = D.adoptedStyleSheets.concat([css]);
  } catch (e) {}
  var host = null, bars = null, hideT = 0, darkQ = null, tgt = null, raf = 0, last = [{}, {}], lastDark = null;
  function make() {
    if (host && host.isConnected) return;
    host = D.createElement("vos-scroll-bars");
    host.style.cssText = "all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;contain:strict";
    var sr = host.attachShadow({ mode: "closed" });
    /* 1.0.401 perf: the bars move by transform (no layout, no repaint - the compositor slides them); fade-out .35s -> .26s */
    sr.innerHTML = "<style>i{position:fixed;left:0;top:0;display:block;border-radius:4px;background:rgba(0,0,0,.45);box-shadow:0 0 0 1px rgba(255,255,255,.35);opacity:0;will-change:transform,opacity;transition:opacity .26s ease}i.on{opacity:1;transition:opacity .1s ease}</style><i></i><i></i>";
    bars = sr.querySelectorAll("i"); last = [{}, {}]; lastDark = null;
    (D.documentElement || D).appendChild(host);
  }
  /* 1.0.401 perf: one update per frame however many scroll events arrive; every size read first, then the writes
     (before: a write between the two bars' reads forced a layout on each scroll event), and the colours set only
     when the look changes */
  function paintBars() {
    raf = 0; var el = tgt; tgt = null; if (!el) return;
    var root = el === D || el === D.documentElement || el === D.body || el === D.scrollingElement;
    var se = root ? (D.scrollingElement || D.documentElement) : el;
    if (!se || (!root && !se.isConnected)) return;
    var r = root ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : se.getBoundingClientRect();
    var ch = root ? innerHeight : se.clientHeight, cw = root ? innerWidth : se.clientWidth;
    var geo = [0, 1].map(function (k) {
      var vert = k === 0, size = vert ? se.scrollHeight : se.scrollWidth, view = vert ? ch : cw;
      if (size <= view + 1) return null;
      var track = (vert ? r.height : r.width) - 6, len = Math.max(28, track * view / size);
      var pos = (track - len) * ((vert ? se.scrollTop : se.scrollLeft) / (size - view));
      return vert ? { w: 7, h: len, x: r.left + r.width - 9, y: r.top + 3 + pos } : { w: len, h: 7, x: r.left + 3 + pos, y: r.top + r.height - 9 };
    });
    var dark = (darkQ || (darkQ = matchMedia("(prefers-color-scheme: dark)"))).matches;   // (this tab's own look, when one is set - 1.0.340: asked once)
    make();
    if (dark !== lastDark) {
      lastDark = dark;
      for (var i = 0; i < 2; i++) {
        bars[i].style.background = dark ? "rgba(255,255,255,.5)" : "rgba(0,0,0,.45)";
        bars[i].style.boxShadow = dark ? "0 0 0 1px rgba(0,0,0,.35)" : "0 0 0 1px rgba(255,255,255,.35)";
      }
    }
    geo.forEach(function (g, k) {
      var b = bars[k], L = last[k];
      if (!g) { if (b.className) b.className = ""; return; }
      if (L.w !== g.w) { b.style.width = g.w + "px"; L.w = g.w; }
      if (L.h !== g.h) { b.style.height = g.h + "px"; L.h = g.h; }
      b.style.transform = "translate3d(" + Math.round(g.x) + "px," + Math.round(g.y) + "px,0)";
      if (b.className !== "on") b.className = "on";
    });
    clearTimeout(hideT);
    hideT = setTimeout(function () { bars[0].className = ""; bars[1].className = ""; }, 900);
  }
  function show(el) { tgt = el; if (!raf) raf = requestAnimationFrame(paintBars); }
  addEventListener("scroll", function (e) { show(e.target); }, { capture: true, passive: true });
})();
