"""Extract local resource candidates without running page scripts or loading URLs."""
from html.parser import HTMLParser
import json
import re
import sys
from urllib.parse import urlsplit

# Consume comments and quoted strings as tokens, so url() inside either is inert.
STRING = r'''(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')'''
CSS = re.compile(
    r'/\*.*?\*/|@import\s*(?P<imp>' + STRING + r')'
    r'|\burl\(\s*(?P<url>' + STRING + r'|(?:\\.|[^)"\'\\])*)\s*\)'
    r'|(?P<set>(?:-webkit-)?image-set\()|(?P<paren>[()])|(?P<string>' + STRING + ')',
    re.I | re.S)
SOCIAL_IMAGE_PROPS = frozenset((
    'og:image', 'og:image:url', 'og:image:secure_url',
    'twitter:image', 'twitter:image:src',
))
RESOURCE_RELS = frozenset((
    'stylesheet', 'icon', 'apple-touch-icon', 'apple-touch-icon-precomposed',
    'mask-icon', 'preload', 'modulepreload', 'manifest', 'fluid-icon',
))
NAV_RELS = frozenset((
    'alternate', 'canonical', 'prev', 'next', 'home', 'up', 'start',
    'index', 'contents', 'chapter', 'section', 'subsection', 'appendix',
    'glossary', 'help', 'search', 'author', 'license', 'privacy-policy',
    'terms-of-service', 'bookmark', 'first', 'last', 'me', 'amphtml', 'shortlink',
))
refs = []
nav_refs = []
scripts = []
optional = []
canonical = None


def css(text):
    contexts = []
    for token in CSS.finditer(text):
        kind = token.lastgroup
        if kind == 'set' or token.group('paren') == '(':
            contexts.append(kind)
        elif kind == 'paren':
            if contexts:
                contexts.pop()
        elif kind in ('imp', 'url') or (kind == 'string' and contexts and contexts[-1] == 'set'):
            value = token.group(kind).strip()
            if value.startswith(("'", '"')):
                value = value[1:-1]
            def unescape(match):
                if not match[1]:
                    return match[2]
                n = int(match[1], 16)
                return chr(n) if 0 < n <= 0x10ffff else '\ufffd'
            refs.append(re.sub(r'\\(?:([0-9a-fA-F]{1,6})\s?|(.))', unescape, value))


def srcset(value):
    # URL tokens may contain commas (notably data: URLs).
    while value:
        value = value.lstrip(' ,\t\r\n\f')
        if not value:
            break
        url, *rest = value.split(None, 1)
        refs.append(url.rstrip(','))
        value = rest[0] if rest else ''
        if not url.endswith(','):
            value = value.partition(',')[2]


class Resources(HTMLParser):
    def __init__(self):
        super().__init__()
        self.template_depth = 0
        self.javascript = False

    def handle_starttag(self, tag, attrs):
        global canonical, base, robots
        if tag == 'template':
            self.template_depth += 1
            return
        if self.template_depth > 0:
            return
        attributes = dict(attrs)
        if tag == 'script':
            script_type = (attributes.get('type') or '').split(';', 1)[0].strip().lower()
            self.javascript = (
                not attributes.get('src')
                and script_type in ('', 'module', 'text/javascript', 'application/javascript')
            )
        if tag == 'meta' and (attributes.get('name') or '').strip().lower() in ('robots', 'bingbot', 'googlebot'):
            robots.append(attributes.get('content') or '')
        for key, value in attrs:
            if not value:
                continue
            if key == 'style':
                css(value)
            elif key in ('srcset', 'imagesrcset') or key.endswith('-srcset'):
                srcset(value)
            elif key in ('src', 'poster', 'xlink:href') or key.endswith('-src') or (tag, key) == ('object', 'data'):
                refs.append(value)
            elif key.startswith('data-') and not re.search(r'\s', value) and re.search(r'\.[a-z0-9]{1,12}$', urlsplit(value).path, re.I):
                optional.append(value)
            elif key == 'href':
                rel = set((attributes.get('rel') or '').lower().split())
                if tag == 'base':
                    if base is None:
                        base = value
                elif tag == 'link' and rel.intersection(('preconnect', 'dns-prefetch')):
                    continue
                elif tag == 'link' and 'canonical' in rel:
                    canonical = value
                elif tag == 'link':
                    if (rel & NAV_RELS) and not (rel & RESOURCE_RELS):
                        nav_refs.append(value)
                    else:
                        refs.append(value)
                elif tag in ('image', 'use'):
                    refs.append(value)
                elif re.search(r'\.[a-z0-9]{1,12}$', urlsplit(value).path, re.I):
                    nav_refs.append(value)
            elif tag == 'meta' and key == 'content' and (
                (attributes.get('property') or '').strip().lower() in SOCIAL_IMAGE_PROPS
                or (attributes.get('name') or '').strip().lower() in SOCIAL_IMAGE_PROPS
            ):
                refs.append(value)

    def handle_endtag(self, tag):
        if tag == 'template':
            if self.template_depth > 0:
                self.template_depth -= 1
            return
        if tag == 'script':
            self.javascript = False

    def handle_data(self, data):
        if self.template_depth > 0:
            return
        if self.lasttag == 'style' and self.cdata_elem:
            css(data)
        elif self.lasttag == 'script' and self.cdata_elem and self.javascript:
            scripts.append(data)


result = {}
for path, body in json.load(sys.stdin).items():
    refs, nav_refs, scripts, optional, robots = [], [], [], [], []
    canonical = base = None
    if path.lower().endswith('.css'):
        css(body)
    else:
        parser = Resources()
        parser.feed(body)
        parser.close()
    result[path] = dict(refs=refs, nav_refs=nav_refs, scripts=scripts, optional=optional,
                        canonical=canonical, base=base, robots=robots)
print(json.dumps(result))
