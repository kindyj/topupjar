// The host's app settings for the deploy script's tests. Run as a program, it answers the
// script's counting query as `az` would: by evaluating the condition on the settings, in
// the part of JMESPath (https://jmespath.org/specification.html) that the script uses.
// Anything else is an error, so a query the tests cannot evaluate never passes them.
const HEALTHY_SETTINGS = {
  VISITOR_HEADER: 'CF-Connecting-IP',
  BACKUP_CONTAINER_URL: 'https://account1.blob.core.windows.net/backups',
};

/** The stand-in's variable for these settings. One given as `undefined` is not there at all. */
export const appSettings = (changed) => ({
  APP_SETTINGS: JSON.stringify({ ...HEALTHY_SETTINGS, ...changed }),
});

const TOKEN = /\s*(\|\||&&|==|!=|!|\(|\)|,|'[^']*'|[a-z_]+)\s*/y;

// An empty string and null are among the values that count as false.
const isTrue = (value) => value !== false && value !== null && value !== '';

const FUNCTIONS = {
  starts_with: (subject, prefix) => subject.startsWith(prefix),
  contains: (subject, search) => subject.includes(search),
};

/** The condition as a function of one setting. */
function parseCondition(condition) {
  const tokens = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < condition.length) {
    const at = TOKEN.lastIndex;
    const found = TOKEN.exec(condition);
    if (found === null) throw new Error(`cannot read the query at: ${condition.slice(at)}`);
    tokens.push(found[1]);
  }
  const take = (token) => tokens[0] === token && tokens.shift() !== undefined;
  const expect = (token) => {
    if (!take(token)) throw new Error(`expected ${token} in the query`);
  };

  const either = () => {
    let left = both();
    while (take('||')) {
      const [first, second] = [left, both()];
      left = (entry) => (isTrue(first(entry)) ? first(entry) : second(entry));
    }
    return left;
  };
  const both = () => {
    let left = comparison();
    while (take('&&')) {
      const [first, second] = [left, comparison()];
      left = (entry) => (isTrue(first(entry)) ? second(entry) : first(entry));
    }
    return left;
  };
  const comparison = () => {
    const left = operand();
    if (take('==')) {
      const right = operand();
      return (entry) => left(entry) === right(entry);
    }
    if (take('!=')) {
      const right = operand();
      return (entry) => left(entry) !== right(entry);
    }
    return left;
  };
  const operand = () => {
    if (take('!')) {
      const negated = operand();
      return (entry) => !isTrue(negated(entry));
    }
    if (take('(')) {
      const inner = either();
      expect(')');
      return inner;
    }
    const token = tokens.shift();
    if (token?.startsWith("'")) return () => token.slice(1, -1);
    if (token === 'name' || token === 'value') return (entry) => entry[token];
    if (!Object.hasOwn(FUNCTIONS, token)) throw new Error(`unknown in the query: ${token}`);
    expect('(');
    const subject = either();
    expect(',');
    const other = either();
    expect(')');
    return (entry) => {
      const values = [subject(entry), other(entry)];
      // As JMESPath does, which names the value in its message. This one does not.
      if (values.some((value) => typeof value !== 'string')) throw new Error(`${token}: not text`);
      return FUNCTIONS[token](...values);
    };
  };

  const matches = either();
  if (tokens.length > 0) throw new Error(`left over in the query: ${tokens.join(' ')}`);
  return matches;
}

if (process.argv[1] === import.meta.filename) {
  const [, condition] = /^length\(\[\?(.*)\]\)$/.exec(process.argv[2]) ?? [];
  if (condition === undefined) throw new Error('the query does not count settings');
  const settings = JSON.parse(process.env.APP_SETTINGS ?? appSettings().APP_SETTINGS);
  const entries = Object.entries(settings).map(([name, value]) => ({ name, value }));
  const matches = parseCondition(condition);
  console.log(entries.filter((entry) => isTrue(matches(entry))).length);
}
