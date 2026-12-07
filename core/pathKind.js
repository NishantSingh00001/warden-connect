'use strict';

/** True if a relative path looks like server/backend code rather than shipped frontend code. */
function isBackendPath(relPath) {
  return /(^|\/)(api|server|functions|netlify[\\/]functions|backend|src[\\/]server|pages[\\/]api|app[\\/]api)(\/|$)/i.test(relPath);
}

module.exports = { isBackendPath };
