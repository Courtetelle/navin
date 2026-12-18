(function () {
  var root = document.documentElement;
  function all(sel, el) {
    return [].slice.call((el || document).querySelectorAll(sel));
  }
  function press(group, btn) {
    group.forEach(function (b) {
      b.setAttribute('aria-pressed', String(b === btn));
    });
  }
  // Taille du texte et jour / nuit : ceux de NavIn sur cet appareil (A6 ; nuit rouge), lus dans sa mémoire
  try {
    var scale = JSON.parse(localStorage.getItem('ldb.textScale'));
    if ([0.85, 1, 1.15, 1.3].indexOf(scale) >= 0)
      root.style.fontSize = 16 * scale + 'px';
    var set = JSON.parse(localStorage.getItem('ldb.settings') || 'null');
    if (set && set.theme)
      root.dataset.theme = set.theme === 'night' ? 'night' : 'light';
  } catch (e) {}
  root.classList.add('snap');

  // Retour à NavIn (A5, H5) : dans NavIn, un pas en arrière ; ouverte à côté, l'onglet se ferme et rend NavIn
  var back = document.getElementById('back-app');
  if (back) {
    back.addEventListener('click', function (event) {
      var framed = false;
      try {
        framed =
          window.parent !== window &&
          window.parent.location.origin === location.origin;
      } catch (e) {}
      if (framed) {
        event.preventDefault();
        window.parent.postMessage({ navin: 'analysis-back' }, location.origin);
        return;
      }
      var from = document.referrer;
      var app =
        from &&
        from.indexOf(location.origin) === 0 &&
        from.indexOf('/analyse/v/') === -1;
      if (app && history.length > 1) {
        event.preventDefault();
        history.back();
        return;
      }
      if (history.length <= 1) {
        event.preventDefault();
        window.close();
        setTimeout(function () {
          location.href = back.href;
        }, 300);
      }
    });
  }

  // Chaque carte : ses jours (ou échéances), « Annotations » et la carte de bascule (courants-jets)
  all('.fig[data-fig]').forEach(function (fig) {
    var k = fig.dataset.fig;
    var map = fig.querySelector('.map');
    var img = fig.querySelector('img.base');
    var days = all('button[data-v]', fig);
    var ann = fig.querySelector('button[data-ann]');
    // le bouton « Courants-jets » ; les jours portent aussi data-alt (la carte des jets du jour), d'où :not([data-v])
    var alt = fig.querySelector('button[data-alt]:not([data-v])');
    var none = fig.querySelector('.gap-note');
    var st = {
      v: days.length ? days[0].dataset.v : '',
      b: days.length ? days[0] : null,
      a: !ann || ann.getAttribute('aria-pressed') === 'true',
      j: false,
    };
    function draw() {
      if (fig.dataset.kind === 'rows') {
        map.style.setProperty('--row', st.v);
      } else if (fig.dataset.kind === 'set') {
        img.src = st.b.dataset.src;
      } else {
        var other = st.j && st.b && st.b.dataset.alt;
        img.src = other
          ? st.b.dataset.alt
          : 'fig/' +
            k +
            '_' +
            (st.v ? st.v + '_' : '') +
            (st.a ? 'annot' : 'base') +
            '.webp';
        if (ann) ann.hidden = st.j;
        if (none) none.hidden = !(st.j && !other);
        all('[data-cap]', fig).forEach(function (c) {
          c.hidden = c.dataset.cap !== (other ? 'alt' : 'base');
        });
      }
    }
    days.forEach(function (b) {
      b.addEventListener('click', function () {
        st.v = b.dataset.v;
        st.b = b;
        press(days, b);
        draw();
      });
    });
    if (ann)
      ann.addEventListener('click', function () {
        st.a = !st.a;
        ann.setAttribute('aria-pressed', String(st.a));
        draw();
      });
    if (alt)
      alt.addEventListener('click', function () {
        st.j = !st.j;
        alt.setAttribute('aria-pressed', String(st.j));
        draw();
      });
  });

  // Calques simples (DWD 500 hPa)
  all('button[data-layer]').forEach(function (b) {
    b.addEventListener('click', function () {
      var l = document.getElementById(b.dataset.layer);
      l.hidden = !l.hidden;
      var on = 'inverse' in b.dataset ? l.hidden : !l.hidden;
      b.setAttribute('aria-pressed', String(on));
    });
  });

  // Vent, vagues, courants toutes les 3 h : jour, heure, couches (les boutons d'heure suffisent : plus de ◀ ▶)
  var data = document.getElementById('sys-data');
  if (data) {
    var H = JSON.parse(data.textContent);
    var cur = 0;
    var on = { vent: true };
    var dayBox = document.getElementById('sys-days');
    var hourBox = document.getElementById('sys-hours');
    var label = document.getElementById('sys-label');
    var sdays = [];
    H.forEach(function (h) {
      if (sdays.indexOf(h.d) < 0) sdays.push(h.d);
    });
    function button(text, pressed, go) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.setAttribute('aria-pressed', String(pressed));
      b.onclick = go;
      return b;
    }
    function drawSys() {
      var h = H[cur];
      all('img[data-sys]').forEach(function (i) {
        var k = i.dataset.sys;
        var has = h.l.indexOf(k) >= 0;
        if (has) i.src = 'fig/sys_' + h.t + '_' + k + '.webp';
        i.hidden = !(on[k] && has);
      });
      label.textContent = h.q + (h.e.length ? ' · ' + h.e.join(' ; ') : '');
      all('button', dayBox).forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.d === h.d));
      });
      all('button', hourBox).forEach(function (b) {
        b.remove();
      });
      H.forEach(function (x, i) {
        if (x.d !== h.d) return;
        var b = button(x.h + (x.e.length ? '•' : ''), i === cur, function () {
          cur = i;
          drawSys();
        });
        if (x.e.length) b.title = x.e.join(' ; ');
        hourBox.appendChild(b);
      });
    }
    sdays.forEach(function (d) {
      var b = button(d, false, function () {
        for (var i = 0; i < H.length; i++)
          if (H[i].d === d) {
            cur = i;
            break;
          }
        drawSys();
      });
      b.dataset.d = d;
      dayBox.appendChild(b);
    });
    all('button[data-sys-layer]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.dataset.sysLayer;
        on[k] = !on[k];
        b.setAttribute('aria-pressed', String(!!on[k]));
        drawSys();
      });
    });
    drawSys();
  }

  // Écran couché : la colonne de gauche montre les boutons de la carte à l'écran
  var figs = all('.fig');
  var wide = window.matchMedia(
    '(orientation: landscape) and (min-width: 760px) and (min-height: 480px)',
  );
  var active = null;
  function pick() {
    var top =
      parseFloat(getComputedStyle(root).getPropertyValue('--bar')) || 52;
    var best = null;
    var most = 0;
    var above = null;
    figs.forEach(function (f) {
      var r = f.querySelector('.map').getBoundingClientRect();
      var seen = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, top);
      if (seen > most && seen >= Math.min(200, r.height * 0.3)) {
        most = seen;
        best = f;
      }
      if (r.bottom <= top) above = f;
    });
    var next = wide.matches ? best || above : null;
    if (next === active) return;
    if (active) active.classList.remove('on');
    if (next) next.classList.add('on');
    active = next;
  }
  var queued = false;
  function soon() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      pick();
    });
  }
  window.addEventListener('scroll', soon, { passive: true });
  window.addEventListener('resize', soon);
  if (wide.addEventListener) wide.addEventListener('change', soon);
  pick();

  // Plein écran : la carte telle qu'elle est montrée (jour, rangée, calques). Glisser à gauche ou à droite
  // passe au jour (ou à l'échéance) suivant ou précédent, comme ses boutons ; la date reste écrite
  // par-dessus, dans la marge s'il y a la place, sinon sur le coin de la carte (Corban, 18/12/2026).
  var zoom = document.getElementById('zoom');
  var when = document.createElement('p');
  when.className = 'when';
  when.setAttribute('aria-live', 'polite');
  var shown = null; // la carte de la page ouverte en grand
  var turn = 0;
  var swiped = 0;
  function steps(fig) {
    var days = all('button[data-v]', fig);
    return days.length ? days : all('#sys-days button', fig);
  }
  function pressed(list) {
    return list.filter(function (b) {
      return b.getAttribute('aria-pressed') === 'true';
    })[0];
  }
  function writeWhen(fig) {
    var list = steps(fig);
    var on = pressed(list);
    when.hidden = !on;
    if (!on) return;
    var text = on.textContent;
    var hour = fig.querySelector('#sys-hours button[aria-pressed="true"]');
    if (hour) text += ' ' + hour.textContent.replace('•', '');
    var gap = fig.querySelector('.gap-note');
    if (gap && !gap.hidden) text += ' · ' + gap.textContent;
    when.innerHTML = '';
    var b = document.createElement('b');
    b.textContent = text.charAt(0).toUpperCase() + text.slice(1);
    var n = document.createElement('span');
    n.textContent = list.indexOf(on) + 1 + ' / ' + list.length;
    when.appendChild(b);
    when.appendChild(n);
  }
  function place() {
    var m = zoom.querySelector('.map');
    if (!m || when.hidden) return;
    when.style.left = '0px';
    when.style.top = '0px';
    var x = m.offsetLeft;
    var y = m.offsetTop;
    var w = when.offsetWidth;
    var h = when.offsetHeight;
    var beside = x >= w + 16;
    when.classList.toggle('beside', beside);
    if (beside) x = x - w - 8;
    else if (y >= h + 16) y = y - h - 8;
    else {
      x += 8;
      y += 8;
    }
    when.style.left = x + 'px';
    when.style.top = y + 'px';
  }
  function show(dir) {
    var fig = shown.closest('.fig');
    var c = shown.cloneNode(true);
    all('[id]', c).forEach(function (x) {
      x.removeAttribute('id');
    });
    all('img', c).forEach(function (x) {
      x.removeAttribute('loading');
    });
    // L'ancienne carte reste à l'écran tant que la nouvelle n'est pas prête (1,2 s au plus)
    var my = ++turn;
    var ready = all('img', c)
      .filter(function (x) {
        return !x.hidden && x.getAttribute('src') && x.decode;
      })
      .map(function (x) {
        return x.decode().catch(function () {});
      });
    Promise.race([
      Promise.all(ready),
      new Promise(function (go) {
        setTimeout(go, 1200);
      }),
    ]).then(function () {
      if (my !== turn || zoom.hidden) return;
      if (dir) c.classList.add(dir > 0 ? 'from-right' : 'from-left');
      zoom.innerHTML = '';
      zoom.appendChild(c);
      zoom.appendChild(when);
      writeWhen(fig);
      place();
    });
  }
  function step(dir) {
    var list = steps(shown.closest('.fig'));
    var to = list[list.indexOf(pressed(list)) + dir];
    if (!to) {
      // premier ou dernier jour : la carte bute
      var m = zoom.querySelector('.map');
      if (m) {
        m.classList.remove('edge-left', 'edge-right');
        void m.offsetWidth;
        m.classList.add(dir > 0 ? 'edge-right' : 'edge-left');
      }
      return;
    }
    to.click();
    show(dir);
  }
  function closeZoom() {
    turn++;
    zoom.hidden = true;
    zoom.innerHTML = '';
    shown = null;
    root.classList.remove('zoomed');
  }
  all('.map').forEach(function (m) {
    m.addEventListener('click', function () {
      shown = m;
      zoom.innerHTML = '';
      zoom.hidden = false;
      root.classList.add('zoomed');
      show(0);
    });
  });
  zoom.addEventListener('click', function () {
    if (Date.now() - swiped < 500) return;
    closeZoom();
  });
  var t0 = null;
  zoom.addEventListener(
    'touchstart',
    function (e) {
      var p = e.touches[0];
      t0 =
        e.touches.length === 1
          ? { x: p.clientX, y: p.clientY, t: Date.now() }
          : null;
    },
    { passive: true },
  );
  zoom.addEventListener('touchcancel', function () {
    t0 = null;
  });
  zoom.addEventListener('touchend', function (e) {
    var s = t0;
    t0 = null;
    if (!s || !shown || e.touches.length) return;
    var p = e.changedTouches[0];
    var dx = p.clientX - s.x;
    var dy = p.clientY - s.y;
    // Carte agrandie aux doigts : le glissement la déplace, il ne change pas de jour
    var vv = window.visualViewport;
    if (vv && vv.scale > 1.05) return;
    if (Math.abs(dx) < 50 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    if (Date.now() - s.t > 1000) return;
    swiped = Date.now();
    step(dx < 0 ? 1 : -1);
  });
  window.addEventListener('resize', function () {
    if (!zoom.hidden) place();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !zoom.hidden) closeZoom();
  });
})();
