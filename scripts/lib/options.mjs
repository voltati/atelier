export function validateOptions(args, values = [], flags = [], opts = {}) {
  const { maxPositionals = 1 } = opts;
  const seen = new Set();
  const positionals = [];
  const parsedValues = {};
  const parsedFlags = new Set();
  const hasDirOption = values.includes('--dir');

  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (!key.startsWith('-')) {
      if (maxPositionals !== Infinity) {
        if (hasDirOption && maxPositionals === 1 && seen.has('--dir')) {
          throw Error('Duplicate directory');
        }
        if (positionals.length >= maxPositionals) {
          throw Error(maxPositionals === 1 && hasDirOption ? 'Duplicate directory' : 'Unexpected argument ' + key);
        }
        if (hasDirOption && maxPositionals === 1) seen.add('--dir');
      }
      positionals.push(key);
      continue;
    }
    if (seen.has(key)) throw Error('Duplicate option ' + key);
    seen.add(key);
    if (values.includes(key)) {
      if (!args[++i] || args[i].startsWith('-')) throw Error('Missing value for ' + key);
      parsedValues[key] = args[i];
    } else if (flags.includes(key)) {
      parsedFlags.add(key);
    } else {
      throw Error('Unknown option ' + key);
    }
  }
  return { positionals, values: parsedValues, flags: parsedFlags };
}
