"""Extract local resource candidates without running page scripts or loading URLs."""
from html.parser import HTMLParser
import json
import re
import sys

# Consume comments and quoted strings as tokens, so url() inside either is inert.
STRING = r'''(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')'''
CSS = re.compile(
    r'/\*.*?\*/|@import\s*(?P<imp>' + STRING + r')'
    r'|\burl\(\s*(?P<url>' + STRING + r'|(?:\\.|[^)"\'\\])*)\s*\)'
    r'|(?P<set>(?:-webkit-)?image-set\()|(?P<paren>[()])|(?P<string>' + STRING + ')',
    re.I | re.S)
refs = []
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
            refs.append(re.sub(r'\\([ ()"\'])', r'\1', value))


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
    def handle_starttag(self, tag, attrs):
        global canonical
        attributes = dict(attrs)
        for key, value in attrs:
            if not value:
                continue
            if key == 'style':
                css(value)
            elif key in ('srcset', 'imagesrcset') or key.endswith('-srcset'):
                srcset(value)
            elif key in ('src', 'poster', 'xlink:href') or key.endswith('-src') or (tag, key) == ('object', 'data'):
                refs.append(value)
            elif key.startswith('data-') and re.fullmatch(r'[^\s]+\.[a-z0-9]{1,12}(?:[?#].*)?', value, re.I):
                optional.append(value)
            elif key == 'href':
                rel = (attributes.get('rel') or '').lower().split()
                if tag == 'link' and 'canonical' in rel:
                    canonical = value
                elif tag in ('link', 'image', 'use') or re.search(r'\.[a-z0-9]{1,12}(?:[?#]|$)', value, re.I):
                    refs.append(value)
            elif key == 'content' and (attributes.get('property') or attributes.get('name')) in ('og:image', 'twitter:image'):
                refs.append(value)

    def handle_data(self, data):
        if self.lasttag == 'style' and self.cdata_elem:
            css(data)
        elif self.lasttag == 'script' and self.cdata_elem:
            scripts.append(data)


body = sys.stdin.buffer.read().decode('utf-8')
if sys.argv[1] == 'css':
    css(body)
else:
    parser = Resources()
    parser.feed(body)
    parser.close()
print(json.dumps(dict(refs=refs, scripts=scripts, optional=optional, canonical=canonical)))
