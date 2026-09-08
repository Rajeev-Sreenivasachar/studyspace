import { build } from 'esbuild';
await build({ entryPoints: ['assets/auth.js'], bundle: true, minify: true, format: 'iife', platform: 'browser', target: ['es2020'], outfile: 'assets/auth.bundle.js', legalComments: 'eof' });
