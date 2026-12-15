export function validateOptions(args,values,flags) {
  const seen=new Set();
  for(let i=0;i<args.length;i++) {
    const key=args[i];
    if(!key.startsWith('-')) {
      if(seen.has('--dir')) throw Error('Duplicate directory');
      seen.add('--dir');
      continue;
    }
    if(seen.has(key)) throw Error('Duplicate option '+key);
    seen.add(key);
    if(values.includes(key)) {
      if(!args[++i] || args[i].startsWith('-')) throw Error('Missing value for '+key);
    } else if(!flags.includes(key)) throw Error('Unknown option '+key);
  }
}
