// Lets Node run the site's TypeScript directly:
//   node --experimental-strip-types --import ./scripts/lapidary/register.mjs <script>
// The app writes imports without file extensions; this adds ".ts" where one is missing.
import { register } from 'node:module'

register('data:text/javascript,' + encodeURIComponent(`
export async function resolve (specifier, context, next) {
  if (specifier.startsWith('.') && !/\\.[a-z]+$/.test(specifier)) {
    try { return await next(specifier + '.ts', context) } catch { /* fall through */ }
  }
  return next(specifier, context)
}`))
