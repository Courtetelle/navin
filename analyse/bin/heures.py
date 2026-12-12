"""Les heures de l'analyse (règle F23 du guide de style de NavIn, Corban 12/12/2026) :
- une heure locale s'écrit sans sa zone : « sam. 12/12 14:00 », jamais « (heure de Paris) » ni « heure suisse » ;
- une heure UTC porte toujours « UTC », et l'heure ET « UTC » sont en rouge, dans la page comme sur les cartes.
Le rouge est celui de NavIn (::highlight(utc-time) de src/styles/style.css)."""
import re, datetime as dt
from zoneinfo import ZoneInfo

ROUGE = '#d70015'
ROUGE_RGBA = (215, 0, 21, 255)
LOCAL = ZoneInfo('Europe/Paris')
JC = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.']

# Une heure UTC : « 00 UTC » (un run), « 12:00 UTC », « 14h30 UTC », « 14 h UTC », « 14 h 30 UTC ».
# Le même motif que utcSpans de src/lib/timeMatches.ts.
UTC = re.compile(r"((?<![\w:.,/'])(?:[01]?\d|2[0-3])(?::[0-5]\d(?::[0-5]\d)?|h[0-5]\d| h(?: [0-5]\d)?)? ?UTC\b)")


def local(t):
    """Datetime UTC (naïf ou non) -> « sam. 12/12 14:00 », heure locale sans sa zone (F3, F23)."""
    if t.tzinfo is None: t = t.replace(tzinfo=dt.timezone.utc)
    p = t.astimezone(LOCAL)
    return f"{JC[p.weekday()]} {p.day}/{p.month} {p.hour:02d}:{p.minute:02d}"


def morceaux(s):
    """« run 12/12 00 UTC, +36 h » -> [('run 12/12 ', False), ('00 UTC', True), (', +36 h', False)]."""
    return [(p, bool(UTC.fullmatch(p))) for p in UTC.split(s) if p]


_BLOCS = re.compile(r'(<script\b.*?</script>|<style\b.*?</style>|<[^>]+>)', re.S | re.I)


def html(doc):
    """Met chaque heure UTC du texte d'une page en rouge (<span class="utc">), hors des balises, scripts et styles."""
    out = []
    for part in _BLOCS.split(doc):
        if part.startswith('<') or 'UTC' not in part: out.append(part)
        else: out.append(UTC.sub(r'<span class="utc">\1</span>', part))
    return ''.join(out)


def _largeur(fig, r, s, kw):
    """Largeur de s en points, espaces de bord compris (mesurée contre un trait)."""
    a = fig.text(0, 0, s + '|', **kw); b = fig.text(0, 0, '|', **kw)
    w = a.get_window_extent(r).width - b.get_window_extent(r).width
    a.remove(); b.remove()
    return w * 72 / fig.dpi


def ligne(fig, x, y, s, transform=None, ha='left', color='black', **kw):
    """fig.text sur une ligne, chaque heure UTC en rouge. kw : fontsize, weight, va…"""
    from matplotlib.transforms import offset_copy
    transform = transform or fig.transFigure
    r = fig.canvas.get_renderer()
    mesure = {k: v for k, v in kw.items() if k in ('fontsize', 'size', 'weight', 'fontweight', 'family', 'fontfamily', 'style')}
    parts = morceaux(s)
    ws = [_largeur(fig, r, p, mesure) for p, _ in parts]
    dx = {'left': 0.0, 'center': -sum(ws) / 2, 'right': -sum(ws)}[ha]
    for (p, rouge), w in zip(parts, ws):
        fig.text(x, y, p, transform=offset_copy(transform, fig=fig, x=dx, y=0, units='points'),
                 color=ROUGE if rouge else color, ha='left', **kw)
        dx += w


def lignes(fig, x, y, s, fontsize, transform=None, interligne=1.25, **kw):
    """Plusieurs lignes vers le bas depuis (x, y) (va='top'), heures UTC en rouge."""
    from matplotlib.transforms import offset_copy
    transform = transform or fig.transFigure
    for i, l in enumerate(s.split('\n')):
        ligne(fig, x, y, l, transform=offset_copy(transform, fig=fig, x=0, y=-i * fontsize * interligne, units='points'),
              fontsize=fontsize, va='top', **kw)


def titre(ax, s, fontsize, pad=6, interligne=1.25, **kw):
    """À la place de ax.set_title(s, loc='left') : lignes au-dessus du cadre, heures UTC en rouge."""
    from matplotlib.transforms import offset_copy
    fig = ax.figure
    for i, l in enumerate(reversed(s.split('\n'))):
        ligne(fig, 0, 1, l, transform=offset_copy(ax.transAxes, fig=fig, x=0, y=pad + i * fontsize * interligne, units='points'),
              fontsize=fontsize, va='bottom', **kw)


def pil(dr, xy, s, font, fill, anchor='lm'):
    """ImageDraw.text sur une ligne, chaque heure UTC en rouge."""
    x, y = xy
    for p, rouge in morceaux(s):
        dr.text((x, y), p, fill=ROUGE_RGBA if rouge else fill, font=font, anchor=anchor)
        x += dr.textlength(p, font=font)
