/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'no-feature-internals',
      comment: "A feature uses another feature only through that feature's index file.",
      severity: 'error',
      from: { path: '^server/src/([^/]+)/' },
      to: {
        path: '^server/src/[^/]+/',
        pathNot: [
          '^server/src/$1/',
          '^server/src/[^/]+/index[.]ts$',
          '^server/src/(ports|testing)/',
        ],
      },
    },
    {
      name: 'no-port-implementation',
      comment:
        'A feature is handed the clock, the database and each outside service, and takes their ' +
        "types from the ports' index file. Only what wires the server together picks a real one.",
      severity: 'error',
      from: {
        path: '^server/src/',
        pathNot: [
          '^server/src/(ports|testing)/',
          '[.](test|race)[.]ts$',
          '^server/src/(index|check-references|migrations|sqlite-migrations)[.]ts$',
        ],
      },
      to: { path: '^server/src/ports/', pathNot: '^server/src/ports/index[.]ts$' },
    },
    {
      name: 'shared-stands-alone',
      comment: 'shared/ is imported by the server and by apps, and imports neither.',
      severity: 'error',
      from: { path: '^shared/' },
      to: { path: '^server/' },
    },
    {
      name: 'no-undeclared-package',
      comment:
        "A workspace imports only what its own package.json declares. npm puts other packages' " +
        'dependencies where an undeclared import would still load them.',
      severity: 'error',
      from: {},
      to: { dependencyTypes: ['npm-no-pkg', 'npm-unknown'] },
    },
    {
      name: 'no-unresolvable',
      comment: 'An import the checker cannot follow would pass every rule above.',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // The workspaces' own build output only: many packages are loaded from their own dist/ folder,
    // and leaving those out of the graph would hide the import from every rule.
    exclude: { path: '^(server|shared)/dist/' },
    tsConfig: { fileName: 'server/tsconfig.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.d.ts', '.js', '.json'],
    },
  },
};
