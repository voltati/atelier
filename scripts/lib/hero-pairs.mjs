// Compare the event in each picture before reading layout diagnostics.
// A three-way cycle puts every entrant once on each side per screen.
import { lstatSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { sheet } from './sequence.mjs';

export const openingSizes = { phone:[390,844], desktop:[1440,900], short:[320,568] };

// Only the three fixed-size PNGs may cross the boundary from a saved proof.
// Check dimensions before decoding. Keep original bytes for direct comparison,
// use decoded pixels for a blind review without the source file's metadata.
export function readOpening(source, device) {
  const [width,height] = openingSizes[device];
  const path = join(source, device+'.png');
  const stat = lstatSync(path,{throwIfNoEntry:false});
  if (!stat?.isFile() || stat.size>8_000_000) throw Error('Missing or invalid opening '+path);
  const bytes = readFileSync(path);
  if (bytes.length<24 || bytes.readUInt32BE(16)!==width || bytes.readUInt32BE(20)!==height)
    throw Error('Expected '+width+'×'+height+' opening '+path);
  return {bytes,pixels:PNG.sync.read(bytes)};
}

// Two readings of the same pixels. For a blind board the folder names are
// already shuffled numbers, so neither the key nor any provenance is needed.
export async function glanceSheet(browser, dir, lineup, root='') {
  const rows = lineup.flatMap(name => [false,true].flatMap(soft =>
    Object.entries(openingSizes).map(([device,[w,h]]) => ({
      file:join(root,name,device+'.png'), width:w*180/h, soft,
      label:device==='desktop' ? name+' · '+(soft?'soft monochrome':'colour') : device
    }))));
  await sheet(browser,dir,'glance.png',rows,6,1);
}

export function pairOrder(labels) {
  if (labels.length===2) return [[...labels]];
  if (labels.length!==3) throw Error('Expected two or three opening studies');
  return labels.map((name,i)=>[name,labels[(i+1)%3]]);
}

// Repeated controls alone can be useful. Ask only when the headline and the
// action both stay in place across three independent initial compositions.
export function sharedFrame(boards, view) {
  const opening=['a','b','c'].map(c=>boards['concept-'+c+(view==='phone'?'-mobile':'')]);
  const positions=opening.map(board=>{
    const f=board?.firstScreen;
    if (!f?.textRects?.length || !f.action?.box) return;
    const rects=f.textRects;
    const left=Math.min(...rects.map(r=>r[0])), right=Math.max(...rects.map(r=>r[0]+r[2]));
    const top=Math.min(...rects.map(r=>r[1])), bottom=Math.max(...rects.map(r=>r[1]+r[3]));
    const [x,y,w,h]=f.action.box;
    return [(left+right)/(2*board.width),(top+bottom)/(2*board.height),
      (x+w/2)/board.width,(y+h/2)/board.height];
  });
  if (positions.some(p=>!p)) return false;
  return positions[0].every((_,i)=>{
    const coords=positions.map(row=>row[i]);
    return Math.max(...coords)-Math.min(...coords) <= (i<2 ? .075 : .05);
  });
}

export async function makePairs(browser,dir,boards,key,folder='pairs',challenge,phase='') {
  mkdirSync(join(dir,folder),{recursive:true});
  const files=[];
  for (const [view,suffix,scale] of [['phone','-mobile',.56],['desktop','',.36]]) {
    // A one-screen challenger inherits the other screen. Show the common
    // picture only once in that vote, with stable numbers on both devices.
    const labels=Object.keys(key).filter(n=>!challenge || challenge.view===view || key[n]!==challenge.variant);
    for (const [i,pair] of pairOrder(labels).entries()) {
      // Reverse positions between devices. The anonymous numbers stay stable.
      const sides=view==='phone'?pair:[...pair].reverse();
      const rows=sides.map(label=>{
        const board='concept-'+key[label]+suffix;
        const file=phase ? join('critique',label,view+phase+'.png') : board+'.png';
        return {file,label,width:boards[board].width};
      });
      const file=join(folder,view+phase+'-'+(i+1)+'.png');
      await sheet(browser,dir,file,rows,2,scale);
      files.push(file);
    }
  }
  return files;
}
