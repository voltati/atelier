"""Small, serial audit fixtures. Run from any directory with Python and Pillow."""
import json
import subprocess
import tempfile
import zipfile
from pathlib import Path
from PIL import Image

scripts = Path(__file__).resolve().parents[1] / 'scripts'


def run(tool, *args, failure=None):
    cmd = ['python3' if tool.endswith('.py') else 'node', scripts/tool, *args]
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
    assert (p.returncode != 0) == bool(failure), (cmd, p.stdout, p.stderr)
    if failure:
        assert failure in p.stderr + p.stdout, (failure, p.stderr, p.stdout)
    return p.stdout


with tempfile.TemporaryDirectory() as work:
    root = Path(work)
    site = root/'site'
    dist = site/'dist'

    def write(path, text):
        f = site/path
        f.parent.mkdir(exist_ok=True, parents=True)
        f.write_text(text)

    def publish(*args, **kwargs):
        return run('publish.mjs', site, *args, **kwargs)

    write('index.html', '<link rel=canonical href="https://site.test"><a href="https://site.test">A</a><a href="https://site.test/">B</a><script src="/shared.js"></script>')
    write('sub/index.html', '<script type=module src="a.mjs"></script><script src="/shared.js"></script>')
    write('sub/a.mjs', 'export * from "./b.mjs"')
    write('shared.js','')
    publish(failure='b.mjs')
    write('sub/b.mjs', 'import "./a.mjs"')
    write('tool.mjs', 'throw Error()')
    write('shared.js', 'new Image().src="hero.png";const label="bad%crop.png"')
    for f in ['hero.png','sub/hero.png','decoy.png','sub/decoy.png','sub/hero image.png','social.png','secure.png']:
        write(f,f)
    write('base.html',r'''<base href="/sub/"><img src="decoy.png">
      <style>body{background:url(hero\ image.png),url("hero\20 image.png"),url(hero%20image.png)}</style>
      <link rel=alternate href="/sub/" hreflang=en><link rel=preconnect href="/">
      <meta property="og:image:url" content="//site.test/social.png">
      <meta property="og:image:secure_url" content="https://site.test/secure.png">
      <img srcset="//site.test/social.png 1x, //site.test/secure.png 2x">
      <style>aside{background:url(//site.test/social.png)}</style>
      <script type="application/ld+json">{"a":"https:\/\/site.test\/a","b":"//site.test/b","c":"https://other.test/"}</script>''')
    publish('--preview','https://draft.test')
    for f in ['sub/a.mjs','sub/b.mjs','hero.png','sub/hero.png','sub/decoy.png','sub/hero image.png','social.png','secure.png']:
        assert (dist/f).read_bytes() == (site/f).read_bytes(), f
    assert not (dist/'tool.mjs').exists() and not (dist/'decoy.png').exists()
    html = (dist/'base.html').read_text()
    assert 'site.test' not in html, html
    assert json.loads(html.split('ld+json">')[1].split('</script>')[0]) == dict(a='https://draft.test/a',b='https://draft.test/b',c='https://other.test/')
    print('21–28, 93–96 module cycle, shared scripts, base, host and escaping')
    write('media/other.png','other')
    write('dynamic.html','<script>new Image().src="media/card-"+id+".png"</script>')
    write('.assets.json','["media/other.png"]')
    publish('--assets',site/'.assets.json',failure='Declare dynamic')
    (site/'dynamic.html').unlink()
    home = (site/'index.html').read_text()
    write('index.html',home+'<meta name=robots content=noindex>')
    publish('--index',failure='noindex')
    write('index.html',home+'''<!-- <meta name=robots content=noindex> --><script>const text='<meta name=robots content=noindex>'</script>''')
    write('manifest.json','{')
    publish(failure='manifest.json')
    write('manifest.json','{}')
    publish('--index','--zip')
    write('hero.png','changed')
    publish()
    with zipfile.ZipFile(site/'site-site.zip') as archive:
        assert archive.read('hero.png') == b'changed'
        assert b'noindex' in archive.read('_headers')
        assert {f:archive.read(f) for f in archive.namelist() if not f.endswith('/')} == {str(f.relative_to(dist)):f.read_bytes() for f in dist.rglob('*') if f.is_file()}
    print('30–32 invalid manifest, live and inert robots metadata, ZIP parity')
    for key in ['--require-scenes','--dir']:
        run('studio-qa.mjs',key,'--draft',failure='option' if key!='--dir' else 'Missing value')
    run('core-qa.mjs','--fast','--preview',failure='zero checks')
    for n in ['-1','1.5','NaN','Infinity','0']:
        run('lcp.mjs','http://127.0.0.1/','--runs',n,failure='Expected')
    for flag in [[],['--json']]:
        run('contrast.mjs','--check','#fff/#fff',*flag,failure='FAIL')
    pair=json.loads(run('contrast.mjs','--pair','rgb(999,999,999)','#000','--json'))
    assert pair['ratio']==21 and not pair['fgInGamut']
    for value in ['rgba(0,0,0,0)', 'rgb(0 0 0 / 0.2)', 'rgb(0 0 0 1)', 'rgb(0 0 / 1)']:
        run('contrast.mjs','--pair',value,'#fff',failure='Error')
    for value in ['rgba(0,0,0,1)', 'rgb(0 0 0 / 100%)']:
        assert json.loads(run('contrast.mjs','--pair',value,'#fff','--json'))['ratio']==21
    write('body.css','body{--ink:black;--ground:white}')
    run('contrast.mjs','--check','--require-root','--css',site/'body.css',failure='Missing root')
    write('body.css',':root{--x:#000;--ink:var(--x,#fff);--ground:#fff}')
    run('contrast.mjs','--check','--require-root','--css',site/'body.css')
    print('20, 48–50, 52–53, 58, 60 invalid options, colour grammar, tokens and exit codes')
    write('dist/index.html','''<link rel="stylesheet" href="css/site.css"><main>
        <input type=checkbox><input type=radio><button aria-label="" title=""></button>
        <img data-width=1 data-height=1><img width="" height=1><img width=0 height=1><img width=20 height=10></main>''')
    write('dist/css/site.css','@import "nested/theme.css";')
    rules=':focus-visible{outline:1px solid}@media screen and (prefers-reduced-motion:reduce){a{color:red}}'
    write('dist/css/nested/theme.css','/*'+rules+'*/')
    write('dist/css/unused.css',rules+'a{transition:all 1s}')
    def lint():
        return json.loads(run('design-lint.mjs','--dir',dist,'--json',failure='fails'))
    report=lint()
    assert sum('Form control' in s for s in report['fails'])==2
    assert any('Button lacks' in s for s in report['fails'])
    assert sum('Image missing' in s for s in report['warns'])==3
    assert not any('.md' in s for s in report['warns'])
    assert sum('focus-visible' in s or 'reduced-motion' in s for s in report['fails'])==2
    write('dist/css/nested/theme.css',rules+'/* a{transition:all 1s} */')
    assert not any('focus-visible' in s or 'reduced-motion' in s or 'transition: all' in s for s in lint()['fails'])
    print('54–57, 62 active imported CSS, labels, dimensions, dist warnings')
    source=root/'wide.png'
    im=Image.new('RGBA',(400,100),'red')
    im.paste('blue',(200,0,400,100))
    im.save(source)
    for x,channel in [(0,0),(1,2)]:
        path=root/f'{x}.jpg'
        run('prep-images.py',source,path,'--og','--focus',f'{x},0.5','--quality','90')
        with Image.open(path) as out:
            assert out.mode=='RGB' and out.getpixel((600,315))[channel]>240
    run('prep-images.py',source,root/'no/partial','--widths','-1',failure='positive')
    assert not (root/'no').exists()
    other=root/'other/wide.png'
    other.parent.mkdir()
    im.save(other)
    run('palette.py',source,other,'--out',root,'--crop','wide.png=0,0,1,1',failure='ambiguous')
    crops=['--crop',str(source)+'=0,0,0.5,1']
    run('palette.py',source,other,'--out',root,*crops)
    first=json.loads((root/'palette.json').read_text())
    run('palette.py',source,other,'--out',root,*(crops*25))
    last=json.loads((root/'palette.json').read_text())
    assert len(last['photos'])==26 and (root/'palette-2.png').exists()
    assert first['photos'][0]['colours']==last['photos'][0]['colours']
    assert len({p['source'] for p in last['photos']})==2
    assert all(len(set(c['from']))==len(c['from'])<=2 for c in last['merged'])
    print('73–74, 77–78, 90 focal crops, validation, duplicate basenames and paged palette')

    # Orientation 6 turns the lower left of the stored image into the displayed top left.
    quadrants = Image.new('RGB',(100,80),'red')
    quadrants.paste('blue',(0,40,50,80))
    quadrants.paste('green',(50,0,100,40))
    quadrants.paste('yellow',(50,40,100,80))
    exif=Image.Exif()
    exif[274]=6
    quadrants.save(root/'rotated.jpg',exif=exif,quality=100,subsampling=0)
    run('palette.py',root/'rotated.jpg','--out',root,'--crop','rotated.jpg=0,0,0.5,0.5')
    sample=json.loads((root/'palette.json').read_text())['photos'][0]
    assert sample['pixels']==[0,0,40,50]
    colour=sample['colours'][0]['hex']
    assert int(colour[5:7],16)>220 and int(colour[1:3],16)<20
    print('76 four-colour EXIF fixture')

    from urllib.request import urlopen
    bench=root/'benchmark'
    for version in ['old','new']:
        for name in 'caydi service software framework local event museum catalogue service2 software2'.split():
            folder=bench/version/name/'site'
            (folder/'about').mkdir(parents=True)
            (folder/'index.html').write_text('<link href="/style.css"><a href="/about/">About</a>')
            (folder/'style.css').write_text(version)
            (folder/'about/index.html').write_text(version)
            for filename in ['DESIGN.md','package.json','backup.zip']:
                (folder/filename).write_text('private')
    note=folder/'note.js'
    note.write_text('// candidate revision')
    run('benchmark.mjs','prepare',bench,failure='Revision hint')
    assert not (bench/'blind').exists() and not (bench/'key.json').exists()
    note.unlink()
    run('benchmark.mjs','prepare',bench)
    run('benchmark.mjs','prepare',bench,failure='Existing key')
    values=set()
    for side in ['A','B']:
        path=bench/'blind/caydi'/side
        assert {p.name for p in path.iterdir()}=={'style.css','index.html','about'}
        server=subprocess.Popen(['python3',scripts/'serve.py',path,'0'],stdout=subprocess.PIPE,text=True)
        try:
            origin='http://127.0.0.1:'+server.stdout.readline().split()[1]
            with urlopen(origin+'/style.css',timeout=3) as css, urlopen(origin+'/about/',timeout=3) as about:
                value=css.read()
                assert about.read()==value
                values.add(value)
        finally:
            server.terminate()
            server.wait(timeout=3)
    assert values=={b'old',b'new'}
    print('44–45 independent origin roots, stale key, revision hint and runtime files')
