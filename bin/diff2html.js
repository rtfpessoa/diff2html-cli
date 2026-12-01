#!/usr/bin/env node

// The build creates lib/main.js after lint runs.
// eslint-disable-next-line @typescript-eslint/no-var-requires, node/no-missing-require
const { main } = require('../lib/main.js');
main();
