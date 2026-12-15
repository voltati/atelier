"""Serial publisher and Pillow measurements for Linux, with small synthetic inputs."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
from PIL import Image

repo = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as work:
    root = Path(work)
    site = root/'site'
    site.mkdir()
    log = root/'log'
    wrapper = root/'python3'
    wrapper.write_text('#!/bin/sh\necho launch >> "$COUNT"\nexec '+shutil.which('python3')+' "$@"\n')
    wrapper.chmod(0o755)
    env = dict(os.environ,PATH=work+':'+os.environ['PATH'],COUNT=str(log))
    (site/'index.html').write_text('<link rel=stylesheet href="style.css">')
    (site/'style.css').write_text('body{background:url(flower.svg)}')
    (site/'flower.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg"></svg>')
    for count in (1,101):
        for i in range(1,count):
            (site/f'{i}.html').write_text(f'<title>page {i}</title>')
        log.write_text('')
        start = time.monotonic()
        subprocess.run(['node',repo/'scripts/publish.mjs',site],env=env,check=True,stdout=subprocess.DEVNULL)
        elapsed = time.monotonic()-start
        assert log.read_text().splitlines() == ['launch']
        def digest(folder):
            return sorted((p.name,hashlib.sha256(p.read_bytes()).digest()) for p in folder.iterdir()
                          if p.suffix in ('.html','.css','.svg'))
        assert digest(site) == digest(site/'dist')
        print('79',count,'pages, one parser launch, identical digests, %.3f s'%elapsed)
    old=root/'old.py'
    old.write_bytes(subprocess.check_output(['git','show','8c1449a:scripts/palette.py'],cwd=repo))
    im=Image.new('RGB',(960,640),'#005580')
    im.paste('#ea7321',(320,0,960,640))
    photo=root/'shop.png'
    im.save(photo)
    previous=None
    for script in [old,repo/'scripts/palette.py']:
        output=root/script.stem
        # Run in a fresh process so ru_maxrss isn't the peak of earlier children.
        cmd=['python3','-c','import runpy,sys,resource; sys.argv.pop(0); runpy.run_path(sys.argv[0],run_name="__main__");print(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)',script,photo,'--out',output]
        for i in range(12):
            cmd.extend(['--crop',f'{photo}={i/100},0,0.8,1'])
        result=subprocess.check_output(cmd,text=True)
        records=json.loads((output/'palette.json').read_text())
        values=[(p['colours'],p['other']) for p in records['photos']]
        if previous is not None:
            assert values==previous
        previous=values
        print('90',script.name,'12 crops peak RSS',result.splitlines()[-1],'KiB')
