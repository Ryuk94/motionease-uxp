/**
 * Service entry point for node-windows.
 *
 * When the Windows service launches this file under Node.js, it simply
 * starts the main server. The packaged EXE ignores the extra argument and
 * starts the server directly as well.
 */

require('./server');
