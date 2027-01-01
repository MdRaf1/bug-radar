// Runs the real code steps straight out of the workflow files, with made-up input.
import { readFileSync } from 'node:fs';

export const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
export const workflow = file => JSON.parse(read(`workflows/${file}`));
export const item = json => ({ json });

// before: what the earlier steps returned. from: which earlier item each input item came from.
export function run(file, step, input, { before = {}, from = {} } = {}) {
  const { jsCode } = workflow(file).nodes.find(node => node.name === step).parameters;
  const $ = name => ({
    isExecuted: name in before,
    all: () => before[name] ?? [],
    first: () => before[name][0],
    itemMatching: i => before[name][from[name]?.[i] ?? i],
  });
  const $input = { all: () => input, first: () => input[0] };
  return new Function('$', '$input', jsCode)($, $input).map(result => result.json);
}
