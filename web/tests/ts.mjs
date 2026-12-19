// Lets Node run the TypeScript files of the website as they are: imports there have no file ending.
import { registerHooks } from 'node:module'
registerHooks({ resolve: (s, c, next) => next(s.startsWith('.') && !/\.(ts|mjs|json)$/.test(s) ? s + '.ts' : s, c) })
