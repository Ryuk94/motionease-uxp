// Mock of the UXP host module for tests.
const calls = { openExternal: [], openPath: [] };

module.exports = {
  shell: {
    openExternal: jest.fn(async (url) => {
      calls.openExternal.push(url);
      return true;
    }),
    openPath: jest.fn(async (p) => {
      calls.openPath.push(p);
      return true;
    }),
  },
  storage: { localFileSystem: {} },
  __calls: calls,
};
